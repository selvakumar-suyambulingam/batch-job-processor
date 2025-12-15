import { BULK_JOB_TYPE, CALCULATION_MODE, JOB_ITEM_STATUS, PROCESS_TYPE, RANGED_PRODUCT_TYPES, STATSD_METRIC } from '../../../lib/constants.mjs';
import Config from '../../../lib/config.mjs';
import CryptoLib from 'crypto';
import ApiKeys from '../../models/api_keys.mjs';
import JobItemStatusModel from '../../models/job_item_status.mjs';
import RunningJobsModel from '../../models/running_jobs.mjs';
import { getCallbackServerBaseUrl } from '../../../lib/utils.mjs';
import Logger from '../../../lib/logger.mjs';
import Mailer from '../../../lib/mailer.mjs';
import Helper from '../../../lib/helper.mjs';
import { TrxBatchXLError } from '../../../lib/errors.mjs';
import AmazonS3 from '../../../lib/amazon_s3.mjs';
import StatsDClient from '../../../lib/statsd.mjs';

/**
 *  Get API Key from DB
 */
async function getApiKey ({ accountId }) {
  const apiKey = await ApiKeys.findByAccountId(accountId);

  return {
    id: apiKey.id,
    key: apiKey.key,
    secret: apiKey.secret,
    requestsPerSecond: apiKey.requestsPerSecond
  };
};

/**
 *
 */
async function prepareTransactionPayload ({
  jobItem, accountId, apiAuth
}) {
  const functionName = 'batch_jobs_processor/helper/prepareTransactionPayload',
    { details: jobItemDetails, id: jobItemId } = jobItem;

  let transactionPayload;

  try {
    transactionPayload = await createTrxRequest({
      accountId,
      auth: apiAuth,
      jobItemDetails,
      jobItemId
    });
  } catch (err) {
    Logger.warn({
      err,
      functionName,
      jobItemId
    }, 'Create Transaction Payload Error');

    const data = {
      errors: [],
      request: {
        product_id: jobItemDetails?.product_id || '',
        credit_party_identifier: {
          mobile_number: jobItemDetails?.mobile_number || ''
        }
      }
    };

    switch (err.constructor) {
    case TrxBatchXLError:
      data.errors.push({
        code: err.code,
        message: err.message
      });
      break;

    default:
      data.errors.push({
        code: 'UNKNOWN_ERROR',
        message: 'Unknown error'
      });
      break;
    }

    await JobItemStatusModel.insert({
      jobItemId,
      status: JOB_ITEM_STATUS.SUBMISSION_FAILED,
      details: data
    });
  }

  return transactionPayload;
};

/**
 *
 */
async function sendTransactionsSubmittedEmail ({
  jobId,
  jobItemCount,
  recipients
}) {
  const functionName = 'batch_jobs_processor/helper/sendTransactionsSubmittedEmail';

  try {
    const promises = recipients.map((recipient) =>
      Mailer.sendTrxBatchXLSubmittedEmail({
        jobId,
        jobItemCount,
        userEmail: recipient.email,
        userFullName: recipient.name
      })
    );

    await Promise.allSettled(promises);
  } catch (err) {
    Logger.error({ err, functionName, jobId }, 'Error sending transactions submitted email');
  }
}

/**
 *
 */
async function submitTransactions ({
  accountId,
  apiAuth,
  jobItems,
  jobType,
  requestsPerSecond
}) {
  const functionName = 'batch_jobs_processor/helper/submitTransactions',
    batchSize = calculateBatchSize({ jobType, requestsPerSecond }),
    totalBatches = Math.ceil(jobItems.length / batchSize),

    batchPromises = batchPromiseIterator({
      accountId,
      apiAuth,
      batchSize,
      jobItems
    });

  let completedBatches = 0;
  for await (const promises of batchPromises) {
    await processBatch({ promises, jobItems });

    completedBatches++;

    const completionPercentage
    = ((completedBatches / totalBatches) * 100).toFixed(2);
    Logger.info(
      { functionName },
      `Progress: ${completedBatches}/${totalBatches} batches completed (${completionPercentage}%)`
    );
  }
}

/**
 *
 */
async function processBatch ({ promises }) {
  const functionName = 'batch_jobs_processor/helper/processBatch';
  for (const promiseFn of promises) {
    try {
      await promiseFn();
    } catch (error) {
      Logger.error({ error, functionName }, 'Error handling transaction');
    }

    // Delay after each promise
    await new Promise((resolve) =>
      setTimeout(resolve, Config.execution.delayBetweenJobItemsInMilliSeconds)
    );
  }
}

/**
 *
 */
async function singleJobItemProcessor ({
  accountId,
  apiAuth,
  jobItem
}) {
  const functionName = 'batch_jobs_processor/helper/singleJobItemProcessor',

    transactionPayload = await prepareTransactionPayload({
      jobItem, accountId, apiAuth
    });

  if (!transactionPayload) {
    return;
  }

  const {
    id: jobItemId, details: jobItemDetails
  } = jobItem;

  let data = {};
  try {
    const { data: resp, errors } = await Helper.postTransaction({
      apiAuth,
      request: transactionPayload
    });

    data.errors = errors;
    data.response = resp;
  } catch (err) {
    Logger.warn({
      err,
      functionName,
      jobItemId
    }, 'Job item submission error');

    data.errors = [];

    switch (err.constructor) {
    case TrxBatchXLError:
      data.errors.push({
        code: err.code,
        message: err.message
      });
      break;

    default:
      data.errors.push({
        code: 'UNKNOWN_ERROR',
        message: 'Unknown error'
      });

      StatsDClient.increment(
        STATSD_METRIC.TRX_PROCESSOR_SUBMISSION_FAILS_TOTAL
      );
      break;
    }
  }

  const status = data.errors
    ? JOB_ITEM_STATUS.SUBMISSION_FAILED
    : JOB_ITEM_STATUS.SUBMISSION_SUCCESSFUL;

  await JobItemStatusModel.insert({ jobItemId, status, details: data });
}

