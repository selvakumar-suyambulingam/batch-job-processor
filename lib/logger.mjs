import axios from 'axios';
import Pino from 'pino';

import PackageInfo from './package_info.mjs';

const AWS_ECS_CONTAINER_METADATA_URI
  = process.env.ECS_CONTAINER_METADATA_URI_V4;

let logger,
  instanceId;

/**
 *
 */
async function init (jobId) {
  logger = Pino({
    name: PackageInfo.name,
    level: 'error',
    timestamp: () => {
      return `,"time":"${new Date().toISOString()}"`;
    },
    // keep performance in mind
    mixin: () => {
      return {
        instanceId,
        jobId
      };
    }
  })
  .child({
    appVersion: process.env.APP_VERSION || PackageInfo.version,
    appCommitHash: process.env.APP_COMMIT_HASH || 'Not Set',
    nodeVersion: process.version.slice(1)
  });

  if (AWS_ECS_CONTAINER_METADATA_URI) {
    addAWSECSMetadata();
  }
}

/**
 *
 */
export { init, logger as default };

/**
 *
 */
function addAWSECSMetadata () {
  const functionName = 'lib/Logger.addAWSECSMetadata';

  logger.info(
    { uri: AWS_ECS_CONTAINER_METADATA_URI, functionName },
    'AWS ECS metadata API detected. Upgrading logger.'
  );

  return axios({
    method: 'get',
    url: AWS_ECS_CONTAINER_METADATA_URI
  })
  .then((res) => {
    const { data } = res;
    logger.debug({ data, functionName }, 'AWS ECS metadata');

    instanceId = data.DockerId;
    return instanceId;
  })
  .catch((err) => {
    logger.error({ err, functionName }, 'Fetching AWS ECS metadata failed');
  });
}
