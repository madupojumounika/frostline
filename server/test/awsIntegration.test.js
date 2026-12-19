import test from 'node:test';
import assert from 'node:assert/strict';
import { BedrockRuntimeClient, ConverseCommand } from '@aws-sdk/client-bedrock-runtime';
import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { env } from '../src/config/env.js';

const realAwsEnabled = process.env.AWS_REAL_TEST_CONFIRM === '1';

test('real Bedrock Converse classification', { skip: !realAwsEnabled || !env.awsUseBedrock }, async () => {
  assert.ok(env.awsRegion);
  assert.ok(env.bedrockModelId);

  const client = new BedrockRuntimeClient({ region: env.awsRegion });
  const response = await client.send(new ConverseCommand({
    modelId: env.bedrockModelId,
    messages: [{
      role: 'user',
      content: [{ text: 'Fictional test: a person needs two blankets. Return a short JSON object.' }],
    }],
    inferenceConfig: { temperature: 0, maxTokens: 100 },
  }));

  const text = response.output?.message?.content?.map((part) => part.text || '').join('') || '';
  assert.ok(text.length > 0);
});

test('real S3 test object upload and delete', { skip: !realAwsEnabled || !env.awsUseS3 }, async () => {
  assert.ok(env.awsRegion);
  assert.ok(env.s3BucketName);

  const client = new S3Client({ region: env.awsRegion });
  const key = `aws-integration-test/${Date.now()}.txt`;

  await client.send(new PutObjectCommand({
    Bucket: env.s3BucketName,
    Key: key,
    Body: 'Frostline fictional AWS integration test',
    ContentType: 'text/plain',
  }));

  await assert.doesNotReject(() =>
    client.send(new DeleteObjectCommand({
      Bucket: env.s3BucketName,
      Key: key,
    }))
  );
});
