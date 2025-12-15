import SnakeCaseKeys from 'snakecase-keys';
import Querystring from 'querystring';

import Config from './config.mjs';

/**
 *
 */
function getCallbackServerBaseUrl () {
  return Config.callbackServer.baseUrl.default
}

/**
 *
 */
function objectToQueryString (object) {
  if (Object.keys(object).length === 0) {
    return '';
  }

  object = SnakeCaseKeys(object);

  return `?${Querystring.encode(object)}`;
}

export { getCallbackServerBaseUrl, objectToQueryString };
