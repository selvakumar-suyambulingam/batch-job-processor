/**
 *
 */
class AxiosError extends Error {
  constructor (axiosError) {
    // Call the parent Error constructor with the message
    super(axiosError.message);
    const { status, headers, data } = axiosError?.response || {};

    // Capture stack trace and assign additional properties
    Error.captureStackTrace(this, this.constructor);
    this.response = { status, headers, data };
  }

  toJSON () {
    return {
      message: this.message,
      response: this.response,
      stack: this.stack
    };
  }
}

/**
 *
 */
class CustomError extends Error {
  constructor (opts, val) {
    let msg = opts?.message;

    if (val) {
      if (typeof val === 'object') {
        msg += `. ${JSON.stringify(val)}`;
      } else {
        msg += `. ${val}`;
      }
    }

    super(msg);

    Error.captureStackTrace(this, this.constructor);

    this.name = this.constructor.name;
    this.code = opts?.code;
  }
}

/**
 *
 */
class TrxBatchXLError extends CustomError {};

/**
 *
 */
const ErrorCodes = {
  TRX_BATCH_XL: {
    PRODUCT_NOT_FOUND: errorCodeFactory('PRODUCT_NOT_FOUND', 'Product not found')
  }
};

/**
 *
 */
function errorCodeFactory (code, message) {
  message = message.replace(/\n+/g, ' ').replace(/\s+/g, ' ');

  return {
    code,
    message
  };
}

export { AxiosError, TrxBatchXLError, ErrorCodes };
