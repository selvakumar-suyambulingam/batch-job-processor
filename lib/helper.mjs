import Logger from './logger.mjs';
import Api from './api.mjs';
import { objectToQueryString } from './utils.mjs';
import { ErrorCodes, TrxBatchXLError } from './errors.mjs';

const ENDPOINT_TRX = 'async/transactions';

/**
 *
 */
async function findProductById ({ auth, productId }) {
  const { isApiError, productResponse } = await getProductById({
    apiAuth: auth, productId
  });

  if (isApiError) {
    throw new TrxBatchXLError(ErrorCodes.TRX_BATCH_XL.PRODUCT_NOT_FOUND);
  }

  return productResponse.data;
}

/**
 *
 */
async function postTransaction ({ apiAuth, request }) {
  const { data, status } = await Api.post({
    url: ENDPOINT_TRX, data: request, apiAuth
  });

  // return an object with data or errors
  if (status === 201) {
    return { data };
  }

  return { errors: data.errors };
}

/**
 *
 */
async function getProductById ({ apiAuth, productId }) {
  // TODO: refactor (try catch )
  const functionName = 'api/products/ProductsHelper.getProductById',

    productResponse = await Api.get(
      `products/${productId}`,
      apiAuth
    );

  let isApiError = false;

  if (productResponse.status !== 200) {
    isApiError = true;

    const { status, headers, data } = productResponse;
    Logger.warn({ data, headers, status, functionName });
  }

  return { isApiError, productResponse };
}

export default {
  findProductById,
  postTransaction
};
