/**
 * @author Selvakumar Suyambulingam
 */
import DBHelper from '../../lib/db_helper.mjs';

/**
 *
 */
async function getJobCompletionStatus ({ jobId }) {
  const params = DBHelper.queryParams(),

    sql = `
  SELECT COUNT(DISTINCT ji.id) AS "completedJobItemCount"
  FROM ggcore.job_items ji
  JOIN ggcore.job_item_status jis
    ON ji.id = jis.job_item_id
  WHERE
    ji.job_id = ${params.add(jobId)}
    AND jis.status IN ('PROCESSING_SUCCESSFUL', 'PROCESSING_FAILED', 'SUBMISSION_FAILED')
  `;

  return DBHelper.findOne({ sql, params: params.getParams() });
}

/**
 *
 */
export default {
  getJobCompletionStatus
};
