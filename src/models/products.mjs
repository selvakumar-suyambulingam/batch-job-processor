/**
 * @author Selvakumar Suyambulingam
 */
import DBHelper from '../../lib/db_helper.mjs';

const DEFAULT_COLS = [
    'p.name'
  ],

  TABLE_NAME = 'ggcore.products p';

/**
 *
 */
async function findNameById (id) {
  const params = DBHelper.queryParams(),

    sql = `
  SELECT
    ${DEFAULT_COLS.join(',')}
  FROM ${TABLE_NAME}
  WHERE
    id = ${params.add(id)}
  `,

    result = await DBHelper.findOne({ sql, params: params.getParams() });

  return result?.name;
}

/**
 *
 */
export default {
  findNameById
};
