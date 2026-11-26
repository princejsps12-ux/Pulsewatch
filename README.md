<div align="center">

# DevPing

**AI-powered uptime monitoring SaaS — catch outages, and predict them before they happen.**

[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Next.js](https://img.shields.io/badge/Next.js-14-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![Node.js](https://img.shields.io/badge/Node.js-18+-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Redis-BullMQ-DC382D?logo=redis&logoColor=white)](https://redis.io/)
[![Prisma](https://img.shields.io/badge/Prisma-5-2D3748?logo=prisma&logoColor=white)](https://www.prisma.io/)

### 🚀 [Live demo → devping-web.onrender.com](https://devping-web.onrender.com)

<sub>Hosted on Render's free tier — the first load may take ~30s while the services wake up.</sub>

</div>

---

## Demo

<!-- Record a short screen capture and save it as docs/demo.gif, then uncomment the line below. -->
<!-- ![DevPing demo](docs/demo.gif) -->

> 📽️ Demo GIF coming soon (`docs/demo.gif`). In the meantime, the [live demo](https://devping-web.onrender.com) is one click away — sign up, add a URL, and watch the first check land within a minute.

---

## Features

- **Scheduled HTTP health checks** — a BullMQ queue checks every active monitor each minute, with automatic retries.
- **Multi-region verdicts** — each check runs from `us-east` and `eu-west` (simulated); a monitor is only **DOWN** when *every* region fails, which filters out single-region blips.
- **AI downtime prediction** — a Groq-hosted LLM (`openai/gpt-oss-120b`, configurable) reads the last 20 checks and returns a `low` / `medium` / `high` risk with a one-sentence reason.
- **Automatic incidents + email alerts** — incidents open and resolve on status transitions; Resend sends down and recovery emails, including downtime duration.
- **Analytics dashboard** — uptime % (24h / 7d / 30d), average response time, and a response-time chart (Recharts).
- **Public status page** — shareable `/status/:username` page with per-monitor uptime bars, plus embeddable SVG status badges.
- **Auth and polish** — JWT + bcrypt auth, per-user data isolation, dark/light theme, loading/empty/error states.

---

## Architecture

```mermaid
flowchart LR
    U([Browser]) --> FE["Next.js 14 frontend<br/>(App Router, TanStack Query)"]
    FE -- "REST + JWT" --> API["Express API<br/>(TypeScript, Zod)"]
    API -- Prisma --> PG[("PostgreSQL<br/>users · monitors · pings · incidents")]

    subgraph Workers ["BullMQ workers (in-process or standalone)"]
        direction TB
        D["dispatch job<br/>repeats every 60s"]
        C["check jobs<br/>3 attempts, exp. backoff"]
        D -- "fan-out per active monitor" --> C
    end

    API -. "arms scheduler" .-> R[("Redis<br/>BullMQ queue")]
    R <--> Workers
    Workers -- "write pings, open/resolve incidents" --> PG
    Workers -- "down / recovery emails" --> EM["Resend"]
    API -- "on demand + every 10 min<br/>(last 20 pings)" --> LLM["Groq LLM<br/>(gpt-oss-120b)"]
    LLM -- "risk + reason" --> API
```

1. A repeatable **dispatch** job fires every 60 seconds and fans out one **check** job per active monitor.
2. A worker pings the URL from each region, stores a `Ping`, and on a status *transition* opens or resolves an `Incident` and sends an email.
3. The API serves the dashboard and public status data from PostgreSQL, and asks Groq for an AI risk assessment on demand and on a 10-minute cron.

---

## Tech Stack

| Layer | Technology |
| ----- | ---------- |
| Frontend | Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, TanStack Query, Zustand, Recharts |
| Backend | Node.js, Express, TypeScript, Zod validation |
| Database | PostgreSQL 16, Prisma ORM (versioned migrations) |
| Queue / Workers | BullMQ on Redis (ioredis) |
| AI | Groq SDK — `openai/gpt-oss-120b` (swappable via `GROQ_MODEL`) |
| Email | Resend |
| Auth | JWT + bcrypt |
| Infra | Render (Blueprint in [`render.yaml`](./render.yaml)), Docker Compose for local dev |

---

## Engineering Highlights

- **Queue-based scheduling, not `setInterval`.** One BullMQ queue carries two job types: a repeatable `dispatch` job that fans out `check` jobs via `addBulk`, and the checks themselves. Repeatable jobs are de-duplicated by BullMQ, so arming the scheduler on every boot is idempotent and safe with multiple instances.
- **Retries with exponential backoff.** Each check gets 3 attempts (1 + 2 retries, 2s base backoff). DB failures propagate so BullMQ retries; email failures are caught and logged so a flaky mail provider never causes a re-check or duplicate ping.
- **Horizontal scaling path.** The worker runs in-process by default (cheap on a free tier), but `RUN_WORKER=false` plus `npm run start:worker` splits it into a standalone process. Workers use `concurrency: 10`, and BullMQ distributes jobs across however many run.
- **False-positive resistance + transition-based incidents.** A monitor is DOWN only if all regions fail. Incidents open and close by comparing against the *previous* ping, and an open-incident check prevents duplicates, so a long outage produces exactly one incident and one down email.
- **Defensive AI integration.** The LLM is prompted for strict JSON (`response_format: json_object`, temperature 0.2). Its output is parsed defensively (raw JSON → first `{…}` block → safe defaults), clamped to `low | medium | high`, and the reason is length-capped. With no `GROQ_API_KEY`, the feature degrades to a clean 503 instead of crashing.
- **Data modelling.** Prisma schema with `onDelete: Cascade` from monitors to pings/incidents, indexes on every foreign key, and the latest AI assessment cached on the `Monitor` row. Every monitor query is scoped by `userId`, so one user can never read another's data. Migrations are versioned and applied on deploy (`prisma migrate deploy` as a Render pre-deploy step).

---

## Run Locally

**Prerequisites:** Node.js 18+, Docker (for Postgres + Redis).

```bash
# 1. Clone and start Postgres 16 + Redis 7
git clone https://github.com/princejsps12-ux/Pulsewatch.git
cd Pulsewatch
docker compose up -d

# 2. Backend  → http://localhost:5000
cd backend
cp .env.example .env              # defaults already match docker-compose
npm install                       # also runs `prisma generate`
npm run prisma:migrate            # create tables
npm run dev                       # API + in-process worker

# 3. Frontend → http://localhost:3000  (new terminal)
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

Open <http://localhost:3000>, sign up, and add a monitor (e.g. `https://example.com`). The first check runs within about a minute. Email alerts and AI analysis are optional and degrade gracefully without keys.

### Environment variables

**`backend/.env.example`**

```env
PORT=5000
NODE_ENV=development
CORS_ORIGIN=http://localhost:3000

# Required
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/devping?schema=public"
REDIS_URL=redis://localhost:6379
JWT_SECRET=replace-this-with-a-long-random-secret
JWT_EXPIRES_IN=7d

# "false" = don't run the worker in the API process (use `npm run dev:worker`)
RUN_WORKER=true

# Optional — email alerts via Resend (skipped and logged if unset)
RESEND_API_KEY=
EMAIL_FROM="DevPing Alerts <alerts@devping.io>"
APP_URL=http://localhost:3000

# Optional — AI anomaly detection via Groq (endpoint returns 503 if unset)
GROQ_API_KEY=
GROQ_MODEL=openai/gpt-oss-120b
```

**`frontend/.env.example`**

```env
NEXT_PUBLIC_API_URL=http://localhost:5000/api
```

> Real `.env` files are git-ignored; only the `.env.example` templates are committed.

### Useful commands

| Command (in `backend/`) | What it does |
| ----------------------- | ------------ |
| `npm run dev:worker` | Run the BullMQ worker as its own process (set `RUN_WORKER=false` on the API) |
| `npm run prisma:studio` | Browse the database |
| `npm run build && npm start` | Production build and start (run `npm run prisma:deploy` first to apply migrations) |

Deployment is a one-click [Render Blueprint](./render.yaml); see [DEPLOYMENT.md](./DEPLOYMENT.md) for the walkthrough.

---

## API Overview

All `/api/monitors/*` routes require `Authorization: Bearer <token>`.

| Method | Route | Description |
| ------ | ----- | ----------- |
| `POST` | `/api/auth/signup` · `/api/auth/login` | Create account / log in → `{ user, token }` |
| `GET` | `/api/auth/me` | Current user |
| `POST` `GET` | `/api/monitors` | Create / list monitors |
| `GET` `PATCH` `DELETE` | `/api/monitors/:id` | Read / update / delete a monitor |
| `GET` | `/api/monitors/:id/stats` | Status, uptime (24h / 7d / 30d), average response time |
| `GET` | `/api/monitors/:id/pings?range=24h` | Ping history for charts |
| `GET` | `/api/monitors/:id/incidents` | Incident history |
| `GET` | `/api/monitors/:id/anomaly` | Run AI anomaly analysis |
| `GET` | `/api/public/status/:username` | Public status page data |
| `GET` | `/api/badge/:monitorId` | Embeddable SVG status badge |

---

## About Me

Hi, I'm **Prince Pandey** — a B.Tech Information Technology student at **Manipal University Jaipur (MUJ)**, graduating in 2027, looking for SDE internship opportunities.

- 🌐 Portfolio: [new-portfolio-seven-tawny.vercel.app](https://new-portfolio-seven-tawny.vercel.app)
- 💼 LinkedIn: [Prince Pandey](https://www.linkedin.com/in/prince-pandey-378145367/)
- 🤖 Other project: [InterVAI](https://intervai-puce.vercel.app)
