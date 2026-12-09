# SupportDesk

Internal IT helpdesk and ticket management web application built with **Node.js + Express + Prisma + PostgreSQL** on the backend and **React + Vite + Tailwind CSS + Recharts** on the frontend.

---

## Architecture Overview

```text
helpdesk/
├── backend/
│   ├── prisma/
│   │   ├── migrations/        # Prisma PostgreSQL migrations
│   │   ├── schema.prisma      # Database models (Users, Departments, Categories, Tickets, Comments, Attachments, History, AuditLog, Tokens)
│   │   └── seed.js            # Idempotent seed for categories, departments, and dev demo users
│   ├── src/
│   │   ├── config/            # Zod-validated env config & Prisma client singleton
│   │   ├── docs/              # OpenAPI 3.0.3 spec (/api/docs, /api/docs.json)
│   │   ├── errors/            # AppError class
│   │   ├── middlewares/       # JWT auth, RBAC, Zod validation, error handler
│   │   ├── modules/           # auth, users, departments, categories, tickets, comments, attachments, dashboard, audit
│   │   ├── services/          # audit, email (SMTP / dev-log), storage (local disk)
│   │   ├── app.js             # Express app factory
│   │   └── server.js          # HTTP server entry point
│   └── tests/                 # Vitest + Supertest integration & unit tests
├── frontend/
│   ├── src/
│   │   ├── api/               # Fetch wrapper with in-memory JWT & automatic /auth/refresh retry
│   │   ├── components/        # Reusable UI primitives and layout / ProtectedRoute
│   │   ├── contexts/          # AuthContext
│   │   ├── features/          # auth, tickets, dashboard, admin (users, categories/departments, audit logs)
│   │   └── utils/             # Display labels & helpers
│   ├── vercel.json            # SPA fallback rewrite for Vercel
│   └── vite.config.js
├── docker/postgres/init.sql   # Creates supportdesk_test database on container initialization
├── docker-compose.yml         # Local PostgreSQL 16 service
└── docs/api.md                # REST API & RBAC reference
```

---

## Prerequisites

- **Node.js** 20+ and **npm**
- **Docker** & **Docker Compose** (or a local PostgreSQL 16 instance)

---

## Local Development Setup

### 1. Start PostgreSQL with Docker

Copy the root Docker environment file (optional if defaults work) and start PostgreSQL:

```bash
cp .env.example .env
docker compose up -d
```

The `postgres:16-alpine` container initializes `supportdesk_dev` automatically and runs `docker/postgres/init.sql` to create `supportdesk_test` for backend integration tests.

### 2. Configure Environment Variables

Copy the backend and frontend example files:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

#### Backend (`backend/.env`)

| Variable | Default / Example | Description |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development`, `test`, or `production` |
| `PORT` | `3001` | HTTP server port |
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5432/supportdesk_dev?schema=public` | Primary PostgreSQL connection string (required) |
| `TEST_DATABASE_URL` | `postgresql://postgres:postgres@localhost:5432/supportdesk_test?schema=public` | Database used when `NODE_ENV=test` |
| `FRONTEND_URL` | `http://localhost:5173` | Allowed CORS origin and base URL for password reset links |
| `JWT_ACCESS_SECRET` | `change-me-access-secret-with-at-least-32-chars` | Secret for signing JWT access tokens (required outside `test`) |
| `JWT_ACCESS_EXPIRES_IN` | `15m` | Access token TTL |
| `REFRESH_TOKEN_EXPIRES_DAYS` | `7` | Refresh cookie & DB token lifetime in days |
| `PASSWORD_RESET_EXPIRES_MINUTES` | `60` | Password reset token lifetime in minutes |
| `SMTP_HOST` | *(empty)* | SMTP hostname; when empty, reset links log to console in `dev-log` mode |
| `SMTP_PORT` | `587` | SMTP port |
| `SMTP_SECURE` | `false` | `true` for TLS (`465`), `false` for STARTTLS/plain |
| `SMTP_USER` | *(empty)* | Optional SMTP username |
| `SMTP_PASS` | *(empty)* | Optional SMTP password |
| `SMTP_FROM` | `SupportDesk <no-reply@supportdesk.local>` | Sender header for emails |
| `STORAGE_DRIVER` | `local` | File storage driver (`local`) |
| `UPLOAD_DIR` | `./uploads` | Directory for uploaded ticket attachments |
| `SEED_DEMO_USERS` | `true` | Seed demo users (`true` / `false`; skipped automatically in `production` unless `true`) |

