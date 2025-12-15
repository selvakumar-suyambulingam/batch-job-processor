export const BULK_JOB_TYPE = Object.freeze({
  PROCESS_TRANSACTION_XL: 'PROCESS_TRANSACTION_XL',
  PROCESS_BULK_PIN_TRANSACTION: 'PROCESS_BULK_PIN_TRANSACTION'
});

export const JOB_ITEM_STATUS = Object.freeze({
  SUBMISSION_PENDING: 'SUBMISSION_PENDING',
  SUBMISSION_SUCCESSFUL: 'SUBMISSION_SUCCESSFUL',
  SUBMISSION_FAILED: 'SUBMISSION_FAILED',
  SUBMISSION_UPDATE: 'SUBMISSION_UPDATE',
  PROCESSING_SUCCESSFUL: 'PROCESSING_SUCCESSFUL',
  PROCESSING_FAILED: 'PROCESSING_FAILED'
});

export const PROCESS_TYPE = Object.freeze({
  PROCESS: 'PROCESS',
  POST_PROCESS: 'POST_PROCESS'
});

export const STATSD_METRIC = {
  API_KEY_RPS_LESS_THAN_20: 'api_key_rps_less_than_20',
  PROCESS_DURATION_MILLISECONDS: 'process_duration_milliseconds',
  PROCESS_FAILS_TOTAL: 'process_fails_total',
  S3_READ_FAILS_TOTAL: 's3_read_fails_total',

  HIGH_MEMORY_CONSUMPTION: 'high_memory_consumption',

  // Transaction Processor
  TRX_PROCESSOR_BEGINS_TOTAL: 'process_begins_total',
  TRX_PROCESSOR_ENDS_TOTAL: 'process_ends_total',
  TRX_PROCESSOR_S3_DEL_FAILS_TOTAL: 'process_s3_del_fails_total',
  TRX_PROCESSOR_S3_PUT_FAILS_TOTAL: 'process_s3_put_fails_total',
  TRX_PROCESSOR_REGISTRATION_WAIT_OVER_1H: 'process_job_register_wait_one_hour_total',
  TRX_PROCESSOR_JOB_REGISTER_FAILS_TOTAL: 'process_job_register_fails_total',
  TRX_PROCESSOR_JOB_UNREGISTER_FAILS_TOTAL: 'process_job_unregister_fails_total',
  TRX_PROCESSOR_SUBMISSION_FAILS_TOTAL: 'process_submission_fails_total',

  // Transaction Post Processor
  TRX_POST_PROCESSOR_BEGINS_TOTAL: 'post_process_begins_total',
  TRX_POST_PROCESSOR_ENDS_TOTAL: 'post_process_ends_total',
  TRX_POST_PROCESSOR_POLL_STATUS_FAILS_TOTAL: 'post_process_poll_status_fails_total',
  TRX_POST_PROCESSOR_STATUS_CHECK_WAIT_OVER_1H: 'post_process_status_check_wait_one_hour_total',
  TRX_POST_PROCESSOR_S3_DEL_FAILS_TOTAL: 'post_process_s3_del_fails_total',
  TRX_POST_PROCESSOR_SQS_PUT_FAILS_TOTAL: 'post_process_sqs_put_fails_total'
};
