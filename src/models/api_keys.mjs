/**
 * @author Selvakumar Suyambulingam
 */
import DBHelper from '../../lib/db_helper.mjs';

const DEFAULT_COLS = [
    'ak.id',
    'ak.key',
    'ak.secret',
    'ak.requests_per_second AS "requestsPerSecond"'
  ],

  TABLE_NAME = 'ggcore.api_keys ak';

/**
 *
 */
async function findByAccountId (accountId) {
  const params = DBHelper.queryParams(),

    sql = `
  SELECT
    ${DEFAULT_COLS.join(',')}
  FROM ${TABLE_NAME}
  WHERE
    account_id = ${params.add(accountId)}
    AND active = true
  `;

  return DBHelper.findOne({ sql, params: params.getParams() });
}

/**
 *
 */
async function findByAccountIdAndKey ({ accountId, key }) {
  const params = DBHelper.queryParams(),

    sql = `
  SELECT
    ${DEFAULT_COLS.join(',')}
  FROM ${TABLE_NAME}
  WHERE
    account_id = ${params.add(accountId)}
    AND key = ${params.add(key)}
    AND active = true
  `;

  return DBHelper.findOne({ sql, params: params.getParams() });
}

/**
 *
 */
export default {
  findByAccountId,
  findByAccountIdAndKey
};
