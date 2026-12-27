const { InteractionBuilder, Interactions } = require("gralonium");
const { AutoRule, AutoTimer, CustomCommand, EmbedTemplate } = require("../../src/database");
const { formatDuration } = require("../../src/moderation");
const { isDbReady } = require("../../src/shared/utils");

const data = {
  data: new InteractionBuilder({
    name: "auto",
    type: Interactions.Autocomplete,
  }),

  async code(interaction) {
    if (!interaction?.guildId || !isDbReady()) {
      await interaction.respond([]).catch(() => {});
      return;
    }

    const guildId = interaction.guildId;
    const sub = interaction.options?.getSubcommand?.(false);
    const focused = interaction.options?.getFocused?.(true);
    const fieldName = focused?.name;
    const query = String(focused?.value ?? "")
      .trim()
      .toLowerCase();

    const results = [];
    try {
      if (sub === "cmdremove" && fieldName === "disparador") {
        const list = await CustomCommand.find({ guildId }).select("trigger response").limit(50).lean();
        for (const item of list) {
          const trigger = String(item.trigger ?? "");
          const response = String(item.response ?? "");
          if (!query || trigger.toLowerCase().includes(query) || response.toLowerCase().includes(query)) {
            const snippet = response.replace(/\s+/g, " ").trim().slice(0, 60);
            results.push({
              name: (snippet ? `${trigger} — ${snippet}` : trigger).slice(0, 100),
              value: trigger.slice(0, 100),
            });
          }
          if (results.length >= 25) break;
        }
      } else if (
        ((sub === "embedview" || sub === "embedremove") && fieldName === "nombre") ||
        ((sub === "cmdadd" || sub === "timeradd") && fieldName === "embed")
      ) {
        const list = await EmbedTemplate.find({ guildId }).select("name title").limit(50).lean();
        for (const item of list) {
          const name = String(item.name ?? "");
          const title = String(item.title ?? "")
            .replace(/\s+/g, " ")
            .trim();
          if (!query || name.toLowerCase().includes(query) || title.toLowerCase().includes(query)) {
            results.push({
              name: (title ? `${name} — ${title.slice(0, 60)}` : name).slice(0, 100),
              value: name.slice(0, 100),
            });
          }
          if (results.length >= 25) break;
        }
      } else if (sub === "timerremove" && fieldName === "id") {
        const list = await AutoTimer.find({ guildId })
          .select("timerId intervalMs message templateName")
          .limit(50)
          .lean();
        for (const item of list) {
          const timerId = String(item.timerId ?? "");
          const msg = String(item.message || item.templateName || "")
            .replace(/\s+/g, " ")
            .trim();
          if (!query || timerId.toLowerCase().includes(query) || msg.toLowerCase().includes(query)) {
            const dur = formatDuration(item.intervalMs || 0);
            const snippet = msg ? ` — ${msg.slice(0, 50)}` : "";
            results.push({
              name: `${timerId} (${dur})${snippet}`.slice(0, 100),
              value: timerId.slice(0, 100),
            });
          }
          if (results.length >= 25) break;
        }
      } else if (sub === "ruleremove" && fieldName === "nombre") {
        const list = await AutoRule.find({ guildId }).select("name event").limit(50).lean();
        for (const item of list) {
          const name = String(item.name ?? "");
          const ev = String(item.event ?? "");
          if (!query || name.toLowerCase().includes(query) || ev.toLowerCase().includes(query)) {
            results.push({
              name: `${name} (${ev})`.slice(0, 100),
              value: name.slice(0, 100),
            });
          }
          if (results.length >= 25) break;
        }
      }
    } catch {
      // Silenciar errores transitorios en autocomplete
    }

    await interaction.respond(results).catch(() => {});
  },
};

module.exports = { data };