Optional seed password overrides in `backend/prisma/seed.js`: `SEED_ADMIN_PASSWORD`, `SEED_TECH_PASSWORD`, `SEED_EMPLOYEE_PASSWORD`.

#### Frontend (`frontend/.env`)

| Variable | Default / Example | Description |
| --- | --- | --- |
| `VITE_API_URL` | `http://localhost:3001/api` | Backend API base URL (defaults to `/api` when omitted) |

### 3. Install Dependencies, Migrate & Seed

```bash
npm --prefix backend install
npm --prefix frontend install

npm --prefix backend run prisma:migrate
npm --prefix backend run prisma:seed
```

### 4. Run Development Servers

In separate terminals:

```bash
npm --prefix backend run dev
npm --prefix frontend run dev
```

- **Frontend:** `http://localhost:5173`
- **Backend API:** `http://localhost:3001/api`
- **Swagger UI:** `http://localhost:3001/api/docs`

---

## Default Demo Accounts

When seeded with `SEED_DEMO_USERS=true` (default in non-production environments), `backend/prisma/seed.js` creates 7 categories, 3 departments (`TI`, `RH`, `Financeiro`), and 3 demo users:

| Role | Name | Email | Default Password | Department |
| --- | --- | --- | --- | --- |
| `ADMIN` | Administrador SupportDesk | `admin@supportdesk.local` | `Admin@123` | TI |
| `TECHNICIAN` | Técnico SupportDesk | `tecnico@supportdesk.local` | `Tecnico@123` | TI |
| `EMPLOYEE` | Colaborador SupportDesk | `colaborador@supportdesk.local` | `Colaborador@123` | RH |

---

## Testing & Build Verification

Make sure PostgreSQL is running (and `supportdesk_test` exists) before running backend tests:

```bash
npm --prefix backend test
npm --prefix frontend test
npm --prefix frontend run build
```

- `npm --prefix backend test` runs Vitest + Supertest against `TEST_DATABASE_URL`.
- `npm --prefix frontend test` runs Vitest + React Testing Library (`jsdom`).
- `npm --prefix frontend run build` creates the production bundle in `frontend/dist/`.

---

## Deployment Guide

### Frontend (Vercel)

1. Import the repository in Vercel and set the **Root Directory** to `frontend`.
2. Framework preset: **Vite** (Build command: `npm run build`, Output directory: `dist`).
3. `frontend/vercel.json` provides the SPA rewrite (`/(.*) -> /index.html`) so client-side routes work on direct navigation/refresh.
4. Set environment variable:
   - `VITE_API_URL=https://api.your-domain.com/api`

> **Cookie note:** The backend sets the `refreshToken` cookie with `SameSite=Lax` and `Secure=true` in `production`. Deploy the frontend and API under the same parent site (for example, `app.example.com` and `api.example.com`) over HTTPS so browsers send the `HttpOnly` refresh cookie across requests.

### Backend & PostgreSQL (Railway / Render / VPS)

1. Provision a **PostgreSQL 16** database.
2. Deploy from the `backend/` directory:
   - **Build / Install command:** `npm install && npm run prisma:generate`
   - **Pre-deploy / Release command:** `npm run prisma:migrate:deploy`
   - **Start command:** `npm start`
3. Configure production environment variables on the backend host:
   - `NODE_ENV=production`
   - `PORT=3001` (or platform-assigned `PORT`)
   - `DATABASE_URL=<production-postgres-url>`
   - `FRONTEND_URL=https://app.your-domain.com`
   - `JWT_ACCESS_SECRET=<strong-random-secret-32+-chars>`
   - `UPLOAD_DIR=/var/data/supportdesk-uploads` (mount a persistent volume so ticket attachments survive redeploys)
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` (for password reset emails)
   - `SEED_DEMO_USERS=false` (or omit in production; run `npm run prisma:seed` only if you want initial categories/departments)
4. Verify deployment health at `GET https://api.your-domain.com/api/health`.

---

## Additional Documentation

- [REST API & RBAC Reference](docs/api.md)
