# Frostline AWS Integration Status

## Current account and region

- AWS CLI profile: `frostline-new`
- Region: `ap-south-1`
- AWS identity and active inference profile checks: passed
- No AWS resources have been created and no notifications have been sent

## Service verification

| Service | Configuration | Latest verification |
|---|---|---|
| Amazon Bedrock | `BEDROCK_MODEL_ID=apac.amazon.nova-lite-v1:0` | Profile is listed as active. A live `Converse` request returned `ValidationException: Operation not allowed`; the foundation-model availability check reports `NOT_AUTHORIZED`. Live inference remains blocked pending account/model authorization. |
| Amazon S3 | Local storage; S3 disabled and no bucket configured | Account returned `NotSignedUp`; no bucket or upload test. |
| EventBridge and SNS | Local providers; no AWS resources configured | Not deployed or tested. |
| Amplify / EC2 | Not deployed | No hosting or API endpoint exists. |

AWS Toolkit is installed, but its VS Code connection was not confirmed. Amazon Q sign-in is
separate and remains unconfirmed.

## Local verification

- Backend tests: 10 passed, 2 live-AWS tests skipped, 0 failed.
- Frontend production build: passed; Vite reports a 1.3 MB JavaScript chunk warning.
- Bedrock smoke test: failed as expected when AWS returned a fallback instead of a live result.
- Local API smoke test: passed health, demo login, request create/read, and cancellation cleanup.
- Local frontend: served successfully at `http://127.0.0.1:5173`; API at `http://127.0.0.1:5000`.
- The local API was run with Bedrock disabled and local storage/notifications/event adapters.

## Deployment blockers

1. Enable/authorize Bedrock inference for the target account and verify one real invocation.
2. S3 is not activated for the account; enable it only if live uploads are required.
3. Configure the production MongoDB connection, secrets, API hosting, HTTPS, and runtime role.
4. Fix repository scope before connecting Git: the current Git root is `C:/Users/HP`, which
   contains unrelated personal data. Do not publish or deploy from it.
5. Confirm the deployment architecture and approve any resource creation before provisioning.

The deployment scripts now require an explicit AWS profile and region. The resource-creating
script additionally requires `-ConfirmCreateResources`; it has not been run.
