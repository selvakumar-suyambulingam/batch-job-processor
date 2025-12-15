import path from 'path';
import Config, { init as configInit } from '../lib/config.mjs';
import Logger, { init as loggerInit } from '../lib/logger.mjs';
import { init as dbInit, shutdown as dbShutdown } from '../lib/db.mjs';
import { init as packageInfoInit } from '../lib/package_info.mjs';
import { init as statsDInit, shutdown as statsDShutdown } from '../lib/statsd.mjs';

/**
 * The name of the S3 file to be processed.
 *
 * The addition of a new file in S3 triggers an AWS ECS task,
 * and the file name is passed to this task
 * as an environment variable.
 *
 * Example value: 'transaction-processor/12345.json'
 */
const S3_FILE_NAME = process.env.S3_FILE_NAME;

let Processor;

/**
 *
 */
async function init () {
  const functionName = 'app.init',
    jobId = path.parse(S3_FILE_NAME).name;

  await packageInfoInit();
  await loggerInit(jobId);
  await configInit();

  if (Config.logLevel) {
    Logger.level = Config.logLevel;
  }

  try {
    await dbInit(Config.database, Logger.child({ module: 'db' }));

    statsDInit();

    Processor = await import('./processor/index.mjs');
  } catch (err) {
    Logger.fatal({ err, functionName }, 'Abort Startup - Initializtion failed');
    await shutdown();
  }

  await run();
}

/**
 *
 */
async function run () {
  const functionName = 'index.run';

  try {
    await Processor.run();
  } catch (err) {
    Logger.error({ err, functionName }, 'Error running Processor');
  }

  await shutdown();
}

/**
 *
 */
async function shutdown () {
  await dbShutdown();
  await statsDShutdown();
}

// Start app
export { init };
