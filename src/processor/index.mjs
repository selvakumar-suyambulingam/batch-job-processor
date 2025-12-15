import path from 'path';
import Config from '../../lib/config.mjs';
import { PROCESS_TYPE, STATSD_METRIC } from '../../lib/constants.mjs';
import Logger from '../../lib/logger.mjs';
import AmazonS3 from '../../lib/amazon_s3.mjs';
import TransactionProcessor from './batch_jobs_processor/index.mjs';
import TransactionPostProcessor from './batch_jobs_post_processor/index.mjs';
import StatsDClient from '../../lib/statsd.mjs';

/**
 *
 */
async function run () {
  const functionName = 'processor/index.run',
    jobId = path.parse(process.env.S3_FILE_NAME).name;

  if (!jobId) {
    Logger.error({ functionName }, 'JOB_ID not available');
  }

  const jobData = await readFileFromS3(jobId),
    { processType } = jobData,
    processorFn = getProcessorFn(processType),
    startTime = process.hrtime.bigint();

  try {
    await processorFn(jobData);
  } catch (err) {
    Logger.error({ err, functionName }, 'Process failed');
    StatsDClient.increment(STATSD_METRIC.PROCESS_FAILS_TOTAL);
  } finally {
    const endTime = process.hrtime.bigint(),
      duration = Number.parseFloat((endTime - startTime).toString()) / 1e6,
      sampleRate = 1,
      tags = { processType };

    StatsDClient.timing(
      STATSD_METRIC.PROCESS_DURATION_MILLISECONDS,
      duration,
      sampleRate,
      tags
    );
  }
}

/**
 *
 */
function getProcessorFn (processType) {
  switch (processType) {
  case PROCESS_TYPE.PROCESS:
    return TransactionProcessor.execute;
  case PROCESS_TYPE.POST_PROCESS:
    return TransactionPostProcessor.execute;
  default:
    throw new Error('Invalid process type');
  }
}

/**
 *  Get report data of an account from S3
 */
async function readFileFromS3 (fileName) {
  const functionName = 'processor/index.readFileFromS3';

  try {
    const jobData = await AmazonS3.get({
      key: `batch-jobs-processor/${fileName}.json`,
      s3BucketName: Config.amazon.transactionProcessorS3Bucket
    });

    return JSON.parse(
      jobData.toString('utf-8').replace(/(\r\n|\n|\r)/gm, ' ')
    );
  } catch (err) {
    Logger.warn({ err }, functionName);
    StatsDClient.increment(STATSD_METRIC.S3_READ_FAILS_TOTAL);
    throw err;
  }
};

/**
 *
 */
export { run };
