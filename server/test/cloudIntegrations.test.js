import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateBedrockClassification,
  classifyCitizenRequest,
  withTimeout,
} from '../src/services/cloud/bedrockService.js';
import { env } from '../src/config/env.js';
import { validateImageSignature } from '../src/services/cloud/storageService.js';
import { createStableEventId } from '../src/services/cloud/eventBusService.js';
import { resolveSnsDeliveryMode } from '../src/services/cloud/notificationService.js';

test('valid Bedrock classification passes strict validation', () => {
  const result = validateBedrockClassification({
    resourceTypes: ['blankets', 'food_water'],
    category: 'blankets',
    quantities: { people: 3, blankets: 3, foodPacks: 3, waterUnits: 3 },
    summary: 'Three people need blankets and food.',
    advisoryUrgency: 'high',
    severity: 'High',
    explanation: 'Cold exposure with a need for supplies.',
    requiredResources: ['blankets', 'food packs'],
    responsePriority: 'high',
    priority: 'High',
    recommendedAction: 'Coordinate blankets and a warming-centre response.',
    suggestedDepartment: 'Winter Support',
    confidence: 0.92,
  });
  assert.deepEqual(result.resourceTypes, ['blankets', 'food_water']);
});

test('invalid Bedrock classification is rejected', () => {
  assert.throws(() =>
    validateBedrockClassification({
      resourceTypes: ['invented_resource'],
      quantities: {},
      summary: '',
      advisoryUrgency: 'high',
    })
  );
});

test('disabled Bedrock configuration creates a review fallback without calling AWS', async () => {
  const previousAwsUseBedrock = env.awsUseBedrock;
  env.awsUseBedrock = false;
  try {
    const result = await classifyCitizenRequest({
      description: 'I need help',
      peopleCount: 2,
      category: 'blankets',
      requiredSupplies: {},
    });
    assert.equal(result.source, 'fallback');
    assert.equal(result.needsHumanReview, true);
  } finally {
    env.awsUseBedrock = previousAwsUseBedrock;
  }
});

test('explicit Bedrock disable overrides a configured model ID', async () => {
  const previousAwsUseBedrock = process.env.AWS_USE_BEDROCK;
  process.env.AWS_USE_BEDROCK = 'false';
  try {
    const { env: disabledEnv } = await import('../src/config/env.js?bedrock-disabled-test');
    assert.equal(disabledEnv.bedrockModelId, env.bedrockModelId);
    assert.equal(disabledEnv.awsUseBedrock, false);
  } finally {
    if (previousAwsUseBedrock === undefined) {
      delete process.env.AWS_USE_BEDROCK;
    } else {
      process.env.AWS_USE_BEDROCK = previousAwsUseBedrock;
    }
  }
});

test('operation timeout is bounded', async () => {
  await assert.rejects(
    withTimeout(new Promise(() => {}), 10),
    (error) => error.name === 'AbortError'
  );
});

test('JPEG signature validation rejects mismatched content', () => {
  assert.throws(
    () => validateImageSignature(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]), 'image/jpeg'),
    /does not match/
  );
});

test('valid PNG signature is accepted', () => {
  assert.doesNotThrow(() =>
    validateImageSignature(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]),
      'image/png'
    )
  );
});

test('event IDs are stable for duplicate delivery', () => {
  const first = createStableEventId('request.accepted', { requestId: 'abc', status: 'accepted' });
  const second = createStableEventId('request.accepted', { requestId: 'abc', status: 'accepted' });
  assert.equal(first, second);
});

test('SNS test mode prevents real delivery configuration', () => {
  assert.equal(
    resolveSnsDeliveryMode({ testMode: true, topicArn: 'arn:aws:sns:us-east-1:123456789012:test' }),
    'test_mode'
  );
});

test('SNS delivery reports missing topic safely', () => {
  assert.equal(resolveSnsDeliveryMode({ testMode: false, topicArn: '' }), 'missing_topic');
});
