# RedBot `v0.5.0`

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

## Project structure

```text
RedBot/
├── src/
│   ├── index.js                # entrypoint
│   ├── config.js               # env validation, intents, colors & command IDs
│   ├── database.js             # mongoose schemas (guilds, moderation, tickets, automation, feeds, community)
│   ├── runtime.js              # logger, lifecycle, pagination & action card helpers
│   ├── adapter.js              # prefix -> slash argument adapter & snapshot readers
│   ├── guild.js                # guild config cache, prefix, lang, bot color, logs & AFK
│   ├── i18n.js                 # ES/EN localization, accent theming & V2/modal hooks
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
│   │   └── utils.js            # timers, role hierarchy, emoji validation & media helpers
│   └── api/
│       ├── index.js            # HTTP server bootstrap & rate-limit pruning
│       ├── context.js          # shared stores & auth helpers
│       ├── http.js             # CORS, JSON & response utilities
│       ├── session.js          # dashboard sessions & live guild permission revalidation
│       ├── oauth.js            # Discord OAuth2 flows
│       ├── publicRoutes.js     # /, /stats, /commands, /bot, /health
│       ├── dashboard.js        # guild dashboard configuration API
│       ├── tickets.js          # tickets dashboard API
│       └── download.js         # universal web downloader API
│
├── commands/
│   ├── slash/                  # 12 slash groups: ai, auto, channel, community, feeds, help, mod, role, server, tickets, user, util
│   ├── prefixed/catalog.js     # prefixed commands delegating through adapter.js
│   └── interactions/           # persistent routers, context menus & autocomplete handlers
│
├── events/                     # gateway event handlers loaded at startup
│
├── scripts/
│   ├── dev.js                  # dev launcher
│   ├── verify.js               # syntax, counts, i18n, schedulers, cache, V2, B2, adapter & API verification
│   ├── test-b2.js              # moderation/ticket/error regression tests
│   ├── test-adapter.js         # prefix/slash mapping parity tests
│   └── test-api.js             # HTTP API contract & security tests
│
├── .env.example                # environment variables template
└── package.json
```

---

## Adding a new slash command

1. Create (or extend) a file in `commands/slash/` using the Gralonium `CommandBuilder` / `GroupBuilder` structure.
2. Add a prefixed entry in `commands/prefixed/catalog.js` (and `PREFIXED_TO_SLASH_MAP` in `src/adapter.js` only when names differ or are ambiguous), then register it in `commands/slash/help.js`.
3. Add English translations for descriptions, choices, and user-facing Spanish strings in `src/i18n.js` (`COMMAND_DESCRIPTION_ES_TO_EN`, `CHOICE_NAME_ES_TO_EN`, `EXACT_ES_TO_EN`).
4. Run `node scripts/verify.js` to confirm syntax, parity, localization, and tests.

---

## Contributing

Pull requests are welcome. Please keep changes focused and follow the existing module structure.
