# Frostline AWS Architecture

## Application flow

```text
Citizen/Vite UI
  -> Express request API
  -> Bedrock classification (advisory)
  -> MongoDB emergency record
  -> Deterministic matching and capacity reservation
  -> Volunteer/centre coordination
  -> Socket.IO dashboard updates

Citizen photo
  -> Express Multer validation
  -> Local development storage or private S3 bucket
  -> MongoDB object key and metadata
  -> Authorized backend-presigned URL retrieval
```

## Bedrock

- AWS SDK for JavaScript v3 `BedrockRuntimeClient`
- Converse API
- Strict Zod validation
- Timeout and fallback behavior
- Citizen text is isolated from instructions
- AI never performs matching or allocation

## S3

- Backend-only AWS SDK uploads
- Private bucket and random object keys
- Actual image-signature validation
- MongoDB stores provider, key, MIME type, size, and original filename
- Presigned retrieval URLs are short-lived
- Local storage remains the development fallback

## Amplify

- Amplify hosts `client/`
- Vite builds to `dist/`
- Only `VITE_API_URL` and `VITE_SOCKET_URL` reach the frontend
- AWS credentials remain server-side

## AWS status

No AWS resource is provisioned by the repository. AWS integrations remain disabled until their environment variables and approved runtime credentials are available.
