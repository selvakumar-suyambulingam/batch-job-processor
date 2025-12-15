import ConfigLoader from 'config-loader';
import Logger from './logger.mjs';
import PackageInfo from './package_info.mjs';
import { readFile } from 'fs/promises';

let config;

async function init () {
  ConfigLoader.Config.appName = PackageInfo.name;
  ConfigLoader.Config.envName = process.env.NODE_ENV || 'dev';
  ConfigLoader.Config.region = process.env.AWS_REGION || 'ap-southeast-1';
  ConfigLoader.Config.newScheme = true;
  ConfigLoader.Config.logger = Logger.child({
    moduleName: 'config-loader'
  });

  if (process.env.NODE_ENV === 'auto_test') {
    const file = await readFile('./config/auto_test.json');
    config = JSON.parse(file.toString());

    return;
  }

  config = await ConfigLoader.load();
}

export { init, config as default };
