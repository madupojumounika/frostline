# Frostline Architecture & AWS Integration Guide

## 1. Core Operational Pipeline
Frostline is structured around the five-stage winter response lifecycle:

`REQUEST → MATCH → ASSIGN → ASSIST → RESOLVE`

1. **REQUEST**: Citizens submit location-pinned winter assistance requests (shelter, blankets, warm clothing, food/water, heating, medical) with optional JPEG/PNG/WebP photo evidence (`POST /api/requests`), MIME-type and magic-byte validated (`validateImageSignature`).
2. **MATCH**: `matchingService.js` scores approved, non-closed centres across 6 weighted dimensions (100 points total):
   - Capacity & supply sufficiency (`32 pts`): Disqualifies full or insufficient-capacity centres from primary recommendation regardless of proximity.
   - Haversine distance proximity (`24 pts`): Urgency-weighted travel distance.
   - Verification & trust status (`16 pts`): `verified` > `outdated` (>12h) > `unverified`.
   - Category & facility suitability (`14 pts`): Matches facility type (`overnight_shelter`, `supply_hub`, `medical_post`) to request category.
   - Freshness of inventory update (`8 pts`): Penalizes stale updates (>12h) via `centerFreshness.js`.
   - Nearby available volunteer coverage (`6 pts`): Checks available volunteers within dispatch range.
3. **ASSIGN**: `coordinationService.js` atomically reserves inventory via conditional MongoDB `$gte` filters (`reserveCenterCapacity`) and atomically claims a volunteer (`availabilityStatus: 'available'`, `activeAssignmentId: null`) to prevent double allocation.
4. **ASSIST**: Volunteers accept, navigate via OpenStreetMap directions, update status to `in_progress`, or decline (which triggers automatic next-nearest volunteer reassignment). Providers can accept or reject allocations (triggering alternative centre matching). Every state transition appends to `request.statusTimeline` and publishes an outbox event with `transitionSeq`.
5. **RESOLVE**: Confirmed completion releases the volunteer back to `available`, marks the request `resolved` with timestamp & notes, updates analytics, and writes an `ActivityLog` entry.

---

## 2. AWS-Ready Modular Service Interfaces

All cloud-extensible concerns sit behind provider factories in `server/src/services/cloud/`:

| Service | File | Local Default | Implemented AWS Adapter |
| :--- | :--- | :--- | :--- |
| **Object Storage** | `storageService.js` | `LocalStorageProvider` (`uploads/`) | `AwsS3StorageProvider` (`STORAGE_PROVIDER=s3` / `AWS_USE_S3=true`) using `@aws-sdk/client-s3` + presigned URLs |
| **Request Triage AI** | `bedrockService.js` | Deterministic fallback (`needsHumanReview: true`) | `classifyCitizenRequest` via `@aws-sdk/client-bedrock-runtime` (`ConverseCommand`) + strict Zod validation |
| **Notifications** | `notificationService.js` | `LocalNotificationProvider` (MongoDB + Socket.IO) | `AwsSnsNotificationProvider` (`NOTIFICATION_PROVIDER=sns`) with `SNS_TEST_MODE` safeguard |
| **Event Bus** | `eventBusService.js` | `LocalEventBusProvider` | `AwsEventBridgeProvider` (`EVENT_BUS_PROVIDER=eventbridge`) backed by `OutboxEvent` persistence & retry loop |

No AWS credentials are hardcoded or simulated in the repository; servers use the standard AWS SDK default credential provider chain when enabled.

---

## 3. Security & Privacy Controls
- Passwords hashed with `bcryptjs` (salt rounds: 12).
- JWT bearer auth (`authenticate`) + role guards (`authorize('admin')`, etc.).
- Public endpoints (`/api/public/overview`) strip citizen contact details, compute `effectiveVerification`/`isOutdated`, and fuzz demand coordinates so private home locations are never exposed.
- Socket.IO handshake validates JWT and restricts room subscriptions (`user:<id>`, `role:<role>`, `center:<id>` verified against centre ownership).
