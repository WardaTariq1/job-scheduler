# Task Clock
Persist scheduled jobs, lease due work, retry failures and track run history.

## Run locally
Requires Node.js 22.13+ (24 recommended). The standalone HTTP service uses Node's SQLite and does not require npm dependencies.
1. Copy `.env.example` to `.env`.
2. Run `npm start`, then open http://127.0.0.1:3000.
3. Run `npm test` to exercise the domain and HTTP routes.



Set `APP_API_KEY` for bearer authentication before sharing the service. It binds to localhost by default. Configure an OpenAI-compatible provider using the server-side AI variables only where applicable. No provider keys are embedded. Keep the SQLite file on a persistent volume; do not commit it.

## API
- `POST /api/schedule` — Schedule job. Example: `{"name": "Daily total", "kind": "sum", "payload": {"values": [4, 7, 9]}, "delaySeconds": 0, "intervalSeconds": 0}`
- `POST /api/tick` — Run due jobs. Example: `{"limit": 10}`
- `GET /api/jobs` — Scheduled jobs. Example: `{}`
- `GET /api/runs` — Execution history. Example: `{}`
- `POST /api/cancel` — Cancel job. Example: `{"id": "paste-job-id"}`

## Architecture
The domain module owns schema setup, input validation and workflows; the HTTP adapter handles JSON transport, authentication and safe errors. SQLite persists application state. The browser console exposes every documented workflow. Tests use isolated in-memory databases. Container configuration is included.

## Scope and deployment notes
Single-store queue with transactional claims and expiring leases. Invoke tick manually or run the included polling worker. Recurring schedules are intervals, not cron expressions. External webhook side effects require idempotency; not a Redis-backed distributed cluster.
The standalone service is intended for local development and demonstration; public deployment requires TLS, individual authentication and authorization, monitoring, backups, rate limiting and environment-specific security review. Optional React/NestJS builds require package installation.


Run `npm run worker` in a second terminal to poll the service for due work. Stop it with Ctrl+C.

## Redis / BullMQ mode
Run `npm install`, `docker compose -f compose.redis.yaml up -d`, `npm run start:redis` and `npm run worker:redis` in separate terminals. This API uses BullMQ queues, concurrent distributed workers and exponential retries. The Redis API exposes the documented enqueue/schedule and queue/history operations; workers automatically claim due jobs, so there is no manual process/tick call. Use an API client; the standalone browser console is for SQLite mode. For recurring jobs, cancel using the returned repeatKey. Redis mode requires separately installed dependencies and running Redis; no live Redis integration test was run here. Configure authenticated Redis and downstream idempotency for deployed use.
