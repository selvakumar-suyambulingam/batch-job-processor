import { strict as assert } from 'assert';
import { stub, restore } from 'sinon';
import { STATSD_METRIC } from '../../lib/constants.mjs';
import Config, { init as configInit } from '../../lib/config.mjs';
import Logger, { init as loggerInit } from '../../lib/logger.mjs';
import { init as packageInfoInit } from '../../lib/package_info.mjs';
import StatsDClient, { init as statsDInit } from '../../lib/statsd.mjs';
import Helper from '../processor/transaction_post_processor/helper.mjs';
import TransactionPostProcessor from '../processor/transaction_post_processor/index.mjs';
import JobHelper from '../helpers/job_helper.mjs';

process.env.NODE_ENV = 'auto_test';

describe('Test Transaction Post Processor Index', async () => {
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
    stub(JobHelper, 'pollJobCompletionStatus').resolves();
    stub(Helper, 'sendMessageToResultExportSQS').resolves();
    stub(Helper, 'deletePostProcessJsonFileFromS3').resolves();
    stub(StatsDClient, 'increment');
  });

  afterEach(async () => {
    restore();
  });

  describe('execute', () => {
    it('should execute the transaction post processor workflow successfully', async () => {
      const mockJob = {
          id: 'test-job',
          type: 'test-type',
          itemsCount: 10,
          params: { accountId: 'test-account' }
        },
        mockDelivery = { status: 'success' };

      await TransactionPostProcessor.execute({
        job: mockJob, delivery: mockDelivery
      });

      assert(JobHelper.pollJobCompletionStatus.calledOnceWith({ jobId: 'test-job', jobItemCount: 10 }));
      assert(Helper.sendMessageToResultExportSQS.calledOnceWith({
        accountId: 'test-account',
        jobId: 'test-job',
        jobType: 'test-type',
        delivery: mockDelivery
      }));
      assert(Helper.deletePostProcessJsonFileFromS3.calledOnceWith('test-job'));
      assert(StatsDClient.increment.calledWith(
        STATSD_METRIC.TRX_POST_PROCESSOR_BEGINS_TOTAL
      ));
      assert(StatsDClient.increment.calledWith(
        STATSD_METRIC.TRX_POST_PROCESSOR_ENDS_TOTAL
      ));
    });

    it('should handle job completion status polling failure', async () => {
      const mockJob = {
          id: 'test-job',
          type: 'test-type',
          itemsCount: 10,
          params: { accountId: 'test-account' }
        },
        mockDelivery = { status: 'success' },
        error = new Error('Polling failed');

      JobHelper.pollJobCompletionStatus.rejects(error);

      await assert.rejects(
        () => TransactionPostProcessor.execute({
          job: mockJob, delivery: mockDelivery
        }),
        error
      );

      assert(StatsDClient.increment.calledWith(
        STATSD_METRIC.TRX_POST_PROCESSOR_POLL_STATUS_FAILS_TOTAL
      ));
    });
  });
});
