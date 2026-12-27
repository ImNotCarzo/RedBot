const { MessageFlags } = require("discord.js");
const {
  ComponentsV2Builder,
  InteractionBuilder,
  Interactions,
  V2ModalBuilder,
  V2Text,
  V2View,
  createPersistentRouter,
} = require("gralonium");
const { RED, GREEN } = require("../../src/config");
const { Ticket } = require("../../src/database");
const { getLang, getBotColorInt } = require("../../src/guild");
const { runWithGuildContext } = require("../../src/i18n");
const { THIRD_PARTY_MESSAGE, replyInteractionEphemeral } = require("../../src/shared/ui");
const { isTicketStaff } = require("../../src/shared/permissions");
const {
  buildTicketControlCard,
  buildTicketOpenFormModal,
  closeTicketChannel,
  generateTicketTranscript,
  getTicketConfig,
  openTicket,
} = require("../../src/tickets");

async function handleOpenTicketInteraction(interaction, categoryKey, lang, formAnswers = null) {
  const isEn = lang === "en";
  await interaction.deferReply({ flags: MessageFlags.Ephemeral }).catch(() => {});
  const res = await openTicket({
    guild: interaction.guild,
    user: interaction.user,
    category: categoryKey || "General",
    formAnswers,
  }).catch(() => ({ error: "perm" }));

  if (res.error === "disabled") {
    return replyInteractionEphemeral(
      interaction,
      isEn
        ? "Tickets are disabled in this server. Enable them with `/tickets setup`."
        : "Los tickets están desactivados en este servidor. Actívalos con `/tickets setup`."
    );
  }
  if (res.error === "already_open") {
    return replyInteractionEphemeral(
      interaction,
      isEn
        ? `You already have an open ticket in <#${res.channelId}>.`
        : `Ya tienes un ticket abierto en <#${res.channelId}>.`
    );
  }
  if (!res.ok) {
    return replyInteractionEphemeral(
      interaction,
      isEn
        ? "Could not create the ticket. Check my channel permissions."
        : "No pude crear el ticket. Revisa mis permisos para crear canales."
    );
  }
  return replyInteractionEphemeral(
    interaction,
    isEn ? `Ticket created: <#${res.channel.id}>` : `Ticket creado: <#${res.channel.id}>`
  );
}

async function withTicketContext(ctx, handler) {
  const { interaction, guild } = ctx;
  const [lang, accentColor] = await Promise.all([
    getLang(guild.id).catch(() => "es"),
    getBotColorInt(guild.id).catch(() => null),
  ]);
  return runWithGuildContext({ lang, accentColor }, async () => {
    const isEn = lang === "en";
    const ticket = await Ticket.findOne({ channelId: interaction.channelId, status: "open" })
      .lean()
      .catch(() => null);
    if (!ticket) {
      return replyInteractionEphemeral(
        interaction,
        isEn ? "This is not an open ticket." : "Esto no es un ticket abierto."
      );
    }

    const cfg = await getTicketConfig(guild.id);
    const isStaff = isTicketStaff(
      { member: interaction.member, memberPermissions: interaction.memberPermissions },
      cfg
    );

    return handler({ ctx, interaction, ticket, cfg, isStaff, lang, isEn });
  });
}

async function openTicketWithOptionalForm(interaction, categoryKey, lang) {
  const cfg = await getTicketConfig(interaction.guild.id);
  if (!cfg?.formEnabled) {
    return handleOpenTicketInteraction(interaction, categoryKey, lang);
  }

  const isEn = lang === "en";
  const modalId = `tkt_openform:${Date.now().toString(36)}:${interaction.user.id}`;
  await interaction.showModal(buildTicketOpenFormModal(modalId, cfg, categoryKey || "General", lang));

  const submitted = await interaction
    .awaitModalSubmit({
      time: 3 * 60_000,
      filter: (i) => i.customId === modalId && i.user.id === interaction.user.id,
    })
    .catch(() => null);
  if (!submitted) return null;

  const fields = V2ModalBuilder.extractFields(submitted);
  const rawQuestions = Array.isArray(cfg.formQuestions)
    ? cfg.formQuestions
        .map((q) =>
          String(q ?? "")
            .trim()
            .slice(0, 45)
        )
        .filter(Boolean)
        .slice(0, 3)
    : [];
  const questions = rawQuestions.length
    ? rawQuestions
    : [isEn ? "Describe your request or issue" : "Describe tu consulta o problema"];

  const formAnswers = questions.map((q, idx) => [q, String(fields[`q_${idx}`] ?? "").trim() || "-"]);
  const priorityMap = {
    normal: "Normal",
    high: isEn ? "High" : "Alta",
    urgent: isEn ? "Urgent" : "Urgente",
  };
  if (fields.priority) {
    formAnswers.push([isEn ? "Priority" : "Prioridad", priorityMap[fields.priority] ?? fields.priority]);
  }
  return handleOpenTicketInteraction(submitted, categoryKey, lang, formAnswers);
}

