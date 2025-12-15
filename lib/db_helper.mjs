import db, { QueryParams } from './db.mjs';

/**
 *
 */
async function query ({ sql, params, connection }) {
  const dbInstance = connection || db;

  return dbInstance.query({ sql, params, connection });
}

/**
 *
 */
async function findRows ({ sql, params, connection }) {
  const result = await query({ sql, params, connection });
  return result.rows;
}

/**
 *
 */
async function findOne ({ sql, params, connection }) {
  const result = await findRows({ sql, params, connection });
  return result[0] || null;
}

/**
 *
 */
async function withTransaction ({ trxFn }) {
  await db.withTransaction({ trxFn });
};

/**
 *
 */
function queryParams () {
  return new QueryParams();
}

export default {
  findOne,
  findRows,
  withTransaction,
  query,
  queryParams
};
