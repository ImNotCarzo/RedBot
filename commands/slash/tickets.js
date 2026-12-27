const { ChannelType } = require("discord.js");
const { GroupBuilder, CommandBuilder, ParamsBuilder, Plugins, ComponentsV2Builder } = require("gralonium");
const { RED, GREEN } = require("../../src/config");
const { Ticket } = require("../../src/database");
const { getCurrentLang } = require("../../src/i18n");
const { Logger, noGuildReply } = require("../../src/runtime");
const { isTicketStaff } = require("../../src/shared/permissions");
const {
  closeTicketChannel,
  generateTicketTranscript,
  getTicketConfig,
  openTicket,
  parseTicketMenuOptions,
  sendTicketPanelMessage,
  sendTicketSetupPanel,
  updateTicketConfig,
} = require("../../src/tickets");

const log = new Logger("CMD_TICKETS");
const ADMIN_PLUGINS = [Plugins.hasPerms("ManageGuild")];

async function requireTicketContext(
  ctx,
  {
    onlyOpen = true,
    allowOpener = false,
    notTicketMsg = "Esto no es un ticket abierto. Úsalo dentro de uno.",
    noPermMsg = "No tienes permisos para gestionar este ticket",
  } = {}
) {
  const query = onlyOpen ? { channelId: ctx.channel.id, status: "open" } : { channelId: ctx.channel.id };
  const ticket = await Ticket.findOne(query).lean();
  if (!ticket) {
    await ctx.ephemeral(notTicketMsg);
    return null;
  }
  const cfg = await getTicketConfig(ctx.guild.id);
  const allowed = isTicketStaff(ctx, cfg) || (allowOpener && ctx.user.id === ticket.openerId);
  if (!allowed) {
    await ctx.ephemeral(noPermMsg);
    return null;
  }
  return { ticket, cfg };
}

