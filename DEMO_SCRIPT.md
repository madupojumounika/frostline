# Frostline AWS Hackathon Demo

Use fictional information only. No real emergency claims.

## Actual AWS demo

This script describes the AWS-enabled path only after Bedrock and S3 are configured and live testing succeeds.

1. Open the citizen form and submit a fictional request.
2. Point out that the backend calls Bedrock through the AWS SDK.
3. Show the classification source, severity, explanation, recommended action, required resources, and priority.
4. Select a JPEG/PNG/WebP evidence image and show upload progress and preview.
5. Submit the request and show it saved in MongoDB.
6. Open the request detail and retrieve the image through the authorized backend endpoint.
7. Show the matching centre selected by deterministic capacity/distance logic.
8. Assign an authorized volunteer.
9. Accept the assignment and demonstrate Socket.IO updates in the dashboard.
10. Resolve the request and show the status timeline and inventory update.

## If AWS is unavailable

Clearly label the fallback:

- Bedrock: classification source `fallback` and human review required
- S3: local development upload with no AWS claim
- Matching and coordination remain local and deterministic

Never say AWS worked until a real Bedrock response and private S3 upload have both succeeded.
