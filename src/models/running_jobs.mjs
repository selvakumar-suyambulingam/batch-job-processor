/**
 * @author Selvakumar Suyambulingam
 */
import DBHelper from '../../lib/db_helper.mjs';

/**
 *
 */
async function register ({
  accountId,
  jobId,
  maxConcurrentRunningJobCount
}) {
  const params = DBHelper.queryParams(),

    sql = `
      WITH running_count AS (
          SELECT COUNT(*) AS active_jobs 
          FROM ggcore.running_jobs
          WHERE completed_at IS NULL
      )
      INSERT INTO ggcore.running_jobs (job_id, account_id)
      SELECT ${params.add(jobId)}, ${params.add(accountId)}
      WHERE (SELECT active_jobs FROM running_count) < ${params.add(maxConcurrentRunningJobCount)}
        AND NOT EXISTS (
          SELECT 1 FROM ggcore.running_jobs 
          WHERE account_id = ${params.add(accountId)} AND completed_at IS NULL
        )
      RETURNING job_id;
  `;

  return DBHelper.findOne({
    sql, params: params.getParams()
  });
}

/**
 *
 */
async function unregister ({ accountId, jobId }) {
  const params = DBHelper.queryParams(),
    sql = `
      UPDATE ggcore.running_jobs
      SET completed_at = NOW()
      WHERE job_id = ${params.add(jobId)}
        AND account_id = ${params.add(accountId)}
        AND completed_at IS NULL
      RETURNING job_id;
    `;

  return DBHelper.query({
    sql, params: params.getParams()
  });
}

/**
 *
 */
export default {
  register,
  unregister
};