const ticketRouter = createPersistentRouter("tkt", {
  guildOnly: true,
  inFlight: "action",
  inFlightSilent: true,
});

ticketRouter.on("open", { schema: ["category:rest?"] }, async ({ interaction, guild, args }) => {
  const [lang, accentColor] = await Promise.all([
    getLang(guild.id).catch(() => "es"),
    getBotColorInt(guild.id).catch(() => null),
  ]);
  return runWithGuildContext({ lang, accentColor }, () =>
    openTicketWithOptionalForm(interaction, args?.category || "General", lang)
  );
});

ticketRouter.on("adduser", async (ctx) =>
  withTicketContext(ctx, async ({ interaction, isStaff, lang, isEn }) => {
    if (!isStaff) {
      return replyInteractionEphemeral(
        interaction,
        isEn
          ? "Only support staff can add users to tickets."
          : "Solo el equipo de soporte puede añadir usuarios a tickets."
      );
    }

    const addView = new V2View({
      authorId: interaction.user.id,
      timeout: 60_000,
      isEphemeral: true,
      thirdPartyMode: "reject",
      thirdPartyMessage: THIRD_PARTY_MESSAGE,
      onEnd: "static",
      state: { done: null },
      render: ({ view }) => {
        const b = new ComponentsV2Builder({ color: RED })
          .addText(V2Text.heading(isEn ? "Add user to ticket" : "Añadir usuario al ticket", 3))
          .addSpacer("small")
          .addUserSelectMenu({
            customId: view.id("pick"),
            placeholder: isEn ? "Select user(s) to add..." : "Selecciona usuario(s) para añadir...",
            minValues: 1,
            maxValues: 5,
          });
        b._i18nLang = lang;
        return b;
      },
      renderStatic: ({ state }) => {
        const b = ComponentsV2Builder.card({
          description: state.done || (isEn ? "Selection expired." : "Selección expirada."),
          color: state.done ? GREEN : RED,
        });
        b._i18nLang = lang;
        return b;
      },
      actions: {
        pick: async ({ values, setState, view }) => {
          const added = [];
          for (const uid of values.slice(0, 5)) {
            const ok = await interaction.channel?.permissionOverwrites
              ?.edit(
                uid,
                { ViewChannel: true, SendMessages: true, ReadMessageHistory: true },
                { reason: `Ticket adduser by ${interaction.user.tag}` }
              )
              .then(() => true)
              .catch(() => false);
            if (ok) added.push(`<@${uid}>`);
          }
          const summary = added.length
            ? isEn
              ? `Added to ticket: ${added.join(", ")}`
              : `Añadidos al ticket: ${added.join(", ")}`
            : isEn
              ? "Could not add the selected users."
              : "No pude añadir a los usuarios seleccionados.";
          setState({ done: summary });
          view.stop("done");
          if (added.length) {
            await interaction.channel
              ?.send({
                content: summary,
                allowedMentions: { users: values.slice(0, 5) },
              })
              .catch(() => {});
          }
        },
      },
    });
    return interaction
      .reply(addView.toPayload({ ephemeral: true }))
      .then((res) => {
        const msg = res?.resource?.message ?? res;
        if (msg && typeof msg.createMessageComponentCollector === "function") addView.attach(msg);
        return res;
      })
      .catch(() => {});
  })
);

ticketRouter.on("claim", async (ctx) =>
  withTicketContext(ctx, async ({ interaction, ticket, cfg, isStaff, lang, isEn }) => {
    if (!isStaff) {
      return replyInteractionEphemeral(
        interaction,
        isEn ? "Only support staff can claim tickets." : "Solo el equipo de soporte puede reclamar tickets."
      );
    }
    const claimRes = await Ticket.updateOne(
      { channelId: interaction.channelId, status: "open" },
      { $set: { claimedBy: interaction.user.id } }
    ).catch(() => null);
    if (claimRes && claimRes.matchedCount === 0) {
      return replyInteractionEphemeral(
        interaction,
        isEn ? "This is not an open ticket." : "Esto no es un ticket abierto."
      );
    }
    const updatedCard = buildTicketControlCard({
      ticket,
      openerId: ticket.openerId,
      category: ticket.category,
      welcomeMsg: cfg.welcomeMessage,
      claimedById: interaction.user.id,
      lang,
    });
    let updated = false;
    await updatedCard
      .edit(interaction)
      .then(() => {
        updated = true;
      })
      .catch(() => {});
    if (updated) {
      return interaction
        .followUp({
          content: isEn
            ? `Ticket claimed by <@${interaction.user.id}>.`
            : `Ticket reclamado por <@${interaction.user.id}>.`,
        })
        .catch(() => {});
    }
    return interaction
      .reply({
        content: isEn
          ? `Ticket claimed by <@${interaction.user.id}>.`
          : `Ticket reclamado por <@${interaction.user.id}>.`,
      })
      .catch(() => {});
  })
);

