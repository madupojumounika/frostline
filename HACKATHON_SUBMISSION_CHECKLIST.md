# Frostline Hackathon Submission Checklist

## Submission-ready local demo

- [x] Existing React/Vite UI preserved
- [x] Express, MongoDB, Mongoose, and Socket.IO architecture preserved
- [x] Demo accounts seeded
- [x] Citizen login and dashboard working
- [x] Fictional emergency submission working
- [x] Deterministic matching and capacity checks working
- [x] Authorized request attachment endpoint prepared
- [x] AI fallback and human-review state working
- [x] Local API smoke test passing
- [x] Server unit tests passing
- [x] Frontend production build passing
- [x] Deployment configuration and AWS setup guide prepared
- [x] AWS credentials remain server-side
- [x] No real AWS resources or notifications created

## AWS live verification

- [ ] Bedrock model availability and access confirmed
- [ ] Bedrock live classification tested with fictional text
- [ ] Private S3 bucket created
- [ ] S3 image upload tested
- [ ] Authorized presigned URL tested
- [ ] Public bucket access remains blocked
- [ ] Amplify hosting deployed
- [ ] EC2 and HTTPS deployment completed
- [ ] CloudWatch logging verified

## Demo account

- Citizen: `citizen@frostline.demo`
- Password: `FrostlineDemo!2026`

## Local start

```bash
cd server
npm run start

cd ../client
npm run dev -- --host 127.0.0.1
```

Open `http://127.0.0.1:5173/`.

## Validation commands

```bash
cd server
npm test
npm run smoke:local

cd ../client
npm run build
```
