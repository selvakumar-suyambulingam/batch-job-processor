import StatsD from 'hot-shots';
import Util from 'util';
import Config from './config.mjs';
import Logger from './logger.mjs';
import PackageInfo from './package_info.mjs';

let Client;

function init () {
  const safeAppName = PackageInfo.name.replace(/-/g, '_');

  if (Config.statsD) {
    const statsDConfig = Object.assign(
      Config.statsD,
      {
        prefix: `${safeAppName}_`,
        errorHandler: (err) => {
          Logger.warn({ err }, 'StatsD error');
        }
      }
    );

    Client = new StatsD(statsDConfig);
  } else {
    Client = new Proxy({}, {
      get (obj, prop) {
        Logger.warn(`StatsD disabled. Trying to access ${prop}`);
        return () => {};
      }
    });
  }
};

/**
 *
 */
async function shutdown () {
  let close;

  if (Config.statsd) {
    close = Util.promisify(Client.close.bind(Client));
    return close();
  }
};

export {
  init,
  shutdown,
  Client as default
};
