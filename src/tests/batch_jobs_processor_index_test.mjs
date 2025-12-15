import { strict as assert } from 'assert';
import { stub, restore } from 'sinon';
import { STATSD_METRIC } from '../../lib/constants.mjs';
import Config, { init as configInit } from '../../lib/config.mjs';
import Logger, { init as loggerInit } from '../../lib/logger.mjs';
import { init as packageInfoInit } from '../../lib/package_info.mjs';
import StatsDClient, { init as statsDInit } from '../../lib/statsd.mjs';
import Helper from '../processor/transaction_processor/helper.mjs';
import JobsModel from '../models/jobs.mjs';
import TransactionProcessor from '../processor/transaction_processor/index.mjs';

process.env.NODE_ENV = 'auto_test';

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
    stub(Helper, 'registerJob').resolves({ job_id: 'test-job' });
    stub(Helper, 'getApiKey').resolves({ id: 787, requestsPerSecond: 20 });
    stub(Helper, 'getsApiAuth').resolves({
      password: 'test-password',
      username: 'test-username'
    });
    stub(Helper, 'submitTransactions').resolves();
    stub(Helper, 'sendTransactionsSubmittedEmail').resolves();
    stub(Helper, 'deleteProcessJsonFileFromS3').resolves();
    stub(Helper, 'uploadPostProcessJsonFileToS3').resolves();
    stub(Helper, 'unregisterJob').resolves();
    stub(StatsDClient, 'increment');
  });

  afterEach(async () => {
    restore();
  });

  describe('execute', () => {
    it('should execute the transaction processor workflow successfully', async () => {
      const mockJob = {
          id: 'test-job',
          type: 'test-type',
          items: [{ id: 'item-1' }, { id: 'item-2' }],
          params: { accountId: 'test-account' },
          apiAuth: {
            password: 'test-password',
            username: 'test-username'
          }
        },
        mockDelivery = { params: { to: ['test@example.com'] } };

      await TransactionProcessor.execute({
        job: mockJob, requestOrigin: mockRequestOrigin, delivery: mockDelivery
      });

      assert(Helper.registerJob.calledOnceWith({
        accountId: 'test-account',
        jobId: 'test-job',
        maxConcurrentRunningJobCount: 2
      }));
      assert(Helper.getApiKey.calledOnceWith({ accountId: 'test-account' }));
      assert(Helper.getApiAuth.calledOnce);
      assert(Helper.submitTransactions.calledOnceWith({
        accountId: 'test-account',
        apiAuth: mockJob.apiAuth,
        jobItems: mockJob.items,
        jobType: 'test-type',
        requestsPerSecond: 20
      }));

      assert(Helper.sendTransactionsSubmittedEmail.calledOnceWith({
        jobId: 'test-job',
        jobItemCount: 2,
        recipients: ['test@example.com']
      }));
      assert(Helper.deleteProcessJsonFileFromS3.calledOnceWith('test-job'));
      assert(
        Helper.uploadPostProcessJsonFileToS3.calledOnceWith({
          job: mockJob, delivery: mockDelivery
        })
      );
      assert(Helper.unregisterJob.calledOnceWith({ accountId: 'test-account', jobId: 'test-job' }));
      assert(StatsDClient.increment.calledWith(
        STATSD_METRIC.TRX_PROCESSOR_BEGINS_TOTAL,
        { accountId: 'test-account', jobType: 'test-type' }
      ));
      assert(StatsDClient.increment.calledWith(
        STATSD_METRIC.TRX_PROCESSOR_ENDS_TOTAL,
        { accountId: 'test-account', jobType: 'test-type' }
      ));
    });

    it('should handle job registration failure', async () => {
      const mockJob = {
          id: 'test-job',
          type: 'test-type',
          items: [{ id: 'item-1' }, { id: 'item-2' }],
          params: { accountId: 'test-account' }
        },
        mockDelivery = { params: { to: ['test@example.com'] } },
        error = new Error('Registration failed');

      Helper.getApiKey.rejects(error);

      await assert.rejects(
        () => TransactionProcessor.execute({
          job: mockJob,
          requestOrigin: mockRequestOrigin,
          delivery: mockDelivery
        }),
        error
      );
    });

    it('should handle transaction submission failure', async () => {
      const mockJob = {
          id: 'test-job',
          type: 'test-type',
          items: [{ id: 'item-1' }, { id: 'item-2' }],
          params: { accountId: 'test-account' }
        },
        mockDelivery = { params: { to: ['test@example.com'] } },
        error = new Error('Submission failed');

      Helper.submitTransactions.rejects(error);

      await assert.rejects(
        () => TransactionProcessor.execute({
          job: mockJob,
          requestOrigin: mockRequestOrigin,
          delivery: mockDelivery
        }),
        error
      );
    });

    it('should handle job unregistration failure', async () => {
      const mockJob = {
          id: 'test-job',
          type: 'test-type',
          items: [{ id: 'item-1' }, { id: 'item-2' }],
          params: { accountId: 'test-account' }
        },
        mockDelivery = { params: { to: ['test@example.com'] } },
        error = new Error('Unregistration failed');

      Helper.unregisterJob.rejects(error);

      await assert.rejects(
        () => TransactionProcessor.execute({
          job: mockJob,
          requestOrigin: mockRequestOrigin,
          delivery: mockDelivery
        }),
        error
      );

      assert(Helper.unregisterJob.calledOnceWith({ accountId: 'test-account', jobId: 'test-job' }));

      assert(StatsDClient.increment.neverCalledWith(
        STATSD_METRIC.TRX_PROCESSOR_ENDS_TOTAL,
        { accountId: 'test-account', jobType: 'test-type' }
      ));
    });
  });
});
