import Config from '../../../lib/config.mjs';
import Logger from '../../../lib/logger.mjs';
import Helper from './helper.mjs';
import { STATSD_METRIC } from '../../../lib/constants.mjs';
import StatsDClient from '../../../lib/statsd.mjs';

/**
 *
 */
async function execute ({ job, requestOrigin, delivery }) {
  const functionName = 'processor/batch_jobs_processor/index.execute',
    { id: jobId, items: jobItems, type: jobType, params } = job,
    { accountId } = params,
    jobItemCount = jobItems.length,
    maxConcurrentRunningJobCount
    = Config?.execution?.maxConcurrentRunningJobCount || 5,
    delayBeforeCheckingRunningJobsInSeconds
    = Config.execution.delayBeforeCheckingRunningJobsInSeconds || 60;

  Logger.info({ functionName, accountId, jobId, jobItemCount }, 'Begin');

  let registeredJob,
    attempt = 0;

  do {
    attempt++;
    registeredJob = await Helper.registerJob({
      accountId,
      jobId,
      maxConcurrentRunningJobCount
    });

    if (registeredJob) {
      Logger.info({ functionName, accountId, registeredJob }, 'Job registered successfully.');
    } else {
      Logger.warn({ accountId, attempt, functionName }, `Job registration failed. Retry after ${delayBeforeCheckingRunningJobsInSeconds}s`);

      if (attempt * delayBeforeCheckingRunningJobsInSeconds > 3600) {
        StatsDClient.increment(
          STATSD_METRIC.TRX_PROCESSOR_REGISTRATION_WAIT_OVER_1H
        );
      }

      await new Promise((resolve) => setTimeout(
        resolve,
        delayBeforeCheckingRunningJobsInSeconds * 1000
      ));
    }
  } while (!registeredJob);

  StatsDClient.increment(
    STATSD_METRIC.TRX_PROCESSOR_BEGINS_TOTAL,
    {
      accountId,
      jobType
    }
  );

  const apiKey = await Helper.getApiKey({ accountId, requestOrigin }),
    { id: apiKeyId, key, secret, requestsPerSecond } = apiKey,

    apiAuth = await Helper.getApiAuth({ key, secret });

  Logger.info({ functionName, apiKeyId, requestsPerSecond }, 'Api Key');

  if (requestsPerSecond < 20) {
    Logger.warn({ accountId, apiKeyId, requestsPerSecond, functionName }, 'RPS < 20');
    StatsDClient.increment(
      STATSD_METRIC.API_KEY_RPS_LESS_THAN_20,
      {
        apiKeyId,
        accountId
      }
    );
  }

  await Helper.submitTransactions({
    accountId,
    apiAuth,
    jobItems,
    jobType,
    requestsPerSecond
  });

  Logger.info({ functionName, jobId }, 'Transactions Submitted');

  // Exceptions handled inside the function
  await Helper.sendTransactionsSubmittedEmail({
    jobId,
    jobItemCount,
    recipients: delivery.params.to
  });

  await Helper.deleteProcessJsonFileFromS3(jobId);

  await Helper.uploadPostProcessJsonFileToS3({ job, delivery });

  await Helper.unregisterJob({ accountId, jobId });

  StatsDClient.increment(
    STATSD_METRIC.TRX_PROCESSOR_ENDS_TOTAL,
    {
      accountId,
      jobType
    }
  );

  Logger.info({ functionName }, 'End');
}

/**
 *
 */
export default {
  execute
};
