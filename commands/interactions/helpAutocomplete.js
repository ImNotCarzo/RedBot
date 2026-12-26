const { InteractionBuilder, Interactions } = require("gralonium");
const { getCommands } = require("../slash/help");

const data = {
  data: new InteractionBuilder({
    name: "help",
    type: Interactions.Autocomplete,
  }),

  async code(interaction) {
    const focused = interaction.options?.getFocused?.(true);
    if (focused?.name !== "comando") {
      await interaction.respond([]).catch(() => {});
      return;
    }

    const query = String(focused.value ?? "").trim().toLowerCase();
    const groups = getCommands();
    const results = [];

    for (const group of Object.values(groups)) {
      for (const cmd of Object.values(group)) {
        const hay = [cmd.slash, cmd.short, cmd.description, ...(cmd.aliases || [])]
          .join(" ")
          .toLowerCase();
        if (!query || hay.includes(query)) {
          const desc = String(cmd.description || "").slice(0, 60);
          results.push({
            name: `/${cmd.slash} — ${desc}`.slice(0, 100),
            value: cmd.slash,
          });
        }
        if (results.length >= 25) break;
      }
      if (results.length >= 25) break;
    }

    await interaction.respond(results).catch(() => {});
  },
};

module.exports = { data };
