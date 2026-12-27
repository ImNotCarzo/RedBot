const { state } = require("../context");
const { json } = require("../http");
const { authorizeGuildRequest } = require("./helpers");
const { handleGetSnapshot, handlePutGeneral, handlePutAutomod } = require("./general");
const { handlePutWelcomes, handleTestWelcome } = require("./welcomes");
const { handleReactionRolesRoute } = require("./reactionRoles");
const { handleEmbedsRoute } = require("./embeds");
const { handleCustomBotRoute } = require("./customBot");
const { handleCustomCommandsRoute } = require("./customCommands");
const { handleFeedsRoute } = require("./feeds");
const { handleTimersRoute } = require("./timers");
const { handleStickiesRoute } = require("./stickies");

async function handleDashboardRoute(req, res, pathname, preloadedSession = undefined) {
  const m = pathname.match(
    /^\/api\/dashboard\/(\d{17,22})(?:\/(general|welcomes|automod|reaction-roles|embeds|custombot|commands|feeds|timers|stickies)(?:\/([^/]+)(?:\/(publish|send|delete|test))?)?)?$/
  );
  if (!m) return false;

  const guildId = m[1];
  const section = m[2] || "";
  let itemId = null;
  if (m[3]) {
    try {
      itemId = decodeURIComponent(m[3]);
    } catch {
      json(res, 400, { error: "Invalid identifier" });
      return true;
    }
  }
  const action = m[4] || "";
  const guild = state.botClient?.guilds?.cache?.get(guildId) ?? null;

  const auth = await authorizeGuildRequest(req, res, guildId, guild, preloadedSession);
  if (!auth) return true;

  if (!section) {
    if (req.method !== "GET") {
      json(res, 405, { error: "Method not allowed" });
      return true;
    }
    await handleGetSnapshot(res, guild);
    return true;
  }

  if (section === "general") {
    if (req.method !== "PUT" && req.method !== "POST") {
      json(res, 405, { error: "Method not allowed" });
      return true;
    }
    await handlePutGeneral(req, res, guild);
    return true;
  }

  if (section === "welcomes") {
    if (itemId === "test") {
      if (req.method !== "POST") {
        json(res, 405, { error: "Method not allowed" });
        return true;
      }
      await handleTestWelcome(req, res, guild, auth.session);
      return true;
    }
    if (itemId) {
      json(res, 404, { error: "Not found" });
      return true;
    }
    if (req.method !== "PUT" && req.method !== "POST") {
      json(res, 405, { error: "Method not allowed" });
      return true;
    }
    await handlePutWelcomes(req, res, guild, auth.session);
    return true;
  }

  if (section === "automod") {
    if (req.method !== "PUT" && req.method !== "POST") {
      json(res, 405, { error: "Method not allowed" });
      return true;
    }
    await handlePutAutomod(req, res, guild);
    return true;
  }

  if (section === "reaction-roles") {
    await handleReactionRolesRoute(req, res, guild, auth.session, itemId, action);
    return true;
  }

  if (section === "embeds") {
    await handleEmbedsRoute(req, res, guild, itemId, action);
    return true;
  }

  if (section === "custombot") {
    await handleCustomBotRoute(req, res, guild, auth.session, itemId);
    return true;
  }

  if (section === "commands") {
    await handleCustomCommandsRoute(req, res, guild, auth.session, itemId, action);
    return true;
  }

  if (section === "feeds") {
    await handleFeedsRoute(req, res, guild, itemId, action);
    return true;
  }

  if (section === "timers") {
    await handleTimersRoute(req, res, guild, itemId, action);
    return true;
  }

  if (section === "stickies") {
    await handleStickiesRoute(req, res, guild, itemId, action);
    return true;
  }

  return false;
}

const { validateDashboardRole } = require("./helpers");

module.exports = {
  handleDashboardRoute,
  validateDashboardRole,
};
