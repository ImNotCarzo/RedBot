const test = require("node:test");
const assert = require("node:assert/strict");
const { PermissionFlagsBits } = require("discord.js");

const {
  roleHierarchyCheck,
  canManageMemberByHierarchy,
  isOwnerOrHasAnyPermission,
  isTicketStaff,
} = require("../src/shared/permissions");

function makeCtx(overrides = {}) {
  const { guild: guildOverrides = {}, ...rest } = overrides;
  const botMember = { roles: { highest: { position: 10 } } };
  const guild = {
    id: "g1",
    ownerId: "owner1",
    members: { me: botMember, cache: new Map() },
    ...guildOverrides,
  };
  return {
    member: { id: "mod1", roles: { highest: { position: 5 } }, permissions: { has: () => false } },
    client: { user: { id: "bot1" } },
    ...rest,
    guild,
  };
}

test("roleHierarchyCheck valida contexto, rol gestionado, @everyone y jerarquia", () => {
  assert.equal(roleHierarchyCheck({ guild: null }, null), "Este comando solo funciona en servidores");

  const ctx = makeCtx();
  assert.equal(roleHierarchyCheck(ctx, null), "Rol no encontrado");
  assert.equal(
    roleHierarchyCheck(ctx, { id: "r1", position: 1, managed: true }),
    "Ese rol lo gestiona un bot o integración y Discord no deja editarlo."
  );
  assert.equal(roleHierarchyCheck(ctx, { id: "g1", position: 1, managed: false }), "No puedo editar el rol @everyone");
  assert.equal(
    roleHierarchyCheck(ctx, { id: "r1", position: 10, managed: false }),
    "No puedo tocar ese rol: está igual o por encima de mi rol más alto."
  );
  assert.equal(
    roleHierarchyCheck(ctx, { id: "r1", position: 5, managed: false }),
    "No puedes tocar ese rol: está igual o por encima de tu rol más alto."
  );
  assert.equal(roleHierarchyCheck(ctx, { id: "r1", position: 4, managed: false }), null);
});

test("roleHierarchyCheck permite al dueño saltar la jerarquia de usuario y resuelve el bot por cache", () => {
  const ctx = makeCtx({
    member: { id: "owner1", roles: { highest: { position: 1 } } },
    guild: {
      id: "g1",
      ownerId: "owner1",
      members: { me: null, cache: new Map([["bot1", { roles: { highest: { position: 10 } } }]]) },
    },
  });
  assert.equal(roleHierarchyCheck(ctx, { id: "r1", position: 6, managed: false }), null);

  const ctxNoBot = makeCtx({
    member: { id: "owner1", roles: { highest: { position: 10 } } },
    guild: { id: "g1", ownerId: "owner1", members: { me: null, cache: new Map() } },
    client: null,
    bot: null,
  });
  assert.equal(
    roleHierarchyCheck(ctxNoBot, { id: "r1", position: 0, managed: false }),
    "No puedo tocar ese rol: está igual o por encima de mi rol más alto."
  );
});

test("canManageMemberByHierarchy aplica jerarquia de moderacion y excepcion de dueño", () => {
  const target = (pos) => ({ roles: { highest: { position: pos } } });
  const ctx = makeCtx();
  assert.equal(canManageMemberByHierarchy(ctx, target(4)), true);
  assert.equal(canManageMemberByHierarchy(ctx, target(5)), false);
  assert.equal(canManageMemberByHierarchy(ctx, target(9)), false);
  assert.equal(
    canManageMemberByHierarchy({ ...ctx, member: { id: "owner1", roles: { highest: { position: 1 } } } }, target(9)),
    true
  );
  assert.equal(canManageMemberByHierarchy({ guild: ctx.guild, member: null }, target(1)), false);
  assert.equal(canManageMemberByHierarchy(ctx, { roles: {} }), false);
});

test("isOwnerOrHasAnyPermission comprueba dueño, permisos de miembro y memberPermissions", () => {
  const ctx = makeCtx();
  const perms = [PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageGuild];
  assert.equal(isOwnerOrHasAnyPermission(ctx, perms), false);
  assert.equal(
    isOwnerOrHasAnyPermission(
      { ...ctx, member: { ...ctx.member, permissions: { has: (p) => p === PermissionFlagsBits.ManageGuild } } },
      perms
    ),
    true
  );
  assert.equal(
    isOwnerOrHasAnyPermission({ guild: ctx.guild, member: { id: "owner1", permissions: { has: () => false } } }, perms),
    true
  );
  assert.equal(
    isOwnerOrHasAnyPermission(
      {
        guild: ctx.guild,
        member: { id: "u2" },
        memberPermissions: { has: (p) => p === PermissionFlagsBits.Administrator },
      },
      [PermissionFlagsBits.Administrator]
    ),
    true
  );
  assert.equal(isOwnerOrHasAnyPermission({ guild: ctx.guild, member: null }, perms), false);
});

test("isTicketStaff reconoce ManageChannels, rol de soporte y APIGuildMember", () => {
  const cfg = { supportRoleId: "support1" };
  assert.equal(
    isTicketStaff({ member: { permissions: { has: (p) => p === PermissionFlagsBits.ManageChannels } } }, cfg),
    true
  );
  assert.equal(isTicketStaff({ member: { permissions: { has: () => false }, roles: ["support1"] } }, cfg), true);
  assert.equal(
    isTicketStaff({ member: { permissions: { has: () => false }, roles: { cache: new Set(["support1"]) } } }, cfg),
    true
  );
  assert.equal(isTicketStaff({ member: { permissions: { has: () => false }, roles: [] } }, cfg), false);
  assert.equal(isTicketStaff({ member: { permissions: { has: () => false } } }, null), false);
  assert.equal(isTicketStaff({ member: { roles: ["support1"] }, memberPermissions: { has: () => false } }, cfg), true);
  assert.equal(
    isTicketStaff(
      { member: { roles: [] }, memberPermissions: { has: (p) => p === PermissionFlagsBits.ManageChannels } },
      cfg
    ),
    true
  );
});
