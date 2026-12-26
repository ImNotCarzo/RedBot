const { PermissionFlagsBits } = require("discord.js");
const { ComponentsV2Builder, V2Text, createPersistentRouter } = require("gralonium");
const { GREEN, RED } = require("../../src/config");
const { getLang, getBotColorInt } = require("../../src/guild");
const { runWithGuildContext } = require("../../src/i18n");
const { replyInteractionEphemeral } = require("../../src/shared/ui");

function buildPollControlCard({ question, channelId, messageId, ownerId, body = null, ended = false, lang = "es" }) {
  const isEn = lang === "en";
  const b = new ComponentsV2Builder({ color: ended ? GREEN : RED });
  b._i18nLang = lang;
  b.addText(
    `${V2Text.heading(isEn ? "Poll control" : "Control de encuesta", 3)}\n` +
    `${V2Text.subtext(V2Text.clip(question || (isEn ? "Poll" : "Encuesta"), 90))}`
  );
  if (body) b.addSeparator("small").addText(V2Text.clip(body, 2500));
  if (!ended && channelId && messageId && ownerId) {
    b.addSpacer("small").addButtonsRow([
      {
        customId: `pollctl:voters:${channelId}:${messageId}:${ownerId}`,
        emoji: "📊",
        label: isEn ? "View voters" : "Ver votantes",
        style: "secondary",
      },
      {
        customId: `pollctl:end:${channelId}:${messageId}:${ownerId}`,
        emoji: "⏹️",
        label: isEn ? "End poll" : "Finalizar encuesta",
        style: "danger",
      },
    ]);
  }
  return b;
}

async function resolvePollContext(ctx, handler) {
  const { interaction, guild, args } = ctx;
  const [lang, accentColor] = await Promise.all([
    getLang(guild.id).catch(() => "es"),
    getBotColorInt(guild.id).catch(() => null),
  ]);
  return runWithGuildContext({ lang, accentColor }, async () => {
    const isEn = lang === "en";
    const isOwner = interaction.user?.id === args.ownerId;
    const isMod = Boolean(interaction.memberPermissions?.has?.(PermissionFlagsBits.ManageMessages));
    if (!isOwner && !isMod) {
      return replyInteractionEphemeral(
        interaction,
        isEn ? "Only the poll creator or a moderator can use these controls." : "Solo quien creó la encuesta o un moderador puede usar estos controles."
      );
    }

    const ch =
      guild.channels.cache.get(args.channelId) ??
      (await guild.channels.fetch(args.channelId).catch(() => null));
    const pollMsg = ch?.isTextBased?.()
      ? await ch.messages.fetch(args.messageId).catch(() => null)
      : null;

    if (!pollMsg?.poll) {
      return replyInteractionEphemeral(
        interaction,
        isEn ? "Could not fetch this poll (it may have been deleted)." : "No pude consultar esta encuesta (puede haber sido borrada)."
      );
    }

    return handler({ interaction, pollMsg, args, lang, isEn });
  });
}

const pollRouter = createPersistentRouter("pollctl", {
  guildOnly: true,
  inFlight: "action",
  inFlightSilent: true,
});

pollRouter.on(
  "voters",
  { schema: ["channelId:snowflake", "messageId:snowflake", "ownerId:snowflake"] },
  (ctx) =>
    resolvePollContext(ctx, async ({ interaction, pollMsg, args, lang, isEn }) => {
      const answers = [...pollMsg.poll.answers.values()];
      const summaryLines = await Promise.all(
        answers.map(async (ans) => {
          const votersCol = await ans.voters.fetch({ limit: 25 }).catch(() => null);
          const votersList = votersCol?.size
            ? [...votersCol.values()].slice(0, 12).map((u) => `<@${u.id}>`).join(", ") +
              (votersCol.size > 12 ? ` +${votersCol.size - 12}` : "")
            : isEn ? "*No votes*" : "*Sin votos*";
          return `• **${V2Text.clip(ans.text, 55)}** (\`${ans.voteCount ?? 0}\`): ${votersList}`;
        })
      );
      const card = buildPollControlCard({
        question: pollMsg.poll.question?.text,
        channelId: args.channelId,
        messageId: args.messageId,
        ownerId: args.ownerId,
        body: summaryLines.join("\n"),
        ended: Boolean(pollMsg.poll.resultsFinalized),
        lang,
      });
      return interaction.update(card.toPayload({ ephemeral: true })).catch(() => {});
    })
);

pollRouter.on(
  "end",
  { schema: ["channelId:snowflake", "messageId:snowflake", "ownerId:snowflake"] },
  (ctx) =>
    resolvePollContext(ctx, async ({ interaction, pollMsg, args, lang, isEn }) => {
      if (!pollMsg.poll.resultsFinalized) {
        await pollMsg.poll.end().catch(() => {});
      }
      const card = buildPollControlCard({
        question: pollMsg.poll.question?.text,
        channelId: args.channelId,
        messageId: args.messageId,
        ownerId: args.ownerId,
        body: isEn ? "Poll ended manually." : "Encuesta finalizada manualmente.",
        ended: true,
        lang,
      });
      return interaction.update(card.toPayload({ ephemeral: true })).catch(() => {});
    })
);

pollRouter.code = (bot, interaction) => pollRouter.handle(interaction, bot);

module.exports = { data: pollRouter, buildPollControlCard };
