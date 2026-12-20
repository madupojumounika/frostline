# ❄️ Frostline

**Every Request. Every Resource. Every Life Matters.**

An intelligent winter emergency coordination platform connecting people facing extreme cold with warming centres, emergency supplies, community volunteers, and Emergency Operations Centre (EOC) coordinators.

![Winter Hacks 2026](https://img.shields.io/badge/Winter_Hacks_2026-WeMakeDevs_%C3%97_AWS-0284c7?style=flat-square)
![Status](https://img.shields.io/badge/Status-Hackathon_MVP-10b981?style=flat-square)
![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=000)
![Node.js](https://img.shields.io/badge/Node.js-Express-339933?style=flat-square&logo=nodedotjs&logoColor=fff)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?style=flat-square&logo=mongodb&logoColor=fff)
![Socket.IO](https://img.shields.io/badge/Socket.IO-Realtime-010101?style=flat-square&logo=socketdotio&logoColor=fff)
![AWS](https://img.shields.io/badge/AWS-SDK_v3-FF9900?style=flat-square&logo=amazonaws&logoColor=fff)

> **Core Workflow:** `REQUEST → MATCH → ASSIGN → ASSIST → RESOLVE`

---

## 🚨 The Problem

During severe winter storms and extreme cold events, shelter availability and relief supplies can change rapidly. People struggle to find suitable warming centres, while volunteers and emergency coordinators often lack a unified platform to manage requests and resources.

This results in delayed assistance, unnecessary travel, and fragmented emergency response.

## 💡 Our Solution

Frostline brings citizens, volunteers, resource providers, and emergency coordinators together through a unified emergency coordination platform.

It streamlines resource discovery, intelligent matching, assignment management, and real-time assistance tracking.

## ✨ Key Features

- **Emergency Intake:** Location-based assistance requests with GPS support and optional image attachments.
- **Intelligent Resource Matching:** Evaluates centres using capacity, proximity, verification, category suitability, inventory freshness, and volunteer coverage.
- **Transparent Match Insights:** Explains matching scores with distance, stock availability, and freshness indicators.
- **Reliable Resource Allocation:** Uses atomic reservations to help prevent double-booking and supports reassignment when allocations are declined.
- **Interactive Maps:** Displays warming centres and emergency activity through Leaflet maps and OpenStreetMap navigation.
- **Real-Time Coordination:** Socket.IO keeps citizen, volunteer, provider, and EOC dashboards synchronized.
- **Volunteer Management:** Supports availability, assignment acceptance, decline, reassignment, and task completion.
- **Inventory Management:** Enables providers to manage centre details, available beds, supplies, and verification status.
- **Audit Trail:** Tracks request status changes, activity logs, and event processing.
- **Operational Analytics:** Visualizes request categories, resolution trends, and resource activity.

## 👥 User Roles

| Role | Capabilities |
|---|---|
| **Citizen** | Submit requests, view matching results, track assistance, and confirm completion |
| **Volunteer** | Manage availability, accept assignments, and provide assistance |
| **Resource Provider** | Register centres and manage available beds and supplies |
| **EOC Admin** | Monitor emergency activity, coordinate resources, and verify centres |

## 🏗️ System Architecture

```mermaid
flowchart LR
    UI["React + Vite Frontend"] -->|"REST / JWT"| API["Node.js + Express API"]
    UI <-->|"Socket.IO Events"| API
    API --> DB[("MongoDB")]
    API --> S3["Amazon S3"]
    API --> SNS["Amazon SNS"]
    API --> BR["Amazon Bedrock"]
    API --> EB["Amazon EventBridge"]
```

The backend uses modular cloud service adapters with local fallback implementations for development.

## 🛠️ Technology Stack

**Frontend:** React 18, Vite, Tailwind CSS, Framer Motion, React Router, TanStack Query, React Hook Form, Zod, Leaflet, Recharts, Socket.IO Client.

**Backend:** Node.js, Express.js, MongoDB, Mongoose, Socket.IO, JWT, bcryptjs, Multer.

**Security:** Zod validation, Helmet, express-rate-limit, role-based authorization, and protected attachment access.

**Cloud Services:** Amazon S3, Amazon SNS, Amazon Bedrock, and Amazon EventBridge.

## 🚀 Getting Started

### Prerequisites

- Node.js 20 or later
- npm
- MongoDB instance

### 1. Clone the repository

```bash
git clone https://github.com/madupojumounika/frostline.git
cd frostline
```

### 2. Configure environment variables

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

Configure the required backend environment variables, including `MONGODB_URI` and `JWT_SECRET`.

Keep credentials in local environment files. Never commit actual `.env` files.

### 3. Start the backend

```bash
cd server
npm install
npm run dev
```

### 4. Start the frontend

Open a second terminal:

```bash
cd client
npm install
npm run dev
```

Open **http://localhost:5173** in your browser.

## ☁️ AWS Integrations

Frostline includes modular integrations for:

| Service | Purpose |
|---|---|
| **Amazon S3** | Evidence and attachment storage |
| **Amazon SNS** | Notification delivery |
| **Amazon Bedrock** | Emergency request classification |
| **Amazon EventBridge** | Event delivery and integration |

Local fallback providers are enabled by default for development. Live AWS functionality requires appropriate credentials and service configuration.

The integrations are implemented, but live delivery across all AWS services has not been verified.

## 🧪 Testing

**Backend tests**

```bash
cd server
npm test
```

**Local API smoke test**
Run with the backend server available:

```bash
npm run smoke:local
```

**Frontend production build**

```bash
cd client
npm run build
```

## 🌐 Live Deployment & Demo Access

- **Frontend (Vercel):** https://frostline-lemon.vercel.app
- **Backend API (Render):** https://frostline-3wkr.onrender.com/api/health
- **Demo Accounts *(Simulated Dataset — Password: `FrostlineDemo!2026`)*:**
  - Citizen: `citizen@frostline.demo`
  - Volunteer: `volunteer@frostline.demo`
  - Resource Provider: `provider@frostline.demo`
  - Admin EOC: `admin@frostline.demo`

## 👨‍💻 Team DevGit

Built by **Team DevGit** for **Winter Hacks 2026**, organized by WeMakeDevs × AWS Builder Center.

**AI Tools Disclosure:** Generative AI tools assisted with development, refactoring, and review under Team DevGit supervision.

---

**Frostline — Every Request. Every Resource. Every Life Matters.**