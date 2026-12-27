const {
  CommandBuilder,
  GroupBuilder,
  ParamsBuilder,
  ComponentsV2Builder,
  MessageFlags,
  V2Text,
  V2View,
} = require("gralonium");
const {
  Logger,
  noGuildReply,
  formatPermissionName: formatPermName,
  handleCommandError,
  createListPaginator,
  formatSortedRoles,
  formatRoleColorInfo,
  fetchComputedChannelPermissions,
} = require("../../src/runtime");
const {
  buildImageCard,
  buildListCard,
  canUseCollapsible,
  sendWithCollapsibleFallback,
  slicePage,
} = require("../../src/shared/ui");
const { checkTargetChannelAccess } = require("../../src/shared/utils");
const { resolveMemberFlexible: resolveMember } = require("../../src/adapter");
const { RED, DARK, BADGE_NAMES, USER_APP_CONFIG } = require("../../src/config");
const { recordImageIfNew, replyWithImageHistory } = require("../../src/history");

const PAGE_SIZE = 15;

const log = new Logger("CMD_USER");

function formatUserBadges(user) {
  const flags = user?.flags?.toArray() ?? [];
  if (!flags.length) return "Sin insignias";
  return flags.map((f) => `\`${BADGE_NAMES[f] ?? f}\``).join(", ");
}

