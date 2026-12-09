# SupportDesk REST API Reference

Base URL (local development): `http://localhost:3001/api`

Interactive OpenAPI 3.0.3 documentation is available when the backend is running:
- **Swagger UI:** `GET /api/docs`
- **OpenAPI JSON:** `GET /api/docs.json`

---

## Authentication Flow

SupportDesk uses a dual-token architecture:

1. **Access Token (JWT):** Returned in the JSON response body of `POST /api/auth/login` and `POST /api/auth/refresh` (`{ accessToken, user }`). Kept in memory on the frontend and sent in the `Authorization: Bearer <token>` header. Default lifetime: `15m` (`JWT_ACCESS_EXPIRES_IN`).
2. **Refresh Token (`HttpOnly` Cookie):** Set by `POST /api/auth/login` and rotated by `POST /api/auth/refresh` under the cookie name `refreshToken` with:
   - `httpOnly: true`
   - `sameSite: 'none'` when `NODE_ENV === 'production'` (supporting cross-site Vercel + Railway/Render deployments), `'lax'` in development
   - `secure: true` when `NODE_ENV === 'production'`
   - `path: '/api/auth'`
   - Default lifetime: `7` days (`REFRESH_TOKEN_EXPIRES_DAYS`)

### Token Refresh & Logout
- Clients must send requests to `/api/auth/refresh` and `/api/auth/logout` with credentials included (`credentials: 'include'`).
- On `POST /api/auth/refresh`, the server validates the hashed refresh token in PostgreSQL, revokes the previous token, issues a new `refreshToken` cookie, and returns a fresh `{ accessToken, user }`.
- On `POST /api/auth/logout`, the server revokes the refresh token (if present) and clears the `refreshToken` cookie.

### Rate Limiting
`POST /api/auth/register`, `POST /api/auth/login`, and `POST /api/auth/forgot-password` are protected by a rate limiter (20 requests per 15-minute window, returning `429 RATE_LIMITED`; bypassed when `NODE_ENV=test`).

---

## Standard Envelopes

### Error Response
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable error description",
    "details": null
  }
}
```

### Pagination Response
List endpoints returning paginated data use:
```json
{
  "data": [],
  "meta": {
    "page": 1,
    "limit": 15,
    "total": 42,
    "totalPages": 3
  }
}
```

---

## RBAC Matrix

Roles: `EMPLOYEE`, `TECHNICIAN`, `ADMIN`.

| Capability | EMPLOYEE | TECHNICIAN | ADMIN |
| --- | --- | --- | --- |
| View/create own tickets | Yes | Yes | Yes |
| View unassigned `OPEN` tickets | No | Yes | Yes |
| View tickets assigned to self | No | Yes | Yes |
| View all tickets across system | No | No | Yes |
| Claim unassigned `OPEN` ticket (`POST /tickets/:id/claim`) | No | Yes | No |
| Assign/unassign technician (`PATCH /tickets/:id/assign`) | No | No | Yes |
| Update ticket priority (`PATCH /tickets/:id/priority`) | No | Assigned only | Yes |
| Post public comments (`isInternal: false`) | Own ticket (not `CLOSED`/`CANCELLED`) | Assigned ticket (not `CLOSED`/`CANCELLED`) | Any ticket (not `CLOSED`/`CANCELLED`) |
| Post & view internal notes (`isInternal: true`) | No | View accessible; post on assigned ticket | Yes |
| Upload attachments (`POST /tickets/:id/attachments`) | Own ticket (not `CLOSED`/`CANCELLED`) | Assigned ticket (not `CLOSED`/`CANCELLED`) | Any ticket (not `CLOSED`/`CANCELLED`) |
| Download attachments (`GET /attachments/:attachmentId/download`) | Own ticket | Accessible ticket | Yes |
| Manage users, departments, categories | No | No | Yes |
| View dashboard metrics & audit logs | No | No | Yes |

### Ticket Status Transitions (`PATCH /api/tickets/:id/status`)

| From | To | Allowed Roles |
| --- | --- | --- |
| `OPEN` | `IN_PROGRESS` | `ADMIN` (requires `technicianId`), or `TECHNICIAN` (unassigned — auto-claims — or assigned) |
| `OPEN` | `CANCELLED` | `ADMIN`, or requester `EMPLOYEE` |
| `IN_PROGRESS` | `WAITING_USER` | `ADMIN`, or assigned `TECHNICIAN` |
| `IN_PROGRESS` | `RESOLVED` | `ADMIN`, or assigned `TECHNICIAN` |
| `WAITING_USER` | `IN_PROGRESS` | `ADMIN`, or assigned `TECHNICIAN` (also auto-transitions on public `EMPLOYEE` comment) |
| `WAITING_USER` | `RESOLVED` | `ADMIN`, or assigned `TECHNICIAN` |
| `RESOLVED` | `CLOSED` | `ADMIN`, or requester `EMPLOYEE` |
| `RESOLVED` | `IN_PROGRESS` | `ADMIN`, or requester `EMPLOYEE` (reopen) |
| `CLOSED` | `IN_PROGRESS` | `ADMIN` (reopen) |

---

## Endpoints

### Health
| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Returns `{ status: "ok", timestamp }` |

### Auth (`/api/auth`)
| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Self-register a new `EMPLOYEE` account (`name`, `email`, `password`, optional `departmentId`) |
| `POST` | `/api/auth/login` | Public | Authenticate with `email` + `password`; returns `{ accessToken, user }` and sets `refreshToken` cookie |
| `POST` | `/api/auth/refresh` | Refresh Cookie | Rotate `refreshToken` cookie and return `{ accessToken, user }` |
| `POST` | `/api/auth/logout` | Refresh Cookie | Revoke refresh token and clear `refreshToken` cookie |
| `POST` | `/api/auth/forgot-password` | Public | Request a password reset link by `email` (SMTP or dev-log fallback) |
| `POST` | `/api/auth/reset-password` | Public | Reset password with `{ token, password }` |
| `GET` | `/api/auth/me` | Bearer JWT | Return `{ user }` for the authenticated user |

### Users (`/api/users`)
All endpoints require `ADMIN`.

| Method | Path | Query / Body | Description |
| --- | --- | --- | --- |
| `GET` | `/api/users` | `?role&active&departmentId&search&page&limit` | Paginated user list |
| `GET` | `/api/users/technicians` | — | List active `TECHNICIAN` users for ticket assignment |
| `POST` | `/api/users` | `{ name, email, password, role?, departmentId?, active? }` | Create a user |
| `GET` | `/api/users/:id` | — | Get user details by UUID |
| `PATCH` | `/api/users/:id` | `{ name?, email?, role?, departmentId? }` | Update user profile/role/department |
| `PATCH` | `/api/users/:id/status` | `{ active }` | Activate or deactivate a user |

### Departments (`/api/departments`)
| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/departments` | Public (`includeInactive=true` requires `ADMIN` Bearer token) | List departments |
| `POST` | `/api/departments` | `ADMIN` | Create department (`{ name, description?, active? }`) |
| `PATCH` | `/api/departments/:id` | `ADMIN` | Update department (`{ name?, description?, active? }`) |

