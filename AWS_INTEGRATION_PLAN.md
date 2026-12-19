# Frostline AWS Integration Plan

## Existing architecture

- React/Vite frontend in `client/`
- Express, Mongoose, and Socket.IO backend in `server/`
- Existing MongoDB models for requests, centres, inventory, assignments, users, notifications, and event outbox
- Existing weighted matching and atomic inventory reservation services
- Existing local/S3 storage, local/EventBridge, and local/SNS adapter seams
- Existing AWS SDK v3 dependencies for Bedrock, S3, EventBridge, and SNS

## Remaining implementation work

1. Bedrock:
   - Preserve strict schema validation and human-review fallback.
   - Extend classification fields for severity, explanation, required resources, priority, department, and confidence.
   - Keep matching deterministic and never use AI to allocate stock or locations.
2. S3:
   - Keep local fallback.
   - Preserve private bucket behavior, random keys, image signatures, MongoDB object references, and presigned reads.
   - Add frontend upload progress.
3. EventBridge:
   - Publish canonical application event names.
   - Preserve MongoDB outbox retries and stable event IDs.
4. SNS:
   - Default to test mode.
   - Keep in-app notifications.
   - Persist SNS delivery status and errors.
5. EC2/Amplify/CloudWatch:
   - Keep application-side deployment files and guides.
   - Require explicit approval before provisioning or deploying.
6. Verification:
   - Run local unit/build tests.
   - Separate mocked tests from real AWS smoke tests.

## Execution boundary

No AWS resource, IAM change, EC2 deployment, Amplify deployment, email/SMS, or SNS test is performed unless an approved administrator explicitly confirms it.
