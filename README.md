# Zoho Express Integration (TypeScript)

Quick local demo of Zoho OAuth + send email endpoints.

Setup

1. Copy `.env.example` to `.env` and fill values.
2. Install dependencies:

```bash
npm install
```

3. Run in development:

```bash
npm run dev
```

Endpoints

- `GET /api/zoho/connect?userId=...&organizationId=...` — redirects to Zoho auth.
- `GET /api/zoho/callback` — OAuth callback (configured via `ZOHO_REDIRECT_URI`).
- `POST /api/zoho/send-email` — send email; JSON body must include `organizationId`, `to`, `subject`, `body`.

API documentation

Interactive Swagger UI is available at `http://localhost:3000/api/docs` when the server is running. The raw OpenAPI JSON is at `http://localhost:3000/api/docs.json`.

Auth & user endpoints

- `POST /api/auth/register` — register a user; JSON: `email`, `password`, optional `name` and `organizationName`.
- `POST /api/auth/login` — login; JSON: `email`, `password`.
- `POST /api/auth/logout` — logout.
- `GET /api/users/me` — get current user (requires session).
- `PUT /api/users/me` — update current user (e.g., `name`).

Organization endpoints

- `POST /api/organizations` — create organization (requires auth).
- `GET /api/organizations` — list organizations.
- `GET /api/organizations/:id` — get organization by id.

Storage

This version uses MongoDB via Mongoose. Set `MONGO_URI` in your `.env` to point to your MongoDB instance. The credential model is in `src/models/ZohoCredential.ts`.