const data = {
  data: new GroupBuilder({
    name: "tickets",
    description: "Sistema de tickets de soporte y transcripciones",
    guildOnly: true,
    as_prefix: false,
    as_slash: true,
  })
    .addCommand({
      data: new CommandBuilder({
        name: "setup",
        description: "Configura categoría, rol de soporte y canal de transcripciones",
      }),
      params: new ParamsBuilder()
        .addChannel({ name: "categoria", description: "Categoría donde se crearán los tickets", required: false })
        .addChannel({ name: "logs", description: "Canal donde guardar transcripciones", required: false })
        .addRole({ name: "rol_soporte", description: "Rol del equipo de soporte", required: false })
        .addString({ name: "mensaje", description: "Mensaje de bienvenida dentro del ticket", required: false }),
      plugins: ADMIN_PLUGINS,
      async code(ctx) {
        if (!ctx.guild) return noGuildReply(ctx);
        const cat = ctx.get("categoria");
        const logs = ctx.get("logs");
        const role = ctx.get("rol_soporte");
        const msg = ctx.get("mensaje");

        const patch = { enabled: true };
        if (cat) {
          if (cat.type !== ChannelType.GuildCategory)
            return ctx.ephemeral("La categoría debe ser un canal de tipo Categoría");
          patch.categoryId = cat.id;
        }
        if (logs) {
          if (!logs.isTextBased?.()) return ctx.ephemeral("El canal de logs debe ser un canal de texto");
          patch.logChannelId = logs.id;
        }
        if (role) {
          if (role.id === ctx.guild.id) return ctx.ephemeral("No puedes seleccionar `@everyone` como rol de soporte");
          patch.supportRoleId = role.id;
        }
        if (msg) patch.welcomeMessage = msg.slice(0, 1500);

        let cfg;
        if (cat || logs || role || msg) {
          cfg = await updateTicketConfig(ctx.guild.id, patch);
        } else {
          cfg = await getTicketConfig(ctx.guild.id);
        }

        await sendTicketSetupPanel(ctx, { initialCfg: cfg });
      },
    })
    .addCommand({
      data: new CommandBuilder({
        name: "panel",
        description: "Envía un panel interactivo para abrir tickets en un canal",
      }),
      params: new ParamsBuilder()
        .addChannel({
          name: "canal",
          description: "Canal donde enviar el panel (opcional, por defecto actual)",
          required: false,
        })
        .addString({ name: "titulo", description: "Título del panel", required: false })
        .addString({ name: "descripcion", description: "Descripción del panel", required: false })
        .addString({ name: "categoria", description: "Etiqueta o motivo del botón (ej: Soporte)", required: false })
        .addString({ name: "boton", description: "Texto del botón o placeholder del menú", required: false })
        .addString({
          name: "opciones",
          description: "Opciones del menú separadas por ; (emoji|Nombre|Subtexto|Detalle)",
          required: false,
        }),
      plugins: [...ADMIN_PLUGINS, Plugins.hasBotPerms("ManageChannels")],
      async code(ctx) {
        if (!ctx.guild) return noGuildReply(ctx);
        const ch = ctx.get("canal") ?? ctx.channel;
        if (!ch?.isTextBased?.()) return ctx.ephemeral("Canal inválido");
        const opcionesRaw = ctx.get("opciones");
        const parsedOptions = parseTicketMenuOptions(opcionesRaw);
        const buttonOrPlaceholder = ctx.get("boton");
        await sendTicketPanelMessage(ch, {
          title: ctx.get("titulo"),
          description: ctx.get("descripcion"),
          category: ctx.get("categoria") || "General",
          buttonLabel: parsedOptions.length ? null : buttonOrPlaceholder,
          placeholder: parsedOptions.length ? buttonOrPlaceholder : null,
          options: parsedOptions.length ? parsedOptions : null,
          lang: getCurrentLang(),
        });
        await updateTicketConfig(ctx.guild.id, {
          enabled: true,
          ...(parsedOptions.length ? { categories: parsedOptions } : {}),
          ...(parsedOptions.length && buttonOrPlaceholder
            ? { panelPlaceholder: String(buttonOrPlaceholder).slice(0, 100) }
            : {}),
        });
        await ctx.ephemeral(`Panel de tickets enviado en ${ch}`);
      },
    })
    .addCommand({
      data: new CommandBuilder({ name: "create", description: "Abre un ticket de soporte" }),
      params: new ParamsBuilder().addString({
        name: "motivo",
        description: "Motivo o categoría (opcional)",
        required: false,
      }),
      plugins: [Plugins.hasBotPerms("ManageChannels")],
      async code(ctx) {
        if (!ctx.guild) return noGuildReply(ctx);
        await ctx.defer({ ephemeral: true });
        const res = await openTicket({ guild: ctx.guild, user: ctx.user, category: ctx.get("motivo") || "General" });
        if (res.error === "disabled")
          return ctx.ephemeral("Los tickets están desactivados en este servidor. Actívalos con `/tickets setup`.");
        if (res.error === "already_open") return ctx.ephemeral(`Ya tienes un ticket abierto en <#${res.channelId}>`);
        if (!res.ok) return ctx.ephemeral("No pude abrir el ticket. Revisa mis permisos en la categoría.");
        await ctx.ephemeral(`Ticket creado en <#${res.channel.id}>`);
      },
    })
    .addCommand({
      data: new CommandBuilder({ name: "close", description: "Cierra el ticket actual y guarda su transcripción" }),
      params: new ParamsBuilder().addString({
        name: "motivo",
        description: "Motivo de cierre (opcional)",
        required: false,
      }),
      async code(ctx) {
        if (!ctx.guild) return noGuildReply(ctx);
        await ctx.defer({ ephemeral: true });
        const found = await requireTicketContext(ctx, {
          allowOpener: true,
          notTicketMsg: "Esto no es un ticket abierto. Úsalo dentro de uno.",
          noPermMsg: "No tienes permisos para cerrar este ticket",
        });
        if (!found) return;
        await ctx.ephemeral("Guardando transcripción y cerrando ticket...");
        await closeTicketChannel({ channel: ctx.channel, closedByUser: ctx.user, reason: ctx.get("motivo") });
      },
    })
    .addCommand({
      data: new CommandBuilder({ name: "add", description: "Añade a un usuario al ticket actual" }),
      params: new ParamsBuilder().addMember({ name: "usuario", description: "Usuario a añadir", required: true }),
      plugins: [Plugins.hasBotPerms("ManageChannels")],
      async code(ctx) {
        if (!ctx.guild) return noGuildReply(ctx);
        const found = await requireTicketContext(ctx, {
          notTicketMsg: "Esto no es un ticket abierto. Úsalo dentro de uno.",
          noPermMsg: "Solo el equipo de soporte puede añadir usuarios al ticket",
        });
        if (!found) return;
        const member = ctx.get("usuario");
        await ctx.channel.permissionOverwrites.edit(member.id, {
          ViewChannel: true,
          SendMessages: true,
          ReadMessageHistory: true,
        });
        await ctx.send(
          ComponentsV2Builder.card({
            title: "Usuario añadido",
            description: `${member} fue añadido al ticket.`,
            color: GREEN,
          })
        );
      },
    })
    .addCommand({
      data: new CommandBuilder({ name: "remove", description: "Quita el acceso de un usuario al ticket actual" }),
      params: new ParamsBuilder().addMember({ name: "usuario", description: "Usuario a retirar", required: true }),
      plugins: [Plugins.hasBotPerms("ManageChannels")],
      async code(ctx) {
        if (!ctx.guild) return noGuildReply(ctx);
        const found = await requireTicketContext(ctx, {
          notTicketMsg: "Esto no es un ticket abierto. Úsalo dentro de uno.",
          noPermMsg: "Solo el equipo de soporte puede retirar usuarios del ticket",
        });
        if (!found) return;
        const member = ctx.get("usuario");
        if (member.id === found.ticket.openerId || member.id === ctx.guild.members.me?.id) {
          return ctx.ephemeral("No puedo sacar al creador del ticket ni a mí mismo.");
        }
        await ctx.channel.permissionOverwrites.delete(member.id);
        await ctx.send(
          ComponentsV2Builder.card({
            title: "Usuario retirado",
            description: `${member} ya no tiene acceso al ticket.`,
            color: RED,
          })
        );
      },
    })
    .addCommand({
      data: new CommandBuilder({ name: "claim", description: "Reclama el ticket actual como miembro del equipo" }),
      params: new ParamsBuilder(),
      async code(ctx) {
        if (!ctx.guild) return noGuildReply(ctx);
        const found = await requireTicketContext(ctx, {
          notTicketMsg: "Esto no es un ticket abierto. Úsalo dentro de uno.",
          noPermMsg: "Solo el equipo de soporte puede reclamar tickets",
        });
        if (!found) return;
        const updateRes = await Ticket.updateOne(
          { channelId: ctx.channel.id, status: "open" },
          { $set: { claimedBy: ctx.user.id } }
        );
        if (updateRes && updateRes.matchedCount === 0) {
          return ctx.ephemeral("Esto no es un ticket abierto. Úsalo dentro de uno.");
        }
        await ctx.send(
          ComponentsV2Builder.card({
            title: "Ticket reclamado",
            description: `Atendido por ${ctx.user}.`,
            color: GREEN,
          })
        );
      },
    })
    .addCommand({
      data: new CommandBuilder({
        name: "transcript",
        description: "Exporta el historial completo (.html y .txt) del ticket actual",
      }),
      params: new ParamsBuilder(),
      async code(ctx) {
        if (!ctx.guild) return noGuildReply(ctx);
        await ctx.defer();
        const found = await requireTicketContext(ctx, {
          onlyOpen: false,
          allowOpener: true,
          notTicketMsg: "Este canal no es un ticket registrado",
          noPermMsg: "No tienes permisos para exportar este historial",
        });
        if (!found) return;
        try {
          const t = await generateTicketTranscript(ctx.channel, found.ticket);
          await ctx.send({
            content: `Transcripción exportada (**${t.count}** mensajes).`,
            files: [t.htmlAttachment, t.txtAttachment],
          });
        } catch (err) {
          log.error("[tickets transcript]", { err: err?.message });
          await ctx.ephemeral("Falló la transcripción del historial. Intenta otra vez en unos segundos.");
        }
      },
    }),
};

module.exports = { data };
