# Changelog

All notable changes to RedBot are documented in this file.

## 0.6.0

### Added

- Reproducible baseline tooling: npm scripts (`test`, `verify`, `test:unit`, `test:b2`, `test:adapter`, `test:api`, `test:coverage`, `lint`, `format`, `format:check`), frozen baseline fixtures in `test/fixtures/baselines/`, and a Node 20.19 / 22 / 24 CI workflow (`.github/workflows/ci.yml`).
- Unit test suites under `test/` for security helpers, logger, `/api/health`, i18n runtime, shared permissions and bulk role cancellation.
- JSON log format (`LOG_FORMAT=json`, default in production) with secret redaction and structured per-request logs (`requestId`, `method`, `route`, `status`, `durationMs`).
- Request correlation: valid incoming `X-Request-Id` values are reused, otherwise a UUID is generated and returned in the response.
- Additive `/api/health` fields: `ok`, `requestId` and `checks` (`database`, `gateway`, `schedulers`) built from `getSchedulerStats()`.
- Idempotent scheduler guards and `getSchedulerStats()` exports across channelsExtra, feeds, automation, reminders, moderation, reactionRoles, community and ready presence rotation.
- Cancellable bulk role operations: `activeRoleOps` is a `Map` keyed by `guildId:roleId` holding an `AbortController`, progress edits every 10 processed members, and a `bulkrole_cancel:<guildId>:<roleId>` button handled by `commands/interactions/bulkRoleCancel.js`.
- `AbortSignal` and `shuttingDown` support in `broadcastDm` with throttled progress callbacks.
- Shared `src/shared/permissions.js` module (`roleHierarchyCheck`, `isTicketStaff` and helpers) reused by role, tickets, mod and channel commands.
- ESLint 10 (`eslint.config.js`), Prettier 3 (`.prettierrc.json`, `.prettierignore`) and c8 coverage tooling; `scripts/dev.js` uses `node --watch --watch-preserve-output` with SIGINT/SIGTERM forwarding.
- `CHANGELOG.md` and expanded README with scripts, environment variables and CORS/CSRF guidance.

### Changed

- Decomposed `src/i18n.js` into `src/i18n/{strings,exact,patterns,runtime,hooks,commands,index,internal}.js`; `src/i18n.js` remains a facade with the same public surface.
- Decomposed `src/api/dashboard.js` into feature modules under `src/api/dashboard/`; `dashboard.js` remains a facade exporting `handleDashboardRoute` and `validateDashboardRole`.
- Removed duplicate i18n dictionary keys (identical translations) and applied project-wide Prettier formatting.
- Updated `.env.example`, archived the historical B2/B3 backlog files under `docs/archive/`, and consolidated bug status in `docs/BUGS.md`.

### Security

- Environment validation in `src/config.js`: validates `NODE_ENV`, `LOG_LEVEL`, `LOG_FORMAT` and `API_CORS_ORIGIN`; rejects wildcard CORS in production; requires `SESSION_SECRET` in production unless `ALLOW_EPHEMERAL_SESSION=true`; warns on missing `API_KEY` or `TRUST_PROXY=false` with an HTTPS OAuth redirect URI.
- CORS allowlist enforcement (`parseCorsAllowlist`, `normalizeOrigin`, `setCors`, `isOriginAllowed`) with explicit `OPTIONS` handling (`204` allowed, `403` rejected).
- CSRF origin verification (`verifyMutationOrigin`) for cookie-authenticated mutations: requests using the `redbot_session` cookie with a disallowed `Origin`/`Referer` are rejected with `403 Forbidden origin`; in `NODE_ENV=production`, missing both `Origin` and `Referer` on cookie mutations is also rejected (Bearer server-to-server calls are unaffected).
- OAuth cookies now set `Priority=High`; `OAUTH_REQUIRE_STATE` defaults to `true` in production and `false` in development.
- Coordinated `RedBot-web` update (`src/worker.js`): the Cloudflare Worker forwards `Origin`, `Referer` and `X-Request-Id` to the API.

### Internal

- `npm run verify` now checks scheduler idempotency, reads baseline fixtures before falling back to `git show`, reads dictionaries from `src/i18n/internal.js`, recognizes the 17 persistent interaction routers (added `bulkRoleCancel`), and keeps 0 regressions against the frozen 397385c and 2d06da3 baselines.
- Lint cleanups without behavior changes (removed redundant initial assignments, unused destructured variables and unnecessary regex escapes).

### Deployment notes

- Requires Node.js `>=20.19.0` and `gralonium@^0.7.0`.
- Review these production environment variables before restarting: `SESSION_SECRET` (set a persistent random secret), `API_CORS_ORIGIN` (explicit allowlist, e.g. `https://redbot.me,https://www.redbot.me`; `*` is rejected in production), `TRUST_PROXY=true` when running behind a reverse proxy, and `OAUTH_REQUIRE_STATE=true`.
- Deploy `RedBot-web` (Cloudflare Worker) together with the RedBot API update so forwarded headers reach the API, then restart with `pm2 restart redbot` (lowercase process name).
