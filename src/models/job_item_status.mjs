/**
 * @author Selvakumar Suyambulingam
 */
import DBHelper from '../../lib/db_helper.mjs';

/**
 *
 */
async function insert ({ jobItemId, status, details }) {
  const params = DBHelper.queryParams(),
    sql = `INSERT INTO
  ggcore.job_item_status (job_item_id, status, details)
  VALUES (${params.add(jobItemId)}, ${params.add(status)}, ${params.add(details)})
  `;

  await DBHelper.query({
    sql, params: params.getParams()
  });
}

/**
 *
 */
export default {
  insert
};
