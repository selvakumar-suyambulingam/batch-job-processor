import { BULK_JOB_TYPE, STATSD_METRIC } from '../../../lib/constants.mjs';
import Config from '../../../lib/config.mjs';
import Logger from '../../../lib/logger.mjs';
import AmazonS3 from '../../../lib/amazon_s3.mjs';
import { Queue } from 'common-libraries';
import StatsDClient from '../../../lib/statsd.mjs';
let exportWorkerQ;

function initExportWorkerQ () {
  if (exportWorkerQ) {
    return;
  }

  exportWorkerQ = new Queue.ExportWorkerQ({
    logger: Logger.child({ moduleName: 'common-libraries.Queue' }),
    endpoint: Config.amazon.sqs.resultExportEndpoint,
    region: Config.amazon.sqs.region
  });
}

/**
 *
 */
async function deletePostProcessJsonFileFromS3 (jobId) {
  const functionName = 'batch_jobs_post_processor/helper.deleteProcessJsonFileFromS3';

  try {
    await AmazonS3.remove({
      key: `batch-jobs-processor/${jobId}.json`,
      s3BucketName: Config.amazon.transactionProcessorS3Bucket
    });
    Logger.info({ functionName, jobId }, 'Delete post process json from S3 successful');
  } catch (err) {
    Logger.warn({ err, functionName }, 'Delete post process json from S3 failed');
    StatsDClient.increment(
      STATSD_METRIC.TRX_POST_PROCESSOR_S3_DEL_FAILS_TOTAL
    );
    throw err;
  }
};

/**
 *
 */
async function sendMessageToResultExportSQS ({
  accountId, jobId, jobType, delivery
}) {
  const functionName = 'batch_jobs_post_processor/helper.sendMessageToResultExportSQS',
    sqsMessage = {
      exportItem: getExportItem(jobType),
      params: {
        filters: {
          accountId,
          jobId
        }
      },
      delivery
    },
    exportWorkerQData = new Queue.ExportWorkerQDataV2(sqsMessage);

  initExportWorkerQ();

  try {
    await exportWorkerQ.instant(exportWorkerQData);
    Logger.info({ sqsMessage, functionName }, 'Message sent to result export SQS');
  } catch (err) {
    Logger.warn({ err, functionName }, 'Sending message to result export SQS failed');
    StatsDClient.increment(
      STATSD_METRIC.TRX_POST_PROCESSOR_SQS_PUT_FAILS_TOTAL
    );
    throw err;
  }
}

/**
 *
 */
function getExportItem (jobType) {
  switch (jobType) {
  case BULK_JOB_TYPE.PROCESS_TRANSACTION_XL:
    return 'process_transaction_xl_result';
  default:
    throw new Error('Invalid job type');
  }
}

export default {
  deletePostProcessJsonFileFromS3,
  sendMessageToResultExportSQS
};
