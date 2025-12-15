import { strict as assert } from 'assert';
import { stub, restore } from 'sinon';
import { BULK_JOB_TYPE, STATSD_METRIC } from '../../lib/constants.mjs';
import Config, { init as configInit } from '../../lib/config.mjs';
import Logger, { init as loggerInit } from '../../lib/logger.mjs';
import { init as packageInfoInit } from '../../lib/package_info.mjs';
import AmazonS3 from '../../lib/amazon_s3.mjs';
import StatsDClient, { init as statsDInit } from '../../lib/statsd.mjs';
import Helper from '../processor/transaction_post_processor/helper.mjs';
import { Queue } from 'common-libraries';

process.env.NODE_ENV = 'auto_test';

describe('Test Transaction Post Processor Helper', async () => {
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
  });

  afterEach(async () => {
    restore();
  });

  describe('deletePostProcessJsonFileFromS3', () => {
    it('should delete post process json file from S3 successfully', async () => {
      stub(AmazonS3, 'remove').resolves();

      await Helper.deletePostProcessJsonFileFromS3('test-job');

      assert(AmazonS3.remove.calledWith({
        key: 'transaction-processor/test-job.json',
        s3BucketName: Config.amazon.transactionProcessorS3Bucket
      }));
    });

    it('should handle deletion failure', async () => {
      const error = new Error('Deletion failed');
      stub(AmazonS3, 'remove').rejects(error);
      stub(StatsDClient, 'increment');

      await assert.rejects(
        () => Helper.deletePostProcessJsonFileFromS3('test-job'),
        error
      );

      assert(StatsDClient.increment.calledWith(
        STATSD_METRIC.TRX_POST_PROCESSOR_S3_DEL_FAILS_TOTAL
      ));
    });
  });

  describe('sendMessageToResultExportSQS', () => {
    it('should send message to result export SQS successfully', async () => {
      const mockExportWorkerQ = {
        instant: stub().resolves()
      };
      stub(Queue, 'ExportWorkerQ').returns(mockExportWorkerQ);

      const mockJobData = {
        accountId: 'test-account',
        jobId: 'test-job',
        jobType: BULK_JOB_TYPE.PROCESS_TRANSACTION_XL,
        delivery: {
          type: 'email',
          params: {
            to: [{
              name: 'Test test',
              email: 'test@test.com'
            }]
          }
        }
      };

      await Helper.sendMessageToResultExportSQS(mockJobData);

      assert(mockExportWorkerQ.instant.calledOnce);
      const [exportWorkerQData] = mockExportWorkerQ.instant.firstCall.args;
      assert.strictEqual(exportWorkerQData.exportItem, 'process_transaction_xl_result');
      assert.deepStrictEqual(exportWorkerQData.params.filters, {
        accountId: 'test-account',
        jobId: 'test-job'
      });
      assert.deepStrictEqual(exportWorkerQData.delivery, {
        type: 'email',
        params: {
          to: [{
            name: 'Test test',
            email: 'test@test.com'
          }]
        }
      });
    });

    it('should handle SQS message sending failure', async () => {
      const mockExportWorkerQ = {
        instant: stub().resolves()
      };
      stub(Queue, 'ExportWorkerQ').returns(mockExportWorkerQ);
      stub(StatsDClient, 'increment');

      const mockJobData = {
        accountId: 'test-account',
        jobId: 'test-job',
        jobType: BULK_JOB_TYPE.PROCESS_TRANSACTION_XL
      };

      await assert.rejects(
        Helper.sendMessageToResultExportSQS(mockJobData)
      );
    });
  });
});
