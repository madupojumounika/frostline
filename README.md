# ❄️ Frostline

**Every Request. Every Resource. Every Life Matters.**

An intelligent winter emergency coordination platform connecting people in severe cold with verified warming centres, relief supplies, community volunteers, and Emergency Operations Centre (EOC) coordinators.

![Winter Hacks 2026](https://img.shields.io/badge/Winter_Hacks_2026-WeMakeDevs_%C3%97_AWS-0284c7?style=flat-square)
![Status](https://img.shields.io/badge/Status-Hackathon_MVP-10b981?style=flat-square)
![Client](https://img.shields.io/badge/React_18-Vite_7-61DAFB?style=flat-square&logo=react&logoColor=000)
![Server](https://img.shields.io/badge/Node.js-Express_4-339933?style=flat-square&logo=nodedotjs&logoColor=fff)
![Database](https://img.shields.io/badge/MongoDB-Mongoose_8-47A248?style=flat-square&logo=mongodb&logoColor=fff)
![Realtime](https://img.shields.io/badge/Socket.IO-4.7-010101?style=flat-square&logo=socketdotio&logoColor=fff)
![AWS](https://img.shields.io/badge/AWS_SDK_v3-Adapter_Ready-FF9900?style=flat-square&logo=amazonaws&logoColor=fff)

> **Core Workflow:** `REQUEST → MATCH → ASSIGN → ASSIST → RESOLVE`

---

## 🚨 Problem

During severe winter storms and extreme cold snaps, shelter capacity and supply stocks change rapidly. Citizens struggle to locate open warming centres with verified stock, while volunteers and coordinators lack a unified real-time system—leading to wasted trips to full centres and uncoordinated dispatches.

---

## 💡 Solution

Frostline coordinates every stage of winter relief in one role-scoped platform:

- **Weighted Resource Matching:** Scores open, approved centres across 6 criteria (capacity fit, proximity, verification status, category suitability, update freshness, and volunteer coverage) rather than blindly picking the closest facility.
- **Atomic Reservations & Failover:** Locks shelter beds, winter supplies, and volunteer responders atomically in MongoDB to prevent double-booking, with automatic volunteer reassignment on decline and alternative centre routing on rejection.
- **Live Telemetry & Freshness Guardrails:** Streams Socket.IO updates, flags stale (`> 12h`) or unverified inventory across maps and match cards, and anonymizes public demand clusters.

---

## ✨ Key Features

- **Citizen Emergency Intake:** Location pin/GPS intake with optional image attachments (MIME + magic-byte validated).
- **Transparent Match Breakdown:** Displays score rationale, distance, verified stock, and freshness warnings.
- **Interactive Leaflet Maps:** Role-aware live map markers, cluster views, and OpenStreetMap navigation links.
- **Real-Time Socket.IO Coordination:** Instant dashboard updates across citizen, volunteer, provider, and EOC rooms.
- **Outbox & Audit Trail:** Full `statusTimeline`, `ActivityLog`, and `OutboxEvent` sequence tracking per request transition.
- **Operational Analytics:** Recharts reporting across resolution rates, categories, and simulated vs. live metrics.

---

## 👥 Four User Roles

Demo dataset password for all accounts: `FrostlineDemo!2026` *(all demo locations and centres are marked simulated)*.

| Role | Demo Account | Core Capabilities |
| :--- | :--- | :--- |
| **Citizen** | `citizen@frostline.demo` | Submit requests, view match rationale & freshness, cancel open requests, confirm completion |
| **Volunteer** | `volunteer@frostline.demo` | Toggle availability, claim nearby requests, accept/decline (auto-reassignment), update & complete assist |
| **Resource Provider** | `provider@frostline.demo` | Register centres, update beds/supplies & verification freshness, accept/reject incoming allocations |
| **EOC Admin** | `admin@frostline.demo` | Monitor KPIs & live map, assign/reassign centres & volunteers, verify centres, trigger SLA escalations |

---

## 🏗️ Architecture

```mermaid
flowchart LR
  UI["React 18 + Vite Frontend\nLeaflet • Recharts • Tailwind"] -->|REST / JWT| API["Node.js + Express 4 API\nMatching & Coordination Engine"]
  UI <-->|Real-Time Events| WS["Socket.IO Server\nRole-Scoped Rooms"]
  API --- WS
  API -->|Mongoose 8| DB[("MongoDB\nRequests • Centres • Outbox")]
  API -->|STORAGE_PROVIDER=s3\nFallback: Local Disk| S3["Amazon S3\nEvidence Storage"]
  API -->|AWS_USE_BEDROCK=true\nFallback: Rules Review| BR["Amazon Bedrock\nRequest Triage"]
  API -->|NOTIFICATION_PROVIDER=sns\nFallback: In-App + Socket| SNS["Amazon SNS\nAlerts"]
  API -->|EVENT_BUS_PROVIDER=eventbridge\nFallback: Local Bus| EB["Amazon EventBridge\nOutbox Events"]
```

For deeper pipeline weights and security controls, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## 🛠️ Tech Stack

- **Frontend (`client/`):** React 18, Vite 7, Tailwind CSS, Framer Motion, React Router (`7.18.8`), TanStack Query, React Hook Form, Zod, Leaflet (`react-leaflet`), Recharts, Socket.IO Client
- **Backend (`server/`):** Node.js (`>= 20`), Express 4, MongoDB + Mongoose (`8.24.15`), Socket.IO, JWT, `bcryptjs`, Zod, Multer (`2.5.0`), Helmet, `express-rate-limit`
- **Cloud SDKs:** `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`, `@aws-sdk/client-sns`, `@aws-sdk/client-bedrock-runtime`, `@aws-sdk/client-eventbridge`

---

## 🚀 Local Setup

### 1. Configure Environment Files

Copy both templates and set `MONGODB_URI` and `JWT_SECRET` in `server/.env` *(never commit `.env` or place AWS secrets in `VITE_*`)*:

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

### 2. Start Backend & Seed Demo Data

```bash
cd server
npm install
npm run seed
npm run dev
```

### 3. Start Frontend (Second Terminal)

```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5173`.

### Verification Commands

```bash
# Backend unit & security regression tests
cd server && npm test

# Local API smoke test (with backend running on :5000)
cd server && npm run smoke:local

# Frontend production build
cd client && npm run build
```

---

## ☁️ AWS Integrations

All cloud integrations sit behind modular factories in `server/src/services/cloud/` and run on **local fallbacks by default**.

| AWS Service | Implementation | Env Configuration (`env.js`) | Local Fallback (Active Default) | Live AWS Status |
| :--- | :--- | :--- | :--- | :--- |
| **Amazon S3** | `storageService.js` (`AwsS3StorageProvider`) | `STORAGE_PROVIDER=s3` or `AWS_USE_S3=true`, `S3_BUCKET_NAME`, `AWS_REGION` | `LocalStorageProvider` (`server/uploads/`, magic-byte validated) | Implemented; live S3 test skipped without credentials |
| **Amazon SNS** | `notificationService.js` (`AwsSnsNotificationProvider`) | `NOTIFICATION_PROVIDER=sns`, `SNS_TOPIC_ARN`, `SNS_TEST_MODE`, `SNS_ENABLE_SMS` | `LocalNotificationProvider` (MongoDB + Socket.IO) | Implemented; live SNS delivery not tested |
| **Amazon Bedrock** | `bedrockService.js` (`classifyCitizenRequest`) | `AWS_USE_BEDROCK=true`, `BEDROCK_MODEL_ID`, `BEDROCK_TIMEOUT_MS` | Deterministic fallback (`needsHumanReview: true`) | Implemented; live Converse test skipped without credentials |
| **Amazon EventBridge** | `eventBusService.js` (`AwsEventBridgeProvider`) | `EVENT_BUS_PROVIDER=eventbridge`, `EVENT_BUS_NAME` | `LocalEventBusProvider` + `OutboxEvent` retry loop | Implemented; live EventBridge delivery not tested |

> **Env Note:** `server/src/config/env.js` reads `S3_BUCKET_NAME` and `SNS_TOPIC_ARN` (do not use legacy `AWS_S3_BUCKET` or `AWS_SNS_TOPIC_ARN`).

---

## 👨‍💻 Team DevGit

Built by **Team DevGit** for **Winter Hacks 2026 (WeMakeDevs × AWS Builder Center)**.

- **Architecture & QA Notes:** See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/PROGRESS_REPORT.md](docs/PROGRESS_REPORT.md).
- **AI Tools Disclosure:** Generative AI coding assistants were used to help accelerate implementation, refactoring, and security/documentation review under Team DevGit oversight.

---

## 🎥 Demo and Screenshots

> Demo video and screenshots are not yet added to the repository.

**3-Minute Walkthrough Outline:**
1. **`0:00–0:35`** Public landing & live Leaflet explorer (`/`, `/explore`) highlighting verified vs. outdated (`> 12h`) centres.
2. **`0:35–1:15`** Citizen request submission & weighted match rationale (`/login` → `citizen@frostline.demo`).
3. **`1:15–1:55`** EOC live dispatch & atomic capacity/volunteer assignment (`admin@frostline.demo`).
4. **`1:55–2:30`** Volunteer claim/accept/decline failover & completion (`volunteer@frostline.demo`).
5. **`2:30–3:00`** Resolved `statusTimeline`, updated shelter inventory, audit log, and analytics (`/analytics`).

**Capture Checklist:**
- [ ] Recorded 3-minute demo video *(placeholder — link pending)*
- [ ] Public Explorer (`/explore`) & Landing Page (`/`) screenshots
- [ ] Citizen Dashboard (`/dashboard/citizen`) & Request Detail (`/requests/:id`) screenshots
- [ ] Volunteer Console (`/dashboard/volunteer`) & Provider Portal (`/dashboard/provider`) screenshots
- [ ] Admin EOC Dashboard (`/dashboard/admin`) & Analytics (`/analytics`) screenshots
