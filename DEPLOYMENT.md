# Frostline AWS Deployment Guide

This guide describes a future deployment. It does not create resources or send notifications.

## Prerequisites

- Node.js 20 LTS on EC2
- MongoDB connection with restricted network access
- AWS account with Bedrock model access enabled for the target region
- A domain, DNS provider, HTTPS certificate, and reverse proxy
- Explicit approval before any billable AWS action

## Region check

Confirm Bedrock support and model availability in the selected region before choosing `BEDROCK_MODEL_ID`.
Use the AWS Console or CLI outside this repository. Use an inference profile ID or ARN if required.
For the currently selected `ap-south-1` region, the active profile listed by AWS is
`apac.amazon.nova-lite-v1:0`. The live invocation is still blocked by account authorization;
an active catalog entry alone does not prove that inference is enabled. Recheck using:

```powershell
.\deployment\aws-preflight.ps1 -Profile frostline-new -Region ap-south-1
```

This preflight only reads AWS identity and inference-profile availability; it creates no resources.

## EC2

1. Start from a private-subnet EC2 instance or a public-subnet instance protected by a security group.
2. Attach an instance role containing only `deployment/iam-runtime-policy.json`.
3. Allow inbound HTTPS 443 and SSH only from approved networks. Do not expose MongoDB or Node.js port 5000 publicly.
4. Install Node.js 20 LTS, then:

```bash
cd /opt
git clone <repository-url> frostline
cd frostline/frostline-main/server
npm ci
npm test
npm start
```

Use a systemd unit to keep Express and Socket.IO running. Terminate port 5000 behind Nginx/Caddy and forward:

- `/` to `http://127.0.0.1:5000`
- `Upgrade` and `Connection` headers for Socket.IO

Configure `CLIENT_URL` to the exact Amplify HTTPS origin.

## Nginx WebSocket example

```nginx
location /socket.io/ {
    proxy_pass http://127.0.0.1:5000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
}
```

The API may be served from the same domain or a separate HTTPS origin. Use `HTTPS` URLs for both.

## Amplify

In Amplify Hosting, connect the repository and set:

- App root: `frostline-main/client`
- Build command: `npm run build`
- Output directory: `dist`
- `VITE_API_URL`: `https://api.example.com/api`
- `VITE_SOCKET_URL`: `https://api.example.com`

Add an SPA rewrite rule that rewrites `</^[^.]+$/>` to `/index.html` with a 200 status.
Before connecting Git, verify the repository root is the Frostline repository, not a parent
directory that contains unrelated personal files. The app root above assumes the repository
contains the `frostline-main` directory.

The current local Git root resolves to the user's home directory, not this repository. Do not
connect or publish from that root; first open or initialize a repository scoped to Frostline.

## Storage

Create or bind a private S3 bucket with Block Public Access enabled. Configure `S3_BUCKET_NAME`,
`STORAGE_PROVIDER=s3`, and grant only the runtime role access to `requests/*`.

## EventBridge

Create or configure the EventBridge bus named by `EVENT_BUS_NAME`. Configure downstream consumers
using `request.created`, `request.matched`, `request.accepted`, and `request.resolved` DetailTypes.
Consumers must deduplicate by `eventId`.

## SNS

Create the topic named by `SNS_TOPIC_ARN` and subscribe a confirmed demo email. In-app notifications
remain available even if SNS fails. Do not enable SMS.

## CloudWatch

Send application stdout/stderr to CloudWatch using the CloudWatch Agent or a systemd journal collector.
Use a 30-day retention period initially. Add error-rate alarms for HTTP 5xx and application log categories
for `Bedrock`, `S3`, `EventBridge`, and `SNS`. Never place descriptions or precise locations in log fields.

## Secrets

Store `MONGODB_URI`, `JWT_SECRET`, and AWS configuration on the server. Do not commit `.env` files.
Use EC2 instance roles for AWS access. Rotate MongoDB and JWT secrets independently.

## Rollback

Stop the service, restore the previous Git revision, run `npm ci`, restart systemd, and verify
`/api/health`. Database migrations should be backward-compatible before deployment.

## Cost drivers

- EC2 instance uptime
- NAT/egress and data transfer
- Bedrock tokens/inference profile
- S3 storage and requests
- EventBridge/SNS event volume
- CloudWatch ingestion and retention
- MongoDB hosting

Set AWS billing/budget alerts before deployment.
