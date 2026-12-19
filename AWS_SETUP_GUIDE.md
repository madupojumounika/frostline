# Frostline AWS Setup Guide

This guide is for an administrator. It contains no credentials and creates nothing by itself.

## 1. Prerequisites

- AWS project with access to the approved Region
- AWS administrator or approved instance-role owner
- MongoDB Atlas or an existing protected MongoDB deployment
- Domain and DNS/TLS provider for HTTPS
- Budget alert configured before deployment

## 2. Region

Use the project-selected Region recorded in AWS Settings. Bedrock model availability must be checked in Amazon Bedrock **Model catalog** for that Region. The model ID is account/region dependent; do not guess it.

The configured profile or runtime role must target the same Region used for S3, EventBridge, SNS, and Bedrock.

## 3. Bedrock

In AWS Console:

1. Open Amazon Bedrock.
2. Open Model catalog.
3. Confirm the exact Nova-compatible or approved model and runtime API support.
4. Confirm model access/EULA requirements.
5. Record the exact model ID or inference profile ARN.

Server variable:

```dotenv
AWS_REGION=<selected-region>
BEDROCK_MODEL_ID=<exact-model-id-or-profile>
AWS_USE_BEDROCK=true
BEDROCK_TIMEOUT_MS=8000
```

AI classification is advisory only. Frostline still uses backend matching and capacity checks.

## 4. S3

Create a private bucket and:

- Block all public access.
- Enable encryption.
- Do not enable permanent public object URLs.
- Configure CORS only for the approved frontend origin if browser direct uploads are used.

Frostline currently uploads through the backend, so direct S3 CORS is not required for the baseline flow.

Server variables:

```dotenv
STORAGE_PROVIDER=s3
S3_BUCKET_NAME=<private-bucket-name>
AWS_USE_S3=true
AWS_REGION=<selected-region>
```

The application stores random object keys in MongoDB, not public URLs.

## 5. EventBridge

Create or obtain an existing event bus in the selected Region.

Server variable:

```dotenv
EVENT_BUS_PROVIDER=eventbridge
EVENT_BUS_NAME=<event-bus-name>
```

The service publishes:

- `EmergencyReported`
- `EmergencyClassified`
- `EmergencyAssigned`
- `EmergencyStatusUpdated`
- `EmergencyResolved`

Every event contains `eventId`, `timestamp`, `requestId`, and `status`.

## 6. SNS

Create a Standard topic and subscribe a confirmed demo email address if approved.

Server variables:

```dotenv
NOTIFICATION_PROVIDER=sns
SNS_TOPIC_ARN=<topic-arn>
SNS_TEST_MODE=true
SNS_ENABLE_SMS=false
```

Keep `SNS_TEST_MODE=true` until an administrator explicitly approves live delivery.
Do not enable SMS unless specifically approved.

## 7. EC2

Do not launch without approval.

When approved:

1. Create an EC2 instance role using the administrator-approved least-privilege policy.
2. Do not expose MongoDB or port 5000 publicly.
3. Open HTTPS 443 and restricted SSH/SSM access.
4. Install Node.js 20 LTS.
5. Install and start the systemd unit.
6. Configure Nginx/Caddy WebSocket upgrade forwarding.
7. Obtain DNS and TLS certificate.
8. Verify `/api/health`.

## 8. Amplify

Connect the repository through Amplify Hosting:

- App root: `frostline-main/client`
- Build command: `npm run build`
- Output directory: `dist`

Frontend variables:

```dotenv
VITE_API_URL=https://<api-host>/api
VITE_SOCKET_URL=https://<api-host>
```

Add an SPA rewrite to `/index.html` for client-side routes.

## 9. CloudWatch

Create a log group and install the approved log collector. Recommended retention: 30 days for demo.

Create basic alarms for:

- HTTP 5xx or application process failure
- EC2 status check failure
- Disk usage
- Bedrock/S3/EventBridge/SNS error log categories

## 10. Secrets and credentials

Never put AWS access keys or secrets in:

- Git
- `VITE_*` variables
- Chat
- Frontend source
- Deployment files

Use an approved EC2 instance role or another administrator-approved credential mechanism.

## 11. Cost and cleanup

Main costs:

- EC2 uptime
- public IPv4
- Bedrock tokens
- S3 storage and requests
- EventBridge deliveries
- SNS deliveries
- CloudWatch logs
- Amplify builds
- DNS and MongoDB

Create a low AWS budget and alert threshold before deployment.

Cleanup:

1. Amplify app
2. EC2 instance and Elastic IP
3. S3 objects and bucket
4. SNS topic/subscription
5. EventBridge bus/rules
6. CloudWatch log group
7. DNS/TLS resources
8. MongoDB demo database if no longer needed
