import dbManager from 'db-manager';

let pg,
  QueryParams = dbManager.PGQueryParams;

function init (config, logger) {
  pg = dbManager.PGManager(logger);

  if (process.env.NODE_ENV !== 'auto_test') {
    return pg.init({ config });
  }
}

function shutdown () {
  return pg.shutdown();
}

export {
  init,
  shutdown,
  QueryParams,
  pg as default
};
