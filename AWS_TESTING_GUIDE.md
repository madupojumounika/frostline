# Frostline AWS Testing Guide

## Safe local tests

Run:

```bash
cd server
npm test
npm run build
```

Run:

```bash
cd client
npm run build
```

These commands do not create AWS resources or send real notifications.

## Mocked tests

The server unit suite covers:

- Valid Bedrock schema
- Invalid Bedrock schema
- Bedrock fallback
- Timeout helper
- Valid/mismatched image signatures
- Stable EventBridge event IDs
- SNS test mode and missing topic

Mocked tests do not prove a live AWS service is configured.

## Real AWS smoke test

The existing `server/scripts/awsSmokeTest.js` is opt-in and must not run automatically.

It requires explicit approval and environment configuration:

```bash
AWS_SMOKE_TEST=CONFIRM AWS_SMOKE_BEDROCK=CONFIRM npm run aws:smoke
```

The separate Node AWS integration suite is skipped unless explicitly enabled:

```bash
AWS_REAL_TEST_CONFIRM=1 \
AWS_USE_BEDROCK=true \
AWS_REGION=<selected-region> \
BEDROCK_MODEL_ID=<exact-model-id> \
AWS_USE_S3=true \
S3_BUCKET_NAME=<bucket-name> \
npm test
```

The S3 test creates and deletes one fictional test object. It must only run after
the private bucket and approved runtime credentials exist.

The test must be reviewed before adding S3, EventBridge, or SNS live calls.

## S3 verification

With an authorized role and private bucket:

1. Upload a fictional image through the citizen form.
2. Verify an object key is stored in MongoDB.
3. Verify the object is not publicly readable.
4. Verify an authorized request returns a short-lived presigned URL.
5. Verify unauthorized users receive 403/404.
6. Verify delete behavior against a test object.

## Bedrock verification

Use fictional text only:

1. Confirm the exact model ID exists in the selected Region.
2. Submit a fictional emergency request.
3. Verify the UI shows `bedrock` or `fallback`.
4. Confirm malformed or unavailable model output produces `needsHumanReview`.
5. Confirm no shelter location or stock is invented.

## EventBridge verification

Use a CloudWatch Logs destination or a disposable test rule:

1. Submit a fictional request.
2. Verify `EmergencyReported` and `EmergencyClassified`.
3. Verify assignment, status update, and resolution events.
4. Verify duplicate delivery uses the same `eventId`.
5. Verify payload contains no private description or exact location.

## SNS verification

Keep `SNS_TEST_MODE=true` first.

Only after explicit approval:

1. Confirm the demo email subscription.
2. Set `SNS_TEST_MODE=false`.
3. Resolve or update a fictional request.
4. Verify one notification is delivered.
5. Verify in-app notifications still work if SNS fails.
6. Restore test mode and revert demo topic configuration after testing.
