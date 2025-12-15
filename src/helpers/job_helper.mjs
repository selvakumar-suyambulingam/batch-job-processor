import JobsModel from '../models/jobs.mjs';
import Logger from '../../lib/logger.mjs';
import { STATSD_METRIC } from '../../lib/constants.mjs';
import StatsDClient from '../../lib/statsd.mjs';

async function pollJobCompletionStatus ({ jobId, jobItemCount }) {
  const functionName = 'helpers/job_helper.pollJobCompletionStatus',
    maxAttempts = 100,
    OneMinute = 60 * 1000,
    thirtyMinutes = 30 * 60 * 1000;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    Logger.info({ jobId, attempt, functionName }, 'Checking job completion status');

    if (attempt === 61) {
      StatsDClient.increment(
        STATSD_METRIC.TRX_POST_PROCESSOR_STATUS_CHECK_WAIT_OVER_1H
      );
    }

    try {
      const jobStatus = await JobsModel.getJobCompletionStatus({ jobId }),
        completedJobItemCount = jobStatus.completedJobItemCount,
        isJobCompleted = Number(jobItemCount) === Number(completedJobItemCount);

      if (isJobCompleted) {
        Logger.info({ functionName }, 'Job completed');
        return;
      }
    } catch (err) {
      Logger.warn({ jobId, attempt, functionName, err }, 'Error checking job completion status');
    }

    if (attempt === maxAttempts) {
      Logger.error({ jobId, functionName }, 'Max retry attempts reached');
      throw new Error('Max retry attempts reached');
    }

    const retryDelay = attempt <= 60
      ? OneMinute
      : thirtyMinutes;

    Logger.info(
      { jobId, attempt, functionName },
      `Job not complete yet, retrying in ${retryDelay / 1000} seconds`
    );

    await new Promise((resolve) => setTimeout(resolve, retryDelay));
  }
}

/**
 *
 */
export default {
  pollJobCompletionStatus
};
