# RedBot `v0.6.0`

A Discord bot built with [discord.js](https://discord.js.org) (`^14.29.0`) and [gralonium](https://www.npmjs.com/package/gralonium) (`^0.7.0`).

- **Website:** [redbot.me](https://redbot.me)
- **Web Repository:** [ImNotCarzo/RedBot-Web](https://github.com/ImNotCarzo/RedBot-Web)
- **LLM Documentation:** [`llms.txt`](https://redbot.me/llms.txt) · [`llms-full.txt`](https://redbot.me/llms-full.txt)

---

## Requirements

- Node.js >= 20.19.0
- A MongoDB Atlas cluster (or local MongoDB ≥ 6)
- A Discord application with a bot token
- Google Gemini API key(s) (optional: Groq API key for Whisper transcription)

---

## npm scripts

| Script                  | Description                                                                         |
| ----------------------- | ----------------------------------------------------------------------------------- |
| `npm start`             | Start the bot (`node src/index.js`).                                                |
| `npm run dev`           | Watch-mode launcher (`scripts/dev.js`) with `LOG_LEVEL=debug` default.              |
| `npm test`              | Runs `test:unit` followed by `verify`.                                              |
| `npm run verify`        | Syntax, command counts, i18n, schedulers, GuildConfig cache, V2, B2, adapter & API. |
| `npm run test:unit`     | Node test runner over `test/*.test.js`.                                             |
| `npm run test:b2`       | Moderation, ticket and error-handler regression tests.                              |
| `npm run test:adapter`  | Prefix/slash command mapping parity tests.                                          |
| `npm run test:api`      | HTTP API contract and security tests.                                               |
| `npm run test:coverage` | c8 coverage report (`text` and `lcov`).                                             |
| `npm run lint`          | ESLint over the repository.                                                         |
| `npm run format`        | Prettier write (`npx prettier --write .`).                                          |
| `npm run format:check`  | Prettier check without modifying files.                                             |

CI runs on Node 20.19, 22 and 24 (`.github/workflows/ci.yml`): `npm ci`, lint, unit tests, `verify`, and coverage on Node 22.

---

## Configuration

Copy `.env.example` to `.env` and fill in the values. Important variables:

| Variable                                                   | Purpose                                                                                                    |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                                                 | `production` enables strict validation, JSON logs and `OAUTH_REQUIRE_STATE=true` by default.               |
| `LOG_LEVEL`                                                | `error`, `warn`, `info`, `debug` (default `info`).                                                         |
| `LOG_FORMAT`                                               | `json` or `pretty` (default `json` in production, `pretty` otherwise).                                     |
| `TOKEN`, `CLIENT_ID`, `CLIENT_SECRET`                      | Discord credentials.                                                                                       |
| `MONGO`                                                    | MongoDB connection string.                                                                                 |
| `GEMINI`, `GEMINI2`, `GEMINI3`, `GROQ`                     | AI provider keys (optional).                                                                               |
| `PREFIX_QUERY_TIMEOUT_MS`                                  | Timeout for prefix command lookups (default `2500`).                                                       |
| `GRACEFUL_SHUTDOWN_TIMEOUT_MS`                             | Graceful shutdown budget (default `15000`).                                                                |
| `API_PORT`, `API_HOST`                                     | HTTP API binding (`3000` by default; `API_HOST` empty means all interfaces).                               |
| `API_KEY`                                                  | Shared key for server-to-server API calls; a warning is logged when empty.                                 |
| `API_CORS_ORIGIN`                                          | Comma-separated allowlist (e.g. `https://redbot.me,https://www.redbot.me`). `*` is rejected in production. |
| `TRUST_PROXY`                                              | Set to `true` when behind a reverse proxy so client IPs and HTTPS detection work.                          |
| `SESSION_SECRET`                                           | Required in production unless `ALLOW_EPHEMERAL_SESSION=true`.                                              |
| `ALLOW_EPHEMERAL_SESSION`                                  | Allows an ephemeral session secret in production (logs a warning; not recommended).                        |
| `OAUTH_REDIRECT_URI`, `OAUTH_SUCCESS_URL`, `DASHBOARD_URL` | OAuth and dashboard URLs.                                                                                  |
| `OAUTH_REQUIRE_STATE`                                      | Enforce OAuth `state` verification (default `true` in production, `false` in development).                 |
| `INVITE_PERMISSIONS`                                       | Permissions integer used for invite links (default `8`).                                                   |

### CORS and CSRF policy

- `API_CORS_ORIGIN` is parsed into a normalized allowlist (`*` allows any origin only outside production). `OPTIONS` preflight requests return `204` when the origin is allowed and `403` otherwise.
- Mutations authenticated with the `redbot_session` cookie require an `Origin` (or `Referer`) belonging to the allowlist or matching the request host; otherwise the API responds `403 Forbidden origin`. In `NODE_ENV=production`, cookie-authenticated mutations missing both `Origin` and `Referer` are also rejected with `403 Forbidden origin`. Bearer-token server-to-server calls are not affected.
- Cookies set by OAuth use `HttpOnly`, `SameSite=Lax`, `Secure` and `Priority=High`.
- The Cloudflare Worker in `RedBot-web` forwards `Origin`, `Referer` and `X-Request-Id` to the API; deploy both sides together.

---

## Project structure

```text
RedBot/
├── src/
│   ├── index.js                # entrypoint
│   ├── config.js               # env validation, intents, colors & command IDs
│   ├── database.js             # mongoose schemas (guilds, moderation, tickets, automation, feeds, community)
│   ├── runtime.js              # JSON/pretty logger with redaction, lifecycle, pagination & action card helpers
│   ├── adapter.js              # prefix -> slash argument adapter & snapshot readers
│   ├── guild.js                # guild config cache, prefix, lang, bot color, logs & AFK
│   ├── i18n.js                 # facade for src/i18n/index.js
│   ├── i18n/                   # ES/EN localization modules
│   │   ├── index.js            # public runtime + hooks surface
│   │   ├── strings.js          # STRINGS dictionaries and constants
│   │   ├── exact.js            # EXACT_ES_TO_EN dictionary
│   │   ├── patterns.js         # PATTERN_ES_TO_EN regex rules and mod-action mapper
│   │   ├── runtime.js          # language context, t() and payload translation entrypoints
│   │   ├── hooks.js            # interaction, embed and modal hooks
│   │   ├── commands.js         # command description, choice and menu-name dictionaries
│   │   └── internal.js         # dictionary accessors for verify and tests
│   ├── moderation.js           # warns, ModCase history, durations & persistent tempban scheduler
│   ├── moderationExtra.js      # extended automod & Drama Watcher
│   ├── automodAi.js            # natural-language native Discord AutoMod & incident actions
│   ├── channelsExtra.js        # autopurge, sticky messages, temp channels, voice links & voice status
│   ├── tickets.js              # ticket setup, panels, pre-open forms, transcripts & controls
│   ├── reactionRoles.js        # reaction/button/select role panels & temporary roles
│   ├── automation.js           # custom commands, timers & automation rules
│   ├── tagscript.js            # TagScript variable & embed template engine
│   ├── feeds.js                # YouTube, Twitch, Kick, TikTok & Reddit social alerts
│   ├── community.js            # welcome/goodbye cards, birthdays & invite tracking
│   ├── welcomeCard.js          # PNG welcome/goodbye card renderer (@napi-rs/canvas)
│   ├── panels.js               # interactive /server setup panel
│   ├── contextMenus.js         # user/message context menus & mod dossier
│   ├── reminders.js            # persistent reminder scheduler & DM delivery
│   ├── history.js              # avatar/banner/logo change history
│   ├── snipe.js                # recent deleted message buffer
│   ├── ai.js                   # Gemini/Gemma fallback chain, circuit breaker, search & scoped memory
│   ├── downloader.js           # universal video metadata extraction & chunked downloads
│   ├── security.js             # anti-SSRF URL validation, public fetch & bounded body reader
│   ├── shared/
│   │   ├── ui.js               # shared V2 cards, paginators & collapsible fallback helper
│   │   ├── permissions.js      # hierarchy checks, permission helpers & ticket staff detection
│   │   └── utils.js            # timers, emoji validation & media helpers
│   └── api/
│       ├── index.js            # HTTP server bootstrap, request IDs & rate-limit pruning
│       ├── context.js          # shared stores & auth helpers
│       ├── http.js             # CORS allowlist, CSRF origin checks, JSON & response utilities
│       ├── session.js          # dashboard sessions & live guild permission revalidation
│       ├── oauth.js            # Discord OAuth2 flows (Priority=High cookies)
│       ├── publicRoutes.js     # /, /stats, /commands, /bot, /health
│       ├── dashboard.js        # facade for dashboard/index.js
│       ├── dashboard/          # guild dashboard configuration API modules
│       │   ├── index.js        # router and validation exports
│       │   ├── helpers.js      # shared body parsing, permission and guild helpers
│       │   ├── constants.js    # shared constants
│       │   ├── serializers.js  # response serializers
│       │   ├── general.js      # general guild settings
│       │   ├── welcomes.js     # welcome/goodbye configuration
│       │   ├── reactionRoles.js# reaction role panel configuration
│       │   ├── embeds.js       # embed template configuration
│       │   ├── customBot.js    # bot profile customization
│       │   ├── customCommands.js # custom command management
│       │   ├── feeds.js        # social feed configuration
│       │   ├── timers.js       # automation timers
│       │   └── stickies.js     # sticky message configuration
│       ├── tickets.js          # tickets dashboard API
│       └── download.js         # universal web downloader API
│
├── commands/
│   ├── slash/                  # 12 slash groups: ai, auto, channel, community, feeds, help, mod, role, server, tickets, user, util
│   ├── prefixed/catalog.js     # prefixed commands delegating through adapter.js
│   └── interactions/           # persistent routers (including bulkRoleCancel), context menus & autocomplete handlers
│
├── events/                     # gateway event handlers loaded at startup
│
├── test/                       # node:test unit suites & frozen baseline fixtures
│   ├── bulk.test.js
│   ├── health.test.js
│   ├── i18n.test.js
│   ├── logger.test.js
│   ├── permissions.test.js
│   ├── security.test.js
│   └── fixtures/baselines/     # frozen 397385c and 2d06da3 snapshots
│
├── scripts/
│   ├── dev.js                  # watch-mode dev launcher with signal forwarding
│   ├── verify.js               # syntax, counts, i18n, schedulers, cache, V2, B2, adapter & API verification
│   ├── test-b2.js              # moderation/ticket/error regression tests
│   ├── test-adapter.js         # prefix/slash mapping parity tests
│   └── test-api.js             # HTTP API contract, security & health tests
│
├── docs/
│   ├── BUGS.md                 # consolidated B2/B3 status
│   └── archive/                # archived BUGS-B2.md and BUGS-B3.md
│
├── .github/workflows/ci.yml    # Node 20/22/24 CI
├── eslint.config.js            # ESLint flat config
├── .prettierrc.json            # Prettier config
├── .prettierignore             # Prettier ignores (baseline fixtures, archives, patterns.js)
├── CHANGELOG.md                # release history
├── .env.example                # environment variables template
└── package.json
```

---

## Adding a new slash command

1. Create (or extend) a file in `commands/slash/` using the Gralonium `CommandBuilder` / `GroupBuilder` structure.
2. Add a prefixed entry in `commands/prefixed/catalog.js` (and `PREFIXED_TO_SLASH_MAP` in `src/adapter.js` only when names differ or are ambiguous), then register it in `commands/slash/help.js`.
3. Add English translations for descriptions, choices, and user-facing Spanish strings in the relevant `src/i18n/` module (`commands.js` for descriptions/choices, `exact.js` for exact UI strings, `patterns.js` for dynamic messages).
4. Run `npm test` and `npm run lint` to confirm syntax, parity, localization, and tests.

---

## Contributing

Pull requests are welcome. Please keep changes focused and follow the existing module structure. Run `npm run format:check` and `npm run lint` before opening a PR.
