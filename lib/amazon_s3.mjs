import Config from './config.mjs';
import { S3Client, DeleteObjectCommand, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import Logger from './logger.mjs';

let s3Client;

function initS3Client () {
  if (s3Client) {
    return;
  }

  s3Client = new S3Client({ region: Config.amazon.region });
}

/**
 * Delete an object from S3
 */
async function remove ({ key, s3BucketName }) {
  const functionName = 'lib/AmazonS3.remove',
    params = {
      Bucket: s3BucketName,
      Key: key
    };

  Logger.debug({ params }, functionName);

  initS3Client();

  try {
    await s3Client.send(new DeleteObjectCommand(params));
  } catch (err) {
    Logger.warn({ err }, functionName);
    throw new Error('S3 Remove failed');
  }
}

/**
 * Upload an object payload to S3
 */
async function put ({ key, payload, s3BucketName, contentType }) {
  const functionName = 'lib/AmazonS3.put',
    params = {
      Bucket: s3BucketName,
      Key: key,
      Body: payload,
      ContentType: contentType
    };

  Logger.debug({ params: { ...params, Body: '[IGNORED]' } }, functionName);

  initS3Client();

  try {
    await s3Client.send(new PutObjectCommand(params));
  } catch (err) {
    Logger.warn({ err }, functionName);
    throw new Error('S3 Put failed');
  }
}

/**
 * Get an object payload from S3
 */
async function get ({ key, s3BucketName }) {
  const functionName = 'lib/AmazonS3.get',
    params = {
      Bucket: s3BucketName,
      Key: key
    };

  Logger.debug({ params }, functionName);

  initS3Client();

  try {
    const result = await s3Client.send(new GetObjectCommand(params));
    return await result.Body.transformToString();
  } catch (err) {
    Logger.warn({ err }, functionName);
    throw new Error('S3 Get failed');
  }
}

export default {
  get,
  put,
  remove
};
