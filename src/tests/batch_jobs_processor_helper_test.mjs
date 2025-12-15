import { strict as assert } from 'assert';
import { match, stub, restore } from 'sinon';
import { API_KEY_TYPE, JOB_ITEM_STATUS, STATSD_METRIC } from '../../lib/constants.mjs';
import Config, { init as configInit } from '../../lib/config.mjs';
import Logger, { init as loggerInit } from '../../lib/logger.mjs';
import { init as packageInfoInit } from '../../lib/package_info.mjs';
import CryptoLib from 'crypto';
import ApiKeys from '../models/api_keys.mjs';
import JobItemStatus from '../models/job_item_status.mjs';
import ProductsModel from '../models/products.mjs';
import RunningJobsModel from '../models/running_jobs.mjs';
import Helper from '../../lib/helper.mjs';
import AmazonS3 from '../../lib/amazon_s3.mjs';
import Mailer from '../../lib/mailer.mjs';
import StatsDClient, { init as statsDInit } from '../../lib/statsd.mjs';
import Helper from '../processor/transaction_processor/helper.mjs';

process.env.NODE_ENV = 'auto_test';

describe('Test Transaction Processor Helper', async () => {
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

  describe('getApiKey', () => {
    it('should return API key', async () => {
      const mockApiKey = {
          key: 'dt-shop-key',
          requestsPerSecond: 10
        };

      stub(ApiKeys, 'findByAccountIdAndKey').resolves(mockApiKey);

      const result = await Helper.getApiKey({
        accountId: 'test-account'
      });

      assert.deepStrictEqual(result, {
        id: mockApiKey.id,
        key: mockApiKey.key,
        secret: mockApiKey.secret,
        requestsPerSecond: 10
      });
    });

    it('should return API key', async () => {
      const mockApiKey = {
        id: 'id',
        key: 'key',
        secret: 'secret',
        requestsPerSecond: 10
      };

      stub(ApiKeys, 'findByAccountId').resolves(mockApiKey);

      const result = await Helper.getApiKey({
        accountId: 'test-account'
      });

      assert.deepStrictEqual(result, {
        id: mockApiKey.id,
        key: mockApiKey.key,
        secret: mockApiKey.secret,
        requestsPerSecond: mockApiKey.requestsPerSecond
      });
    });
  });

  describe('getApiAuth', () => {
    it('should decrypt secret and return auth object', async () => {
      const mockDecryptedPassword = 'decrypted-password';
      stub(CryptoLib.V1.AES256, 'DecryptText').resolves(mockDecryptedPassword);

      const result = await Helper.getApiAuth({
        key: 'test-key',
        secret: 'encrypted-secret'
      });

      assert.deepStrictEqual(result, {
        username: 'test-key',
        password: mockDecryptedPassword
      });
    });
  });

  describe('prepareTransactionPayload', () => {
    it('should create transaction payload successfully', async () => {
      const mockJobItem = {
          id: 'job-item-id',
          details: {
            product_id: 'product-id',
            mobile_number: '1234567890'
          }
        },

        mockProduct = {
          id: 'product-id',
          type: 'standard'
        };

      stub(Helper, 'findProductById').resolves(mockProduct);

      const result = await Helper.prepareTransactionPayload({
        jobItem: mockJobItem,
        accountId: 'test-account',
        apiAuth: { username: 'test', password: 'test' }
      });

      assert.strictEqual(result.external_id, 'job-item-id');
      assert.strictEqual(result.product_id, 'product-id');
      assert.deepStrictEqual(result.credit_party_identifier, {
        mobile_number: '1234567890'
      });
    });

    it('should handle errors and insert failed status', async () => {
      const mockJobItem = {
        id: 'job-item-id',
        details: {
          product_id: 15385,
          product_value: 20,
          mobile_number: '1234567890'
        }
      };

      stub(Helper, 'findProductById').rejects(new Error('Test error'));
      stub(JobItemStatus, 'insert').resolves();

      const result = await Helper.prepareTransactionPayload({
        jobItem: mockJobItem,
        accountId: 'test-account',
        apiAuth: { username: 'test', password: 'test' }
      });

      assert.strictEqual(!result, true);
      assert(JobItemStatus.insert.calledWith({
        jobItemId: 'job-item-id',
        status: JOB_ITEM_STATUS.SUBMISSION_FAILED,
        details: match.object
      }));
    });
  });

  describe('sendTransactionsSubmittedEmail', () => {
    it('should send emails to all recipients', async () => {
      const mockProductName = 'Test Product',
        mockRecipients = [
          { email: 'test1@example.com', name: 'Test User 1' },
          { email: 'test2@example.com', name: 'Test User 2' }
        ];

      stub(ProductsModel, 'findNameById').resolves(mockProductName);
      stub(Mailer, 'sendTrxBatchXLSubmittedEmail').resolves();

      await Helper.sendTransactionsSubmittedEmail({
        jobId: 'test-job',
        jobItemCount: 10,
        recipients: mockRecipients
      });

      assert.strictEqual(Mailer.sendTrxBatchXLSubmittedEmail.callCount, 2);
      assert.deepStrictEqual(
        Mailer.sendTrxBatchXLSubmittedEmail.firstCall.args[0],
        {
          jobId: 'test-job',
          jobItemCount: 10,
          userEmail: 'test1@example.com',
          userFullName: 'Test User 1'
        }
      );
    });
  });

  describe('registerJob', () => {
    it('should register job successfully', async () => {
      const mockResult = { job_id: 'c24c0766-9032-4cd9-b773-79514789d73e' };
      stub(RunningJobsModel, 'register').resolves(mockResult);

      const result = await Helper.registerJob({
        accountId: 'test-account',
        jobId: 'test-job',
        maxConcurrentRunningJobCount: 5
      });

      assert.deepStrictEqual(result, mockResult);
      assert(RunningJobsModel.register.calledWith({
        accountId: 'test-account',
        jobId: 'test-job',
        maxConcurrentRunningJobCount: 5
      }));
    });

    it('should handle registration failure', async () => {
      const error = new Error('Registration failed');
      stub(RunningJobsModel, 'register').rejects(error);
      stub(StatsDClient, 'increment');

      await assert.rejects(
        () => Helper.registerJob({
          accountId: 'test-account',
          jobId: 'test-job',
          maxConcurrentRunningJobCount: 5
        }),
        error
      );

      assert(StatsDClient.increment.calledWith(
        STATSD_METRIC.TRX_PROCESSOR_JOB_REGISTER_FAILS_TOTAL
      ));
    });
  });

  describe('unregisterJob', () => {
    it('should unregister job successfully', async () => {
      stub(RunningJobsModel, 'unregister').resolves();

      await Helper.unregisterJob({
        accountId: 'test-account',
        jobId: 'test-job'
      });

      assert(RunningJobsModel.unregister.calledWith({
        accountId: 'test-account',
        jobId: 'test-job'
      }));
    });

    it('should handle unregistration failure', async () => {
      const error = new Error('Unregistration failed');
      stub(RunningJobsModel, 'unregister').rejects(error);
      stub(StatsDClient, 'increment');
      await Helper.unregisterJob({
        accountId: 'test-account',
        jobId: 'test-job'
      });

      assert(StatsDClient.increment.calledWith(
        STATSD_METRIC.TRX_PROCESSOR_JOB_UNREGISTER_FAILS_TOTAL
      ));
    });
  });

  describe('uploadPostProcessJsonFileToS3', () => {
    it('should upload post process json file successfully', async () => {
      const mockJob = {
          id: 'test-job',
          items: ['item1', 'item2'],
          type: 'test-type',
          params: { param1: 'value1' }
        },

        mockDelivery = { status: 'success' };
      stub(AmazonS3, 'put').resolves();

      await Helper.uploadPostProcessJsonFileToS3({
        job: mockJob,
        delivery: mockDelivery
      });

      assert(AmazonS3.put.calledWith({
        key: 'transaction-processor/test-job.json',
        payload: match.string,
        s3BucketName: Config.amazon.transactionProcessorS3Bucket,
        contentType: 'application/json'
      }));
    });

    it('should handle upload failure', async () => {
      const mockJob = {
          id: 'test-job',
          items: ['item1', 'item2'],
          type: 'test-type',
          params: { param1: 'value1' }
        },

        mockDelivery = { status: 'success' },
        error = new Error('Upload failed');
      stub(AmazonS3, 'put').rejects(error);
      stub(StatsDClient, 'increment');

      await assert.rejects(
        () => Helper.uploadPostProcessJsonFileToS3({
          job: mockJob,
          delivery: mockDelivery
        }),
        error
      );

      assert(StatsDClient.increment.calledWith(
        STATSD_METRIC.TRX_PROCESSOR_S3_PUT_FAILS_TOTAL
      ));
    });
  });
});
