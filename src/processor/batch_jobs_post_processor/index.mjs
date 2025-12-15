import JobHelper from '../../helpers/job_helper.mjs';
import Logger from '../../../lib/logger.mjs';
import Helper from './helper.mjs';
import { STATSD_METRIC } from '../../../lib/constants.mjs';
import StatsDClient from '../../../lib/statsd.mjs';

/**
 *
 */
async function execute ({ job, delivery }) {
  const functionName = 'processor/batch_jobs_post_processor/index.execute',
    { id: jobId, type: jobType, itemsCount: jobItemCount, params } = job,
    { accountId } = params;

  Logger.info({ functionName, jobId, jobType, jobItemCount, params, delivery }, 'Begin');

  StatsDClient.increment(
    STATSD_METRIC.TRX_POST_PROCESSOR_BEGINS_TOTAL,
    {
      accountId,
      jobType
    }
  );

  try {
    await JobHelper.pollJobCompletionStatus({ jobId, jobItemCount });
  } catch (err) {
    Logger.warn({ err, functionName }, 'Checking job completion status failed');
    StatsDClient.increment(
      STATSD_METRIC.TRX_POST_PROCESSOR_POLL_STATUS_FAILS_TOTAL,
      {
        accountId,
        jobType
      }
    );
    throw err;
  }

  await Helper.sendMessageToResultExportSQS({
    accountId, jobId, jobType, delivery
  });

  await Helper.deletePostProcessJsonFileFromS3(jobId);

  StatsDClient.increment(
    STATSD_METRIC.TRX_POST_PROCESSOR_ENDS_TOTAL,
    {
      accountId,
      jobType
    }
  );

  Logger.info({ functionName }, 'End');
}

export default {
  execute
};
