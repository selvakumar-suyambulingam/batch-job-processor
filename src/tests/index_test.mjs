import { strict as assert } from 'assert';
import { match, stub, restore } from 'sinon';
import { PROCESS_TYPE, STATSD_METRIC } from '../../lib/constants.mjs';
import Config, { init as configInit } from '../../lib/config.mjs';
import Logger, { init as loggerInit } from '../../lib/logger.mjs';
import { init as packageInfoInit } from '../../lib/package_info.mjs';
import AmazonS3 from '../../lib/amazon_s3.mjs';
import StatsDClient, { init as statsDInit } from '../../lib/statsd.mjs';
import BatchJobsProcessor from '../processor/batch_jobs_processor/index.mjs';
import BatchJobsPostProcessor from '../processor/batch_jobs_post_processor/index.mjs';
import { run } from '../processor/index.mjs';

process.env.NODE_ENV = 'auto_test';
process.env.S3_FILE_NAME = 'transaction-processor/test-job-id.json';

describe('Test Transaction Processor Index', async () => {
  before(async () => {
    await packageInfoInit();
    await loggerInit();
    await configInit();

    if (Config.logLevel) {
      Logger.level = Config.logLevel;
    }

    statsDInit();
  });

  after(async () => {
    restore();
  });

  beforeEach(async () => {
    stub(AmazonS3, 'get').resolves(Buffer.from(JSON.stringify({ processType: PROCESS_TYPE.PROCESS })));
    stub(BatchJobsProcessor, 'execute').resolves();
    stub(BatchJobsPostProcessor, 'execute').resolves();
    stub(StatsDClient, 'increment');
    stub(StatsDClient, 'timing');
    stub(Logger, 'error');
    stub(Logger, 'warn');
  });

  afterEach(async () => {
    restore();
  });

  describe('run', () => {
    it('should execute the transaction processor workflow', async () => {
      const jobData = {
        processType: PROCESS_TYPE.PROCESS
      };
      AmazonS3.get.resolves(Buffer.from(JSON.stringify(jobData)));

      await run();

      assert(BatchJobsProcessor.execute.calledOnceWith(jobData));
      assert(StatsDClient.increment.neverCalledWith(
        STATSD_METRIC.PROCESS_FAILS_TOTAL
      ));
      assert(StatsDClient.timing.called);
    });

    it('should log an error if job ID is not available', async () => {
      process.env.S3_FILE_NAME = '';
      await run();
      assert(Logger.error.calledWith({ functionName: 'processor/index.run' }, 'JOB_ID not available'));
    });

    it('should log an error and increment fail metric if processor function throws an error', async () => {
      const jobData = {
        processType: PROCESS_TYPE.PROCESS
      };
      AmazonS3.get.resolves(Buffer.from(JSON.stringify(jobData)));
      BatchJobsProcessor.execute.rejects(new Error('Test error'));

      await run();

      assert(Logger.error.calledWith(
        match({ err: match.instanceOf(Error), functionName: 'processor/index.run' }),
        'Process failed'
      ));
      assert(StatsDClient.increment.calledWith(
        STATSD_METRIC.PROCESS_FAILS_TOTAL
      ));
    });

    it('should log a warning and increment S3 read fail metric if reading from S3 fails', async () => {
      AmazonS3.get.rejects(new Error('S3 read error'));

      try {
        await run();
        assert.fail('Expected an error but none was thrown');
      } catch (error) {
        assert(Logger.warn.calledWith(match.has('err', match.instanceOf(Error)), 'processor/index.readFileFromS3'));
        assert(StatsDClient.increment.calledWith(
          STATSD_METRIC.S3_READ_FAILS_TOTAL
        ));
      }
    });
  });
});
