import AsyncRetry from 'async-retry';
import axios from 'axios';
import * as R from 'ramda';
import Config from './config.mjs';
import PackageInfo from './package_info.mjs';
import { AxiosError } from './errors.mjs';
import Logger from './logger.mjs';
import { STATSD_METRIC } from './constants.mjs';
import StatsDClient from './statsd.mjs';

let axiosInstance;

async function initAxios () {
  if (axiosInstance) {
    return;
  }

  axiosInstance = axios.create();

  axiosInstance.defaults.baseURL = Config.apiService.apiUrl;
  axiosInstance.defaults.headers.common['User-Agent'] = PackageInfo.name;
  axiosInstance.defaults.headers.common['Content-Type'] = 'application/json';
  axiosInstance.defaults.responseType = 'json';
  axiosInstance.defaults.timeout = Config.apiService.apiTimeout;

  // Axios errors are very verbose and expose sensitive information included
  // in the request eg: auth headers. These interceptors replace the default
  // axios error with a simple JS error object to prevent this exposure.
  axiosInstance.interceptors.request.use(
    null,
    async (e) => {
      throw new AxiosError(e);
    }
  );

  axiosInstance.interceptors.response.use(
    null,
    async (e) => {
      throw new AxiosError(e);
    }
  );
}

/**
 * Sends a POST request with retry logic.
 */
async function post ({ url, data, apiAuth }) {
  const requestOpts = {
      data,
      auth: apiAuth,
      method: 'post',
      url: `/${url}`
    },
    retryOpts = {
      factor: 2,
      retries: 10,
      minTimeout: 1000,
      maxTimeout: 15 * 1000
    };

  return request(requestOpts, retryOpts);
}

/**
 * Sends a GET request with retry logic.
 */
async function get (url, apiAuth) {
  const requestOpts = {
      auth: apiAuth,
      method: 'get',
      url: `/${url}`
    },
    retryOpts = {
      factor: 2,
      retries: 20,
      minTimeout: 1000,
      maxTimeout: 15 * 1000
    };

  return request(requestOpts, retryOpts);
}

/**
 * Makes a request with retry logic.
 */
async function request (requestOpts, retryOpts) {
  const functionName = 'lib/transaction_api.request',
    redactedOpts = redactRequestOpts(requestOpts);

  Logger.info({ requestOpts: redactedOpts, functionName });

  await initAxios();

  try {
    monitorMemoryUsage();
  } catch (err) {
    Logger.warn({ err, functionName }, 'Monitor Memory Usage Failed');
  }

  try {
    const response = await AsyncRetry(
      retryRequestHelper.bind(null, requestOpts),
      retryOpts
    );

    return response;
  } catch (err) {
    Logger.warn({ err, requestOpts: redactedOpts, functionName });
    return handleErrorResponse(err);
  }
}

/**
 * Helper for retrying requests, called by async-retry.
 */
async function retryRequestHelper (reqOpts, bail, attempt) {
  const functionName = 'lib/transaction_api.retryRequestHelper',
    redactedOpts = redactRequestOpts(reqOpts);

  if (attempt > 1) {
    Logger.trace({ attempt, requestOpts: redactedOpts, functionName });
  }

  try {
    const response = await axiosInstance(reqOpts),
      { status, headers, data } = response;

    return { status, headers, data };
  } catch (err) {
    if (
      err.response?.status === 429
      || err.response?.status === 502
      || err.response?.status === 503
    ) {
      Logger.warn(
        { attempt, requestOpts: redactedOpts, functionName },
        'Too Many Requests or Service Unavailable (429/502/503)'
      );
      throw new Error(`Attempt ${attempt} failed`);
    }

    return bail(err);
  }
}

/**
 * Handles error responses, logging the error if necessary.
 */
function handleErrorResponse (err) {
  const functionName = 'lib/transaction_api.handleErrorResponse';

  if (!err.response) {
    return { status: 500 };
  }

  Logger.warn({
    response: {
      status: err.response.status,
      headers: err.response.headers,
      data: err.response.data
    },
    functionName
  }, 'API error response');

  return err.response;
}

/**
 *
 */
function monitorMemoryUsage () {
  const memoryUsageThresholdMB
    = Config?.monitoring?.memoryUsageThresholdMB ?? 400,
    memoryUsage = process.memoryUsage(),
    usedMemory = memoryUsage.rss,
    heapUsed = memoryUsage.heapUsed,
    heapTotal = memoryUsage.heapTotal,

    HIGH_MEMORY_THRESHOLD = memoryUsageThresholdMB * 1024 * 1024,
    memoryPercentage = (usedMemory / heapTotal) * 100;

  if (usedMemory > HIGH_MEMORY_THRESHOLD) {
    StatsDClient.increment(STATSD_METRIC.HIGH_MEMORY_CONSUMPTION);

    Logger.warn({ memoryUsage, memoryPercentage, usedMemory, heapUsed, heapTotal }, 'High memory usage detected');
  }
}

/**
 * Redacts sensitive information from request options.
 */
function redactRequestOpts (reqOpts) {
  const redactTerm = '[REDACTED]',
    redactAuthPass = R.set(R.lensPath(['auth', 'password']), redactTerm);

  return R.pipe(redactAuthPass)(reqOpts);
}

/**
 *
 */
export default {
  get,
  post
};