function cleanDecoLabel(raw, fallback) {
  if (!raw || typeof raw !== "string" || /^\d{15,22}$/.test(raw)) return fallback;
  const cleaned = raw
    .replace(/^collectibles[/_.-]*/i, "")
    .replace(/^nameplates[/_.-]*/i, "")
    .replace(/[/_-]+/g, " ")
    .trim();
  if (!cleaned || /^\d+$/.test(cleaned)) return fallback;
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function isGuildMember(obj) {
  return Boolean(obj && typeof obj === "object" && obj.roles?.cache && obj.user);
}

async function resolveUser(ctx, input) {
  const invoker = ctx.user;
  if (!input) return invoker ?? null;
  if (typeof input === "object") return input.user ?? input;
  const match = String(input)
    .trim()
    .match(/^(?:<@!?)?(\d{17,20})>?$/);
  const client = ctx.bot ?? ctx.data?.client;
  if (match && client?.users) return client.users.fetch(match[1]).catch(() => null);
  return null;
}

async function resolveUserAndMember(ctx, input, { forceFetch = false } = {}) {
  if (!ctx.guild) {
    const baseUser = await resolveUser(ctx, input);
    if (!baseUser) return null;
    const user = forceFetch ? await baseUser.fetch(true).catch(() => baseUser) : baseUser;
    return { user, member: null };
  }
  const resolved = await resolveMember(ctx, input);
  if (!resolved) return null;
  if (isGuildMember(resolved)) {
    const user = forceFetch ? await resolved.user.fetch(true).catch(() => resolved.user) : resolved.user;
    const member = forceFetch ? await resolved.fetch(true).catch(() => resolved) : resolved;
    return { user, member };
  }
  const user = forceFetch ? await resolved.fetch(true).catch(() => resolved) : resolved;
  return { user, member: null };
}

function getMemberColor(member, fallback = DARK) {
  return member?.displayColor ? `#${member.displayColor.toString(16).padStart(6, "0")}` : fallback;
}

function buildRolesCard(member, user, roles, pageIndex, totalPages, { controls = null } = {}) {
  const start = pageIndex * PAGE_SIZE;
  return buildListCard({
    title: user.username,
    subtitle: "Roles del usuario",
    lines: roles.map((r, i) => `${start + i + 1}. ${r}`),
    footer: totalPages > 1 ? `Página ${pageIndex + 1}/${totalPages}` : null,
    thumbnail: user.displayAvatarURL({ size: 256 }),
    color: getMemberColor(member, DARK),
    controls,
  });
}

function buildPermsCard(
  user,
  perms,
  pageIndex,
  totalPages,
  color,
  { controls = null, subtitle = null, extraFooter = null } = {}
) {
  const pageFooter = totalPages > 1 ? `Página ${pageIndex + 1}/${totalPages}` : null;
  const footer = [pageFooter, extraFooter].filter(Boolean).join(" · ") || null;
  return buildListCard({
    title: `Permisos de ${user.username}`,
    subtitle,
    lines: perms,
    footer,
    thumbnail: user.displayAvatarURL({ size: 256 }),
    color: color || DARK,
    controls,
  });
}

function buildUserImageCard(user, { title, imageUrl, color, historyButtonId = null } = {}) {
  return buildImageCard({
    title,
    subtitle: user.username,
    imageUrl,
    color,
    historyButtonId,
  });
}

async function sendImageSwitcher(
  ctx,
  {
    invoker,
    user,
    color,
    hasDistinct,
    initialType = "server",
    serverUrl,
    globalUrl,
    singleTitle,
    serverTitle,
    globalTitle,
    placeholder,
    options,
    historyTarget = null,
  }
) {
  if (!hasDistinct && !historyTarget) {
    return ctx.send(buildUserImageCard(user, { title: singleTitle, imageUrl: serverUrl || globalUrl, color }));
  }

  const renderImage = ({ state, view, isEnded }) => {
    const isServer = state.type === "server";
    const imageUrl = hasDistinct ? (isServer ? serverUrl : globalUrl) : serverUrl || globalUrl;
    const title = hasDistinct ? (isServer ? serverTitle : globalTitle) : singleTitle;
    const builder = buildUserImageCard(user, {
      title,
      imageUrl,
      color,
      historyButtonId: !isEnded && historyTarget ? view.id("history") : null,
    });
    if (!isEnded && hasDistinct) {
      builder.addSpacer("small").addSelectMenu({
        customId: view.id("select"),
        placeholder,
        options,
      });
    }
    return builder;
  };

  const view = new V2View({
    authorId: invoker.id,
    timeout: 60_000,
    thirdPartyMode: "ephemeral-view",
    onEnd: "static",
    state: { type: initialType },
    render: renderImage,
    renderStatic: (args) => renderImage({ ...args, isEnded: true }),
    actions: {
      select: ({ values, setState }) => {
        if (!values[0]) return false;
        setState({ type: values[0] });
      },
      history: async ({ interaction, state }) => {
        if (!historyTarget) return false;
        const target = historyTarget(state.type);
        if (!target) return false;
        await replyWithImageHistory(interaction, { ...target, color });
        return false;
      },
    },
  });

  await view.send(ctx);
}

async function sendMemberListCommand(ctx, { logName, getItems, emptyMessage, render }) {
  await ctx.defer();
  try {
    if (!ctx.guild) return noGuildReply(ctx);
    const input = ctx.get("usuario") ?? null;
    const invoker = ctx.user ?? ctx.member?.user;
    const member = await resolveMember(ctx, input);
    if (!isGuildMember(member)) return ctx.send("No pude encontrar al usuario en el servidor");

    const items = getItems(member);
    if (!items.length) return ctx.send(emptyMessage);

    const paginator = createListPaginator({
      items,
      perPage: PAGE_SIZE,
      ownerId: invoker.id,
      timeout: 2 * 60_000,
      render: ({ items: pageItems, pageIndex, totalPages, controls }) =>
        render({ member, pageItems, pageIndex, totalPages, controls }),
    });

    await paginator.send(ctx);
  } catch (err) {
    log.error(`Error en ${logName}`, { err: err?.message ?? String(err) });
    return handleCommandError(ctx, err);
  }
}

function buildUserInfoCard({ user, member = null, color = RED, useCollapsible = canUseCollapsible() } = {}) {
  const createdTs = Math.floor(user.createdTimestamp / 1000);
  const insignias = formatUserBadges(user);
  const roleColorInfo = member?.roles?.color ? formatRoleColorInfo(member.roles.color) : null;
  const colorDisplay = roleColorInfo?.hasColor ? roleColorInfo.display : color;
  const generalRows = [
    ["ID", V2Text.code(user.id)],
    member ? ["Color del rol", V2Text.code(colorDisplay)] : null,
    ["Insignias", insignias],
    ["Cuenta creada", `<t:${createdTs}:F> (<t:${createdTs}:R>)`],
  ];

  const builder = new ComponentsV2Builder({ color }).addSection(
    [V2Text.heading(user.username, 3, 100), V2Text.sectionBlock("General", generalRows)],
    { thumbnail: user.displayAvatarURL({ size: 1024 }) }
  );

  if (member) {
    const joinedTs = member.joinedTimestamp ? Math.floor(member.joinedTimestamp / 1000) : null;
    const isMuted = Boolean(
      member.communicationDisabledUntilTimestamp && member.communicationDisabledUntilTimestamp > Date.now()
    );
    const clientStatus = member.presence?.clientStatus;
    const deviceLabels = [];
    if (clientStatus?.desktop) deviceLabels.push("Escritorio");
    if (clientStatus?.mobile) deviceLabels.push("Móvil");
    if (clientStatus?.web) deviceLabels.push("Web");
    if (clientStatus?.vr) deviceLabels.push("VR");
    let voiceValue = null;
    if (member.voice?.channelId) {
      const voiceFlags = [];
      if (member.voice.serverMute) voiceFlags.push("Muteado por servidor");
      if (member.voice.serverDeaf) voiceFlags.push("Ensordecido por servidor");
      voiceValue = `<#${member.voice.channelId}>${voiceFlags.length ? ` (${voiceFlags.join(", ")})` : ""}`;
    }
    builder.addSectionBlock(
      "Servidor",
      [
        ["Apodo", member.nickname ?? "Sin apodo"],
        ["Ingreso", joinedTs ? `<t:${joinedTs}:F> (<t:${joinedTs}:R>)` : "No disponible"],
        deviceLabels.length ? ["Dispositivos", deviceLabels.join(", ")] : null,
        voiceValue ? ["Voz", voiceValue] : null,
        isMuted ? ["Silenciado hasta", `<t:${Math.floor(member.communicationDisabledUntilTimestamp / 1000)}:R>`] : null,
      ],
      { separator: true }
    );
  }

  const extendedFields = buildExtendedFields(member, user);
  if (extendedFields.length > 0 && useCollapsible) {
    builder.addCollapsible((c) => {
      for (const field of extendedFields) {
        c.addItem(field.name, field.value, { expanded: false });
      }
    });
  } else {
    for (const field of extendedFields) {
      builder.addSeparator("small").addText(`**${field.name}**\n${field.value}`);
    }
  }

  return builder;
}

function addNavSelect(builder, customId, includeInfo, options) {
  const opts = includeInfo
    ? [{ label: "Info", value: "info", description: "Información del usuario" }, ...options]
    : options;
  return builder.addSpacer("small").addSelectMenu({
    customId,
    placeholder: "Navegar...",
    options: opts,
  });
}

function buildExtendedFields(member, user) {
  const fields = [];

  const pg = user.primaryGuild;
  if (pg?.tag) {
    const badgeURL = user.guildTagBadgeURL?.({ size: 4096 }) ?? null;
    fields.push({
      name: "Tag de servidor",
      value:
        `> **Etiqueta:** \`${pg.tag}\`\n` +
        `> **ID del servidor:** \`${pg.identityGuildId ?? "N/A"}\`\n` +
        `> **Insignia:** ${badgeURL ? `[Ver insignia](${badgeURL})` : "Sin insignia"}`,
    });
  }

  const activeDecData = member?.avatarDecorationData ?? user.avatarDecorationData ?? null;
  const avatarDecURL = member
    ? (member.displayAvatarDecorationURL?.({ size: 4096 }) ?? user.avatarDecorationURL?.({ size: 4096 }))
    : user.avatarDecorationURL?.({ size: 4096 });
  const nameplate = member?.collectibles?.nameplate ?? user.collectibles?.nameplate ?? null;

  const decoLines = [];
  if (activeDecData || avatarDecURL) {
    const decLink = avatarDecURL ? `[Ver decoración](${avatarDecURL})` : "Activa";
    const shopLink = activeDecData?.skuId
      ? ` • [Tienda](https://discord.com/shop#itemSkuId=${activeDecData.skuId})`
      : "";
    decoLines.push(`> **Decoración de avatar:** ${decLink}${shopLink}`);
  }
  if (nameplate) {
    const plateName = cleanDecoLabel(nameplate.label || nameplate.palette, "Ver placa");
    const plateLink = nameplate.skuId
      ? `[${plateName}](https://discord.com/shop#itemSkuId=${nameplate.skuId})`
      : plateName;
    decoLines.push(`> **Placa de nombre:** ${plateLink}`);
  }
  if (decoLines.length) {
    fields.push({ name: "Decoraciones", value: decoLines.join("\n") });
  }

  return fields;
}

const data = {
  data: new GroupBuilder({
    name: "user",
    description: "Información, avatar, banner y roles de usuario",
    guildOnly: false,
    as_prefix: false,
    as_slash: true,
    ...USER_APP_CONFIG,
  })
    .addCommand({
      data: new CommandBuilder({ name: "info", description: "Información general de un usuario" }),
      params: new ParamsBuilder().addMember({
        name: "usuario",
        description: "Usuario a consultar (opcional)",
        required: false,
      }),

      async code(ctx) {
        await ctx.defer();
        try {
          const input = ctx.get("usuario") ?? null;
          const invoker = ctx.user ?? ctx.member?.user;
          const guild = ctx.guild;

          const resolvedTarget = await resolveUserAndMember(ctx, input, { forceFetch: true });
          if (!resolvedTarget) return ctx.send("No encontré a ese usuario. Pasa una mención o su ID.");
          const { user, member: fullMember } = resolvedTarget;
          const colorRol = fullMember ? getMemberColor(fullMember, DARK) : RED;

          const hasBanner = Boolean(user.banner || fullMember?.banner);
          const getBannerUrl = () => fullMember?.bannerURL?.({ size: 4096 }) ?? user.bannerURL({ size: 4096 }) ?? null;

          const avatarOpts = { extension: "png", size: 4096 };
          const serverAvatar = fullMember ? fullMember.displayAvatarURL(avatarOpts) : user.displayAvatarURL(avatarOpts);
          const globalAvatar = user.displayAvatarURL(avatarOpts);
          const hasDistinctAvatar = Boolean(fullMember?.avatar && fullMember.avatar !== user.avatar);

          if (user.avatar) recordImageIfNew("avatar", user.id, globalAvatar).catch(() => {});
          if (hasDistinctAvatar && guild?.id) {
            recordImageIfNew("server_avatar", `${guild.id}:${user.id}`, serverAvatar).catch(() => {});
          }
          if (user.banner) {
            const globalBannerUrl = user.bannerURL({ size: 4096 });
            if (globalBannerUrl) recordImageIfNew("banner", user.id, globalBannerUrl).catch(() => {});
          }

          const sortedRoles = fullMember
            ? Array.from(
                fullMember.roles.cache
                  .filter((r) => r.id !== guild.id)
                  .sort((a, b) => b.position - a.position)
                  .values()
              ).map((r) => `<@&${r.id}>`)
            : [];
          const perms = fullMember ? fullMember.permissions.toArray().sort().map(formatPermName) : [];

          const baseOptions = [
            { label: "Avatar", value: "avatar", description: "Avatar del usuario" },
            ...(hasBanner ? [{ label: "Banner", value: "banner", description: "Banner del usuario" }] : []),
            ...(fullMember
              ? [
                  { label: "Roles", value: "roles", description: "Roles del usuario" },
                  { label: "Permisos", value: "permissions", description: "Permisos del usuario" },
                ]
              : []),
          ];

          const getTabItems = (tab) => (tab === "roles" ? sortedRoles : tab === "permissions" ? perms : []);

          const renderView = ({ state, view, isEnded }) => {
            let builder;
            if (state.tab === "avatar") {
              const title = hasDistinctAvatar
                ? state.avType === "server"
                  ? "Avatar del servidor"
                  : "Avatar global"
                : "Avatar";
              const imageUrl = state.avType === "server" ? serverAvatar : globalAvatar;
              builder = buildUserImageCard(user, {
                title,
                imageUrl,
                color: colorRol,
                historyButtonId: !isEnded ? view.id("history") : null,
              });
            } else if (state.tab === "banner") {
              builder = buildUserImageCard(user, {
                title: "Banner",
                imageUrl: getBannerUrl(),
                color: colorRol,
                historyButtonId: !isEnded ? view.id("history") : null,
              });
            } else if (state.tab === "roles" || state.tab === "permissions") {
              const items = getTabItems(state.tab);
              const sliced = slicePage(items, state.pageIndex, PAGE_SIZE);
              const controls =
                !isEnded && sliced.totalPages > 1
                  ? [
                      {
                        label: "◀",
                        customId: view.id("page", "prev"),
                        style: "secondary",
                        disabled: sliced.pageIndex <= 0,
                      },
                      {
                        label: "▶",
                        customId: view.id("page", "next"),
                        style: "secondary",
                        disabled: sliced.pageIndex >= sliced.totalPages - 1,
                      },
                    ]
                  : null;
              builder =
                state.tab === "roles"
                  ? buildRolesCard(fullMember, user, sliced.items, sliced.pageIndex, sliced.totalPages, { controls })
                  : buildPermsCard(user, sliced.items, sliced.pageIndex, sliced.totalPages, colorRol, { controls });
            } else {
              builder = buildUserInfoCard({
                user,
                member: fullMember,
                color: colorRol,
                useCollapsible: Boolean(state.useCollapsible),
              });
            }

            if (!isEnded) {
              addNavSelect(builder, view.id("select"), state.tab !== "info", baseOptions);
              if (state.tab === "avatar" && hasDistinctAvatar) {
                builder.addSpacer("small").addSelectMenu({
                  customId: view.id("avtype"),
                  placeholder: "Tipo de avatar...",
                  options: [
                    { label: "Avatar del Servidor", value: "server", description: "Avatar de servidor" },
                    { label: "Avatar Global", value: "global", description: "Avatar global" },
                  ],
                });
              }
            }

            return builder;
          };

          const userView = new V2View({
            authorId: invoker.id,
            timeout: 5 * 60_000,
            thirdPartyMode: "ephemeral-view",
            onEnd: "static",
            state: { tab: "info", avType: "server", pageIndex: 0, useCollapsible: canUseCollapsible() },
            render: renderView,
            renderStatic: (args) => renderView({ ...args, isEnded: true }),
            actions: {
              select: async ({ values, interaction, setState }) => {
                const selected = values[0];
                if (!selected) return false;

                if (selected === "banner" && !getBannerUrl()) {
                  await interaction
                    .reply({
                      content: "Este usuario no tiene ningún banner configurado.",
                      flags: MessageFlags.Ephemeral,
                    })
                    .catch(() => {});
                  return false;
                }
                if (selected === "roles" && !sortedRoles.length) {
                  await interaction
                    .reply({ content: "Este usuario todavía no tiene roles.", flags: MessageFlags.Ephemeral })
                    .catch(() => {});
                  return false;
                }
                if (selected === "permissions" && !perms.length) {
                  await interaction
                    .reply({ content: "Este usuario no tiene permisos", flags: MessageFlags.Ephemeral })
                    .catch(() => {});
                  return false;
                }

                setState({ tab: selected, pageIndex: 0 });
              },
              avtype: ({ values, setState }) => {
                if (!values[0]) return false;
                setState({ avType: values[0] });
              },
              history: async ({ interaction, state }) => {
                if (state.tab === "avatar") {
                  const target =
                    state.avType === "server" && hasDistinctAvatar && guild?.id
                      ? {
                          targetType: "server_avatar",
                          targetId: `${guild.id}:${user.id}`,
                          title: `Historial de avatar (${user.username})`,
                        }
                      : { targetType: "avatar", targetId: user.id, title: `Historial de avatar (${user.username})` };
                  await replyWithImageHistory(interaction, { ...target, color: colorRol });
                  return false;
                }
                if (state.tab === "banner") {
                  await replyWithImageHistory(interaction, {
                    targetType: "banner",
                    targetId: user.id,
                    title: `Historial de banner (${user.username})`,
                    color: colorRol,
                  });
                  return false;
                }
                return false;
              },
              page: ({ parts, state, setState }) => {
                const items = getTabItems(state.tab);
                const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
                const delta = parts[0] === "prev" ? -1 : 1;
                const next = Math.max(0, Math.min(totalPages - 1, state.pageIndex + delta));
                setState({ pageIndex: next });
              },
            },
          });

          await sendWithCollapsibleFallback(
            (useCollapsible) => {
              userView.setState({ useCollapsible });
              return userView.send(ctx);
            },
            ({ useCollapsible }) => useCollapsible
          );
        } catch (err) {
          log.error("Error en user info", { err: err?.message ?? String(err) });
          return handleCommandError(ctx, err);
        }
      },
    })
    .addCommand({
      data: new CommandBuilder({ name: "avatar", description: "Avatar de un usuario en alta resolución" }),
      params: new ParamsBuilder().addMember({
        name: "usuario",
        description: "Usuario a consultar (opcional)",
        required: false,
      }),

      async code(ctx) {
        await ctx.defer();
        try {
          const input = ctx.get("usuario") ?? null;
          const invoker = ctx.user ?? ctx.member?.user;
          const resolvedTarget = await resolveUserAndMember(ctx, input);
          if (!resolvedTarget) return ctx.send("No encontré a ese usuario. Pasa una mención o su ID.");
          const { user, member } = resolvedTarget;

          const avatarOpts = { extension: "png", size: 4096 };
          const serverAvatar = member ? member.displayAvatarURL(avatarOpts) : user.displayAvatarURL(avatarOpts);
          const globalAvatar = user.displayAvatarURL(avatarOpts);
          const hasDistinctAvatar = Boolean(member?.avatar && member.avatar !== user.avatar);

          if (user.avatar) await recordImageIfNew("avatar", user.id, globalAvatar);
          if (hasDistinctAvatar && ctx.guild?.id) {
            await recordImageIfNew("server_avatar", `${ctx.guild.id}:${user.id}`, serverAvatar);
          }

          await sendImageSwitcher(ctx, {
            invoker,
            user,
            color: getMemberColor(member, member ? DARK : RED),
            hasDistinct: hasDistinctAvatar,
            serverUrl: serverAvatar,
            globalUrl: globalAvatar,
            singleTitle: "Avatar",
            serverTitle: "Avatar del servidor",
            globalTitle: "Avatar global",
            placeholder: "Tipo de avatar...",
            options: [
              { label: "Avatar del Servidor", description: "Avatar de servidor", value: "server" },
              { label: "Avatar Global", description: "Avatar global", value: "global" },
            ],
            historyTarget: (type) =>
              type === "server" && hasDistinctAvatar && ctx.guild?.id
                ? {
                    targetType: "server_avatar",
                    targetId: `${ctx.guild.id}:${user.id}`,
                    title: `Historial de avatar (${user.username})`,
                  }
                : { targetType: "avatar", targetId: user.id, title: `Historial de avatar (${user.username})` },
          });
        } catch (err) {
          log.error("Error en user avatar", { err: err?.message ?? String(err) });
          return handleCommandError(ctx, err);
        }
      },
    })
    .addCommand({
      data: new CommandBuilder({ name: "banner", description: "Banner de un usuario en alta resolución" }),
      params: new ParamsBuilder().addMember({
        name: "usuario",
        description: "Usuario a consultar (opcional)",
        required: false,
      }),

      async code(ctx) {
        await ctx.defer();
        try {
          const input = ctx.get("usuario") ?? null;
          const invoker = ctx.user ?? ctx.member?.user;
          const resolvedTarget = await resolveUserAndMember(ctx, input, { forceFetch: true });
          if (!resolvedTarget) return ctx.send("No encontré a ese usuario. Pasa una mención o su ID.");
          const { user, member } = resolvedTarget;

          const serverBannerURL = member?.bannerURL?.({ size: 4096 }) ?? null;
          const globalBannerURL = user.bannerURL({ size: 4096 });
          if (!globalBannerURL && !serverBannerURL) return ctx.send("Este usuario no tiene ningún banner configurado.");

          if (globalBannerURL) {
            await recordImageIfNew("banner", user.id, globalBannerURL);
          }

          await sendImageSwitcher(ctx, {
            invoker,
            user,
            color: getMemberColor(member, member ? DARK : RED),
            hasDistinct: Boolean(serverBannerURL && globalBannerURL && serverBannerURL !== globalBannerURL),
            initialType: serverBannerURL ? "server" : "global",
            serverUrl: serverBannerURL,
            globalUrl: globalBannerURL,
            singleTitle: "Banner",
            serverTitle: "Banner del servidor",
            globalTitle: "Banner global",
            placeholder: "Tipo de banner...",
            options: [
              { label: "Banner del Servidor", description: "Banner de servidor", value: "server" },
              { label: "Banner Global", description: "Banner global", value: "global" },
            ],
            historyTarget: () => ({
              targetType: "banner",
              targetId: user.id,
              title: `Historial de banner (${user.username})`,
            }),
          });
        } catch (err) {
          log.error("Error en user banner", { err: err?.message ?? String(err) });
          return handleCommandError(ctx, err);
        }
      },
    })
    .addCommand({
      data: new CommandBuilder({ name: "roles", description: "Lista de roles de un usuario" }),
      params: new ParamsBuilder().addMember({
        name: "usuario",
        description: "Usuario a consultar (opcional)",
        required: false,
      }),

      code(ctx) {
        return sendMemberListCommand(ctx, {
          logName: "user roles",
          getItems: (member) => formatSortedRoles(member.roles.cache, ctx.guild.id),
          emptyMessage: "Este usuario todavía no tiene roles.",
          render: ({ member, pageItems, pageIndex, totalPages, controls }) =>
            buildRolesCard(member, member.user, pageItems, pageIndex, totalPages, { controls }),
        });
      },
    })
    .addCommand({
      data: new CommandBuilder({
        name: "permissions",
        description: "Lista de permisos de un usuario (en el servidor o en un canal)",
      }),
      params: new ParamsBuilder()
        .addMember({ name: "usuario", description: "Usuario a consultar (opcional)", required: false })
        .addChannel({
          name: "canal",
          description: "Canal específico para ver permisos efectivos (opcional)",
          required: false,
        }),

      async code(ctx) {
        const canal = ctx.get("canal") ?? null;
        if (!canal) {
          return sendMemberListCommand(ctx, {
            logName: "user permissions",
            getItems: (member) => member.permissions.toArray().sort().map(formatPermName),
            emptyMessage: "Este usuario no tiene permisos",
            render: ({ member, pageItems, pageIndex, totalPages, controls }) =>
              buildPermsCard(member.user, pageItems, pageIndex, totalPages, getMemberColor(member, DARK), { controls }),
          });
        }

        await ctx.defer();
        try {
          if (!ctx.guild) return noGuildReply(ctx);
          const accessErr = checkTargetChannelAccess(ctx, canal, [], {
            crossGuildMsg: "No tengo acceso a ese canal",
            permMsg: "No tienes permisos para ver ese canal",
          });
          if (accessErr) return ctx.ephemeral(accessErr);

          const input = ctx.get("usuario") ?? null;
          const invoker = ctx.user ?? ctx.member?.user;
          const member = await resolveMember(ctx, input);
          if (!isGuildMember(member)) return ctx.send("No pude encontrar al usuario en el servidor");

          const computed = await fetchComputedChannelPermissions({
            client: ctx.guild.client,
            channel: canal,
            targetType: "member",
            targetId: member.id,
            fallbackPerms: canal.permissionsFor?.(member) ?? null,
          });

          let items = computed.effectiveList.map(formatPermName);
          let maskedNote = null;
          if (computed.maskedList.length) {
            const preview = computed.maskedList.slice(0, 3).map(formatPermName).join(", ");
            const extra = computed.maskedList.length > 3 ? ` +${computed.maskedList.length - 3}` : "";
            maskedNote = `⚠️ Enmascarados implícitamente (${computed.maskedList.length}): ${preview}${extra}`;
          }

          if (!items.length && !maskedNote) return ctx.send(`Este usuario no tiene permisos en ${canal}`);
          if (!items.length) items = ["*(Sin permisos efectivos en este canal)*"];

          const paginator = createListPaginator({
            items,
            perPage: PAGE_SIZE,
            ownerId: invoker.id,
            timeout: 2 * 60_000,
            render: ({ items: pageItems, pageIndex, totalPages, controls }) =>
              buildPermsCard(member.user, pageItems, pageIndex, totalPages, getMemberColor(member, DARK), {
                controls,
                subtitle: `Canal #${canal.name}`,
                extraFooter: maskedNote,
              }),
          });

          await paginator.send(ctx);
        } catch (err) {
          log.error("Error en user permissions", { err: err?.message ?? String(err) });
          return handleCommandError(ctx, err);
        }
      },
    })
    .addCommand({
      data: new CommandBuilder({
        name: "random",
        description: "Selecciona un miembro aleatorio del servidor",
      }),
      params: new ParamsBuilder().addRole({
        name: "rol",
        description: "Filtrar por rol específico (opcional)",
        required: false,
      }),

      async code(ctx) {
        await ctx.defer();
        try {
          if (!ctx.guild) return noGuildReply(ctx);

          const role = ctx.get("rol") ?? null;
          if (ctx.guild.memberCount !== ctx.guild.members.cache.size) {
            await ctx.guild.members.fetch().catch(() => {});
          }

          let pool = ctx.guild.members.cache;
          if (role) {
            pool = pool.filter((m) => m.roles.cache.has(role.id));
          }

          const humans = pool.filter((m) => !m.user.bot);
          const candidates = humans.size > 0 ? humans : pool;

          if (!candidates.size) {
            return ctx.ephemeral(
              role ? `No hay miembros con el rol ${role}` : "No hay miembros disponibles para elegir aquí."
            );
          }

          const chosen = candidates.random();
          const user = chosen.user;
          const color = getMemberColor(chosen, RED);
          const joinedTs = chosen.joinedTimestamp ? Math.floor(chosen.joinedTimestamp / 1000) : null;

          const card = new ComponentsV2Builder({ color }).addSection(
            [
              V2Text.heading("Usuario al azar", 3),
              V2Text.fields([
                ["Seleccionado", `${chosen} (${V2Text.code(user.username)})`],
                ["ID", V2Text.code(user.id)],
                role ? ["Rol filtrado", `${role}`] : null,
                joinedTs ? ["Ingreso", `<t:${joinedTs}:R>`] : null,
              ]),
            ],
            { thumbnail: chosen.displayAvatarURL({ size: 1024 }) }
          );

          await ctx.send(card);
        } catch (err) {
          log.error("Error en user random", { err: err?.message ?? String(err) });
          return handleCommandError(ctx, err);
        }
      },
    }),
};

module.exports = { data };
