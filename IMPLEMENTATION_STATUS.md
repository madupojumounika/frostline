# Implementation Status

## Baseline

- Frontend production build initially failed because dependencies were not installed.
- Server had no `test` or `build` script.
- AWS adapters were placeholders.
- Repository had no test contract script or implementation plan/spec artifacts.

## Verified locally

- Client dependencies restored.
- Client production build passed on 2026-12-18.
- Server dependencies and AWS SDK v3 dependencies installed.
- Server syntax checks passed.
- Server unit tests passed: 7 tests.
- Bedrock strict-schema validation, fallback, timeout, image signatures, and stable event IDs are covered.
- Expanded server suite passed: 9 tests; 2 live-AWS tests skipped by default.
- Frontend production build passed after AWS classification and upload-progress UI updates.
- AWS CLI profile `frostline` was authenticated, but no real AWS resources or notifications were created.

## Implemented

- Bedrock Runtime `Converse` classification with fallback and human-review fields.
- Local and S3 storage adapters; S3 keys stored in MongoDB; presigned read URLs.
- EventBridge adapter with outbox persistence and failed-entry checking.
- SNS adapter that preserves in-app notifications on publish failure.
- Request attachment authorization endpoint.
- AI classification display in request details.
- Matching only recommends a centre with sufficient capacity.
- Health endpoint and request-ID structured error logging.
- Expanded Bedrock classification fields and UI display.
- Canonical application EventBridge event names and SNS test-mode delivery status.
- Frontend upload progress.
- EC2 graceful shutdown and process signal handling.

## Not verified
- AWS CLI profile `frostline` is authenticated locally, but live resource configuration was not provided.
- Bedrock, S3, EventBridge, SNS, EC2, Amplify, and CloudWatch were not exercised against live resources.
- MongoDB-backed end-to-end and concurrent-allocation tests were not run locally.
- No billable AWS resources were created.