/**
 *
 */
async function createTrxRequest ({
  accountId, auth, jobItemDetails, jobItemId
}) {
  const callbackURL = new URL(
    `/callback/transactions/${accountId}/${jobItemId}`,
    getCallbackServerBaseUrl()
  ),

  product = await Helper.findProductById({
    auth,
    productId: jobItemDetails.product_id
  }),

  req = {
    callback_url: callbackURL.toString(),
    client_id: jobItemDetails.external_id || jobItemId,
    product_id: jobItemDetails.product_id
  };

  return req;
}

/**
 *  Get API Auth
 */
async function getApiAuth ({ key, secret }) {
  const password = await CryptoLib.V1.AES256.DecryptText(
    secret,
    Config.security.dbEncryptionMasterKey
  );

  return {
    password,
    username: key
  };
};

/**
 *
 */
async function deleteProcessJsonFileFromS3 (jobId) {
  const functionName = 'batch_jobs_processor/helper.deleteProcessJsonFileFromS3';

  try {
    await AmazonS3.remove({
      key: `transaction-processor/${jobId}.json`,
      s3BucketName: Config.amazon.transactionProcessorS3Bucket
    });
    Logger.info({ functionName, jobId }, 'Delete process json from S3 successful');
  } catch (err) {
    Logger.warn({ err, functionName }, 'Delete process json from S3 failed');
    StatsDClient.increment(
      STATSD_METRIC.TRX_PROCESSOR_S3_DEL_FAILS_TOTAL
    );
    throw err;
  }
};

/**
 *
 */
async function registerJob ({
  accountId,
  jobId,
  maxConcurrentRunningJobCount
}) {
  const functionName = 'batch_jobs_processor/helper.registerJob';

  try {
    return await RunningJobsModel.register({
      accountId,
      jobId,
      maxConcurrentRunningJobCount
    });
  } catch (err) {
    Logger.warn({ err, functionName }, 'Job register failed');
    StatsDClient.increment(
      STATSD_METRIC.TRX_PROCESSOR_JOB_REGISTER_FAILS_TOTAL
    );
    throw err;
  }
};

/**
 *
 */
async function unregisterJob ({ accountId, jobId }) {
  const functionName = 'batch_jobs_processor/helper.unregisterJob';

  try {
    await RunningJobsModel.unregister({
      accountId,
      jobId
    });
    Logger.info({ functionName }, 'Job unregister successful');
  } catch (err) {
    Logger.warn({ err, functionName }, 'Job unregister failed');
    StatsDClient.increment(
      STATSD_METRIC.TRX_PROCESSOR_JOB_UNREGISTER_FAILS_TOTAL
    );
  }
};

/**
 *
 */
async function uploadPostProcessJsonFileToS3 ({ job, delivery }) {
  const functionName = 'batch_jobs_processor/helper.writePostProcessJsonFileToS3',
    jobId = job.id,

    jobData = {
      id: jobId,
      itemsCount: job.items.length,
      type: job.type,
      params: job.params
    },

    postProcessJobData = {
      processType: PROCESS_TYPE.POST_PROCESS,
      job: jobData,
      delivery
    },

    jsonString = JSON.stringify(postProcessJobData);

  try {
    await AmazonS3.put({
      key: `transaction-processor/${jobId}.json`,
      payload: jsonString,
      s3BucketName: Config.amazon.transactionProcessorS3Bucket,
      contentType: 'application/json'
    });
    Logger.info({ functionName, jobId }, 'Upload post process json to S3 successful');
  } catch (err) {
    Logger.warn({ err, functionName }, 'Upload post process json to S3 failed');
    StatsDClient.increment(
      STATSD_METRIC.TRX_PROCESSOR_S3_PUT_FAILS_TOTAL
    );
    throw err;
  }
};

/**
 *
 */
async function * batchPromiseIterator ({
  accountId,
  apiAuth,
  batchSize,
  jobItems
}) {
  const delayBetweenBatchesInSeconds
= Config.execution?.delayBetweenBatchesInSeconds ?? 1,

    noJobItems = jobItems.length;

  let promises = [];

  for (let i = 0; i < noJobItems; i++) {
    const item = jobItems[i];

    promises.push(() =>
      singleJobItemProcessor({
        accountId,
        apiAuth,
        jobItem: item
      })
    );

    if (
      promises.length >= batchSize
      || i === (noJobItems - 1)
    ) {
      yield promises;
      promises = [];

      if (i < noJobItems - 1) {
        await new Promise((resolve) =>
          setTimeout(resolve, delayBetweenBatchesInSeconds * 1000)
        );
      }
    }
  }
}

/**
 *
 */
function calculateBatchSize ({ jobType, requestsPerSecond }) {
  const rpsUtilizationPercentage
  = Config.execution?.rpsUtilizationPercentage ?? 50,
    percentage = rpsUtilizationPercentage / 100,
    result = requestsPerSecond * percentage,

    adjustedRps = Math.ceil(result);

  switch (jobType) {
  case BULK_JOB_TYPE.PROCESS_TRANSACTION_XL:
    // 2 requests to get product details if product value is available
    // 1 request is for post transaction
    return Math.ceil(requestsPerSecond / 3);
  default:
    return adjustedRps;
  }
}

export default {
  deleteProcessJsonFileFromS3,
  getApiKey,
  getApiAuth,
  prepareTransactionPayload,
  sendTransactionsSubmittedEmail,
  submitTransactions,
  registerJob,
  unregisterJob,
  uploadPostProcessJsonFileToS3
};