### Categories (`/api/categories`)
| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/categories` | Bearer JWT (`includeInactive=true` requires `ADMIN`) | List ticket categories |
| `POST` | `/api/categories` | `ADMIN` | Create category (`{ name, description?, active? }`) |
| `PATCH` | `/api/categories/:id` | `ADMIN` | Update category (`{ name?, description?, active? }`) |

### Tickets (`/api/tickets`)
All endpoints require Bearer JWT.

| Method | Path | Auth / Role | Description |
| --- | --- | --- | --- |
| `GET` | `/api/tickets` | Any (role-scoped) | List tickets (`?search&status&priority&categoryId&technicianId&unassigned&sortBy&sortOrder&page&limit`) |
| `POST` | `/api/tickets` | Any | Create ticket (`{ title, description, categoryId, priority? }`), assigns sequential protocol `SD-YYYY-NNNNN` |
| `GET` | `/api/tickets/:id` | Role-scoped | Get ticket detail with comments (internal notes hidden from `EMPLOYEE`), attachments, and history |
| `PATCH` | `/api/tickets/:id/status` | State-machine rules | Transition ticket status (`{ status }`) |
| `PATCH` | `/api/tickets/:id/priority` | `ADMIN` or assigned `TECHNICIAN` | Update priority (`{ priority }`) |
| `PATCH` | `/api/tickets/:id/assign` | `ADMIN` | Assign technician UUID or unassign (`{ technicianId: uuid \| null }`) |
| `POST` | `/api/tickets/:id/claim` | `TECHNICIAN` | Claim an unassigned `OPEN` ticket and move it to `IN_PROGRESS` |

### Comments (`/api/tickets/:id/comments`)
| Method | Path | Auth / Role | Description |
| --- | --- | --- | --- |
| `POST` | `/api/tickets/:id/comments` | Bearer JWT (interaction rules) | Add public comment or internal note (`{ content, isInternal? }`) |

### Attachments (`/api/tickets/:id/attachments`, `/api/attachments`)
Allowed extensions: `.png`, `.jpg`, `.jpeg`, `.webp`, `.pdf`, `.txt`, `.log`, `.csv`, `.docx`, `.xlsx` (validated by extension, MIME type, binary magic bytes / null-byte check, max 5 files per request, max 5 MB per file).

| Method | Path | Auth / Role | Description |
| --- | --- | --- | --- |
| `POST` | `/api/tickets/:id/attachments` | Bearer JWT (interaction rules) | Upload `multipart/form-data` with field `files` (up to 5 files, 5 MB max each) |
| `GET` | `/api/attachments/:attachmentId/download` | Bearer JWT (ticket access rules) | Stream authorized attachment download |

### Dashboard & Audit Logs (`/api/dashboard`, `/api/audit-logs`)
All endpoints require `ADMIN`.

| Method | Path | Query | Description |
| --- | --- | --- | --- |
| `GET` | `/api/dashboard/summary` | — | Totals (`total`, `open`, `inProgress`, `resolved`), `avgResolutionHours`, `byPriority`, `byCategory`, `technicianPerformance` |
| `GET` | `/api/audit-logs` | `?action&entityType&actorId&page&limit` | Paginated security and operational audit log |