ticketRouter.on("transcript", async (ctx) =>
  withTicketContext(ctx, async ({ interaction, ticket, isStaff, isEn }) => {
    if (!isStaff && interaction.user.id !== ticket.openerId) {
      return replyInteractionEphemeral(
        interaction,
        isEn
          ? "You don't have permission to export this transcript."
          : "No tienes permisos para exportar este historial."
      );
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral }).catch(() => {});
    const t = await generateTicketTranscript(interaction.channel, ticket);
    return replyInteractionEphemeral(interaction, {
      content: isEn ? `Transcript generated (${t.count} messages).` : `Transcripción generada (${t.count} mensajes).`,
      files: [t.htmlAttachment, t.txtAttachment],
    });
  })
);

ticketRouter.on("close", async (ctx) =>
  withTicketContext(ctx, async ({ interaction, ticket, isStaff, isEn }) => {
    if (!isStaff && interaction.user.id !== ticket.openerId) {
      return replyInteractionEphemeral(
        interaction,
        isEn ? "You don't have permission to close this ticket." : "No tienes permisos para cerrar este ticket."
      );
    }
    const confirm = ComponentsV2Builder.confirm({
      title: isEn ? "Close ticket?" : "¿Cerrar ticket?",
      message: isEn
        ? "A full transcript (.html y .txt) will be exported before deleting this channel."
        : "Se guardará la transcripción completa (.html y .txt) antes de eliminar este canal.",
      confirmId: "tkt:close_confirm",
      cancelId: "tkt:close_cancel",
      confirmLabel: isEn ? "Confirm" : "Confirmar",
      cancelLabel: isEn ? "Cancel" : "Cancelar",
      cancelStyle: "secondary",
      color: RED,
    });
    return replyInteractionEphemeral(interaction, confirm);
  })
);

ticketRouter.on("close_cancel", async (ctx) =>
  withTicketContext(ctx, async ({ interaction, isEn }) =>
    interaction
      .update(
        ComponentsV2Builder.card({
          description: isEn ? "Ticket closure cancelled." : "Cierre de ticket cancelado.",
          color: GREEN,
        }).toPayload()
      )
      .catch(() => {})
  )
);

ticketRouter.on("close_confirm", async (ctx) =>
  withTicketContext(ctx, async ({ interaction, ticket, isStaff, isEn }) => {
    if (!isStaff && interaction.user.id !== ticket.openerId) {
      return replyInteractionEphemeral(
        interaction,
        isEn ? "You don't have permission to close this ticket." : "No tienes permisos para cerrar este ticket."
      );
    }
    await interaction
      .update(
        ComponentsV2Builder.card({
          description: isEn ? "Saving transcript & closing ticket..." : "Guardando transcripción y cerrando ticket...",
          color: RED,
        }).toPayload()
      )
      .catch(() => {});
    await closeTicketChannel({ channel: interaction.channel, closedByUser: interaction.user });
  })
);

const selectData = {
  data: new InteractionBuilder({
    name: "ticketSelect",
    type: Interactions.StringSelectMenu,
    prefix: "tkt:select",
    description: "Abre tickets desde menú desplegable",
    as_command: false,
  }),
  async code(_bot, interaction) {
    if (!interaction?.guildId || !interaction.guild) return;
    const selectedCategory = interaction.values?.[0] || "General";
    const [lang, accentColor] = await Promise.all([
      getLang(interaction.guildId).catch(() => "es"),
      getBotColorInt(interaction.guildId).catch(() => null),
    ]);

    return runWithGuildContext({ lang, accentColor }, async () => {
      const res = await openTicketWithOptionalForm(interaction, selectedCategory, lang);
      await interaction.message?.edit?.({ components: interaction.message.components }).catch(() => {});
      return res;
    });
  },
};

ticketRouter.code = (bot, interaction) => ticketRouter.handle(interaction, bot);

module.exports = { data: [ticketRouter, selectData] };
