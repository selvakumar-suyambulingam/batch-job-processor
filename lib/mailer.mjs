import AWS from 'aws-sdk';
import EmailTemplates from 'email-templates';
import NodeMailer from 'nodemailer';
import Path from 'path';

import Config from './config.mjs';
import Logger from './logger.mjs';

const TRANSPORT_TYPE = {
    SES: 'ses',
    SMTP: 'smtp'
  },

  DEFAULT_TRANSPORT_TYPE = TRANSPORT_TYPE.SMTP,
  FROM_EMAIL = 'noreply@abc.com'

let email;

function initEmailTemplates () {
  if (email) {
    return;
  }

  email = new EmailTemplates({
    preview: false,
    send: true,
    transport: getTransport(),
    views: {
      root: 'emails/default'
    },
    juice: true,
    juiceResources: {
      preserveImportant: true,
      webResources: {
        relativeTo: Path.resolve(getRootView(Config.deployment))
      }
    }
  });
}

/**
 *
 */
async function sendTrxBatchXLSubmittedEmail ({
  jobId,
  jobItemCount,
  userEmail,
  userFullName
}) {
  const template = 'transaction_batch_xl_submitted';
  await sendTrxBatchXLEmail({
    jobId,
    jobItemCount,
    template,
    userEmail,
    userFullName
  });
}

/**
 *
 */
async function sendTrxBatchXLEmail ({
  jobId,
  jobItemCount,
  template,
  userEmail,
  userFullName
}) {
  const functionName = 'lib/mailer.sendTrxBatchXLEmail';

  Logger.debug({
    userEmail, userFullName, template
  }, functionName);

  initEmailTemplates();

  try {
    email.send({
      template,
      message: {
        from: FROM_EMAIL,
        to: userEmail
      },
      locals: {
        jobId,
        jobItemCount,
        name: userFullName,
        ...customLocals
      }
    });
  } catch (err) {
    Logger.error({ err }, functionName);
  }
}

/**
 *
 */
function getTransport () {
  let transportType = getTransportType();

  switch (transportType) {
  case TRANSPORT_TYPE.SES:
    return createSESTransport();

  case TRANSPORT_TYPE.SMTP:
  default:
    return createSMTPTransport();
  }
}

/**
 *
 */
function getTransportType () {
  let transportType = Config.email.transportType || DEFAULT_TRANSPORT_TYPE;

  transportType = transportType.toLowerCase();

  if (!Object.values(TRANSPORT_TYPE).includes(transportType)) {
    transportType = DEFAULT_TRANSPORT_TYPE;
  }

  return transportType;
}

/**
 *
 */
function createSESTransport () {
  let opts = {
    SES: new AWS.SES({
      apiVersion: '2010-12-01',
      region: Config.email.sesRegion
    })
  };
  const transportOpts = Config.email.transportOpts;

  if (transportOpts) {
    Object.assign(opts, transportOpts);
  }

  return NodeMailer.createTransport(opts);
}

/**
 *
 */
function createSMTPTransport () {
  return NodeMailer.createTransport(Config.email.transportOpts);
}

export default {
  sendTrxBatchXLSubmittedEmail
};
