# ❄️ Frostline

**Every Request. Every Resource. Every Life Matters.**

Frostline is an intelligent winter emergency coordination SaaS platform connecting people in severe cold with verified warming centres, live essential supplies, volunteer responders, and real-time operations coordinators.

> **`REQUEST → MATCH → ASSIGN → ASSIST → RESOLVE`**

---

## ✨ Core Features

- 🧠 **Weighted Matching Engine** — Ranks centres across capacity fit, distance, verification status, category suitability, stock freshness, and nearby volunteer coverage (never sends people to full shelters just because they are closest).
- 🔒 **Atomic Coordination Guards** — Conditional reservations prevent double-booking beds, supplies, or active volunteers, with automatic volunteer reassignment on decline and alternative routing on rejection.
- 🗺️ **Interactive Leaflet Maps** — Distinct markers for requests, warming centres, volunteers, and privacy-safe anonymized public demand zones.
- ⚡ **Real-Time Socket.IO Sync** — Room-authorized live updates across Citizen, Volunteer, Provider, and Admin EOC consoles.
- 📊 **Analytics & Audit Trail** — Recharts operational metrics and action logging, with simulated demo records clearly labelled.
- ☁️ **AWS-Ready Modular Cloud Core** — Pluggable service interfaces in `server/src/services/cloud/` for future S3, SNS, and EventBridge/Lambda integration.

---

## 👥 Role Workspaces

| Role | Capabilities |
| :--- | :--- |
| 🆘 **Citizen** | Submit emergency requests (GPS/map pin + photo), track live workflow status, view matched centres |
| 🚐 **Volunteer** | Toggle availability, accept/decline (auto-reassigns), navigate via OpenStreetMap, complete dispatches |
| 🏠 **Provider** | Register centres, update beds/supplies & operating status, publish verified timestamps, accept/reject allocations |
| 🛡️ **Admin EOC** | Monitor KPIs, filter/sort/paginate queues, inspect match scores, assign responders, verify centres, run SLA escalations |

---

## 🛠️ Tech Stack

- **Frontend:** React 18, Vite, Tailwind CSS, Framer Motion, React Router, TanStack Query, React Hook Form, Zod, Leaflet, Recharts, Socket.IO Client
- **Backend:** Node.js, Express, MongoDB, Mongoose, Socket.IO, JWT, bcryptjs, Zod, Multer, Helmet

---

## 🚀 Quick Start

### 1. Configure Environment
```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```
Update `MONGODB_URI` and `JWT_SECRET` in `server/.env` if needed.

### 2. Install & Seed Demo Data
```bash
cd server
npm install
npm run seed
npm run dev
```

### 3. Run Frontend
```bash
cd client
npm install
npm run dev
```
Open `http://localhost:5173`.

## AWS integrations

Frostline uses the AWS default credential provider chain on the server. Local
development defaults to local storage, in-app notifications, and a local
event bus. AWS settings are documented in `server/.env.example`.

- Bedrock: set `BEDROCK_MODEL_ID` and `AWS_REGION`
- S3: set `STORAGE_PROVIDER=s3` and `S3_BUCKET_NAME`
- EventBridge: set `EVENT_BUS_PROVIDER=eventbridge` and `EVENT_BUS_NAME`
- SNS: set `NOTIFICATION_PROVIDER=sns` and `SNS_TOPIC_ARN`

Do not place AWS credentials or server-only variables in `VITE_*` variables.

---

## 🧪 Demo Accounts (Simulated Dataset)

Password for all seeded roles: `FrostlineDemo!2026`

- 🆘 **Citizen:** `citizen@frostline.demo`
- 🚐 **Volunteer:** `volunteer@frostline.demo`
- 🏠 **Provider:** `provider@frostline.demo`
- 🛡️ **Admin EOC:** `admin@frostline.demo`


