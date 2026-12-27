# Estado de bugs — RedBot

Estado consolidado de los lotes B2 y B3. Los documentos originales están archivados en [`docs/archive/`](archive/).

## Lote B2 — 8/8 resueltos

| # | Bug | Archivo / función | Test que lo cubre |
| --- | --- | --- | --- |
| 1 | Doble desescape de `&amp;` en `decodeHtmlEntities` | `src/shared/utils.js` (`decodeHtmlEntities`) | `scripts/test-b2.js` (`testB2Bug1DecodeHtmlEntities`) |
| 2 | `removewarn` / `clearwarns` no borraban `ModCase` | `src/moderation.js` (`removeWarnById`, `clearWarnsForUser`) | `scripts/test-b2.js` (`testB2Bug2WarnModCaseSync`) |
| 3 | `/auto ruleadd` guardaba menciones sin normalizar | `commands/slash/auto.js` (`ruleadd`), `src/automation.js` (`matchesRuleCondition`, `dispatchAutoRules`) | `scripts/test-b2.js` (`testB2Bug3AutoRuleMentions`) |
| 4 | `sendLog` borraba `Log` ante errores transitorios | `src/guild.js` (`sendLog`) | `scripts/test-b2.js` (`testB2Bug4SendLogTransientErrors`) |
| 5 | `50013`/`50006` atribuidos siempre a `EmbedLinks` | `events/error.js` (`resolveMissingBotPermissions`, `ERROR_RULES`) | `scripts/test-b2.js` (`testB2Bug5ErrorRulesBaselineComparison`) |
| 6 | `roles.cache.has` fallaba con `APIGuildMember` no cacheado | `src/shared/utils.js` (`memberHasRole`) y consumidores | `scripts/test-b2.js` (`testB2Bug6MemberHasRole`) |
| 7 | `ticketActions` `claim` no filtraba por `status: "open"` | `commands/interactions/ticketActions.js` (`claim`) | `scripts/test-b2.js` (`testB2Bug7TicketClaimFilter`) |
| 8 | Expediente Mod no revalidaba jerarquía en el colector | `src/contextMenus.js` (`handleModDossierContext`), `src/moderation.js` (`hierarchyChecks`) | `scripts/test-b2.js` (`testB2Bug8ModDossierHierarchy`) |

## Lote B3 — estado real

| # | Bug | Archivo / función | Estado | Test que lo cubre |
| --- | --- | --- | --- | --- |
| 1 | `canManageGuild` confiaba 24 h en `session.adminGuildIds` | `src/api/session.js`, `src/api/context.js`, `src/api/dashboard.js` | Resuelto | `scripts/test-api.js` (`verifyB3CanManageGuildLive`) |
| 2 | Logout permitido por `GET` | `src/api/oauth.js`, `src/api/index.js` | Resuelto | `scripts/test-api.js` (`verifyB3LogoutPostOnly`) |
| 3 | `deliverReminder` borraba antes de enviar | `src/reminders.js` (`deliverReminder`, `requeueForRetry`) | Resuelto | Sin test dedicado |
| 4 | Éxito falso en `/util remind` sin DB | `commands/slash/util.js` (`remindCommand`) | Resuelto | Sin test dedicado |
| 5 | Parámetros `Boolean` con prefijo convertían `"false"` en `true` | `src/adapter.js` (`parsePrefixedArgsForSlash`) | Resuelto | Sin test dedicado |
| 6 | `/mod unmute` no validaba timeout vencido | `commands/slash/mod.js` (`unmute`) | Resuelto | Sin test dedicado |
| 7 | `/mod unban` no limpiaba menciones | `commands/slash/mod.js` (`unban`) | Resuelto | Sin test dedicado |
| 8 | Logs/tarjetas duplicados en `autoModerationActionExecution` | `events/autoModerationActionExecution.js` (`recentExecutions` dedupe) | Resuelto | Sin test dedicado |
| 9 | `/tickets claim` no filtraba por `status: "open"` | `commands/slash/tickets.js` (`claim`) | Resuelto | Sin test dedicado |
| 10 | `formatSlowmode` truncaba segundos/minutos | `commands/slash/channel.js` (`formatSlowmode`) | Resuelto | Sin test dedicado |
| 11 | `AutopurgeRule` huérfanas al borrar el canal | `src/channelsExtra.js` (`runAutopurgeSweep`) | Resuelto | Sin test dedicado |
| 12 | Mensajes de permisos faltantes con backticks en fallback genérico y `hasBotPerms` opaco | `events/error.js`, `src/i18n.js` (`error.missing_*`) | **Parcial**: se usa `requiredFallback`, pero las plantillas aún envuelven el fallback en backticks y `Plugins.hasBotPerms` sigue opaco | `scripts/test-b2.js` (`testB2Bug5ErrorRulesBaselineComparison`) cubre la regla #5 y el fallback genérico |

## Backlog abierto

- **B3 #12 (resto):** separar una plantilla genérica sin backticks para `error.missing_perm` / `error.missing_bot_perm` / `error.missing_channel_perm` cuando no se conoce el permiso concreto, y valorar envolver `Plugins.hasBotPerms` para inspeccionar permisos declarados por el comando.
- Añadir tests dedicados para B3 #3–#11.
