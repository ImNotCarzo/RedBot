const test = require("node:test");
const assert = require("node:assert/strict");

// Se parchea el runtime antes de cargar role.js para que las esperas del bucle sean instantáneas.
const runtime = require("../src/runtime");
const guildModule = require("../src/guild");
const realWait = runtime.wait;
runtime.wait = async (ms, signal) => {
  if (signal?.aborted) return;
  await Promise.resolve();
};
guildModule.logAction = async () => {};
guildModule.resolveContextLang = async () => "es";
guildModule.getBotColorInt = async () => null;

const roleModule = require("../commands/slash/role");

function makeMembers(count, { addThrows = false } = {}) {
  const calls = [];
  const members = [];
  for (let i = 0; i < count; i++) {
    members.push({
      id: `m${i}`,
      user: { bot: false, id: `m${i}` },
      roles: {
        cache: { has: () => false },
        add: async () => {
          calls.push(`m${i}`);
          if (addThrows) throw new Error("fallo simulado");
        },
        remove: async () => {
          calls.push(`-m${i}`);
        },
      },
    });
  }
  return { members, calls };
}

function makeCtx({ members, calls, owner = true }) {
  const cache = new Map(members.map((m) => [m.id, m]));
  cache.filter = (fn) => {
    const out = new Map();
    for (const [id, member] of cache) if (fn(member)) out.set(id, member);
    return out;
  };
  for (const m of members) m.roles.cache.get = cache.get.bind(cache);
  const ephemeralCalls = [];
  const sent = [];
  const edits = [];
  const ctx = {
    guild: {
      id: "g1",
      name: "Guild Test",
      ownerId: "owner1",
      memberCount: members.length,
      iconURL: () => null,
      members: { cache, me: { roles: { highest: { position: 10 } } } },
    },
    member: { id: owner ? "owner1" : "mod1", roles: { highest: { position: 5 } } },
    me: { roles: { highest: { position: 10 } } },
    user: { tag: "Mod#0001" },
    ephemeral: async (msg) => {
      ephemeralCalls.push(msg);
    },
    send: async (builder) => {
      const payload = typeof builder?.toPayload === "function" ? builder.toPayload() : builder;
      sent.push(payload);
      return {
        edit: async (next) => {
          edits.push(next);
        },
      };
    },
  };
  return { ctx, ephemeralCalls, sent, edits, calls, cache };
}

function runBulk(ctx, overrides = {}) {
  return roleModule.executeBulkRole({
    ctx,
    role: { id: "r1", name: "Rol Test", position: 1, managed: false, toString: () => "<@&r1>" },
    action: "add",
    filterMember: (m) => !m.roles.cache.has("r1"),
    emptyMessage: "vacio",
    actionWord: "Añadiendo",
    pastWord: "Añadidos",
    title: "Role all",
    color: 0xff383d,
    modTag: "Mod#0001",
    ...overrides,
  });
}

function gateFirstAdd(members) {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  let calls = 0;
  const originalAdd = members[0].roles.add;
  members[0].roles.add = async () => {
    calls++;
    if (calls === 1) await gate;
    return originalAdd();
  };
  return () => release();
}

test("executeBulkRole registra la operación en activeRoleOps (Map) con AbortController y botón Cancelar", async () => {
  assert.ok(roleModule.activeRoleOps instanceof Map);
  const { members } = makeMembers(3);
  const { ctx, sent } = makeCtx({ members });
  const release = gateFirstAdd(members);
  const pending = runBulk(ctx);

  await new Promise((resolve) => setImmediate(resolve));
  const op = roleModule.getActiveRoleOp("g1", "r1");
  assert.ok(op);
  assert.ok(op.controller instanceof AbortController);
  assert.equal(typeof op.startedAt, "number");
  assert.equal(op.total, 3);
  release();
  await pending;
  assert.ok(sent.length >= 1);
  const firstPayload = JSON.stringify(sent[0]);
  assert.match(firstPayload, /bulkrole_cancel:g1:r1/);
  assert.equal(roleModule.getActiveRoleOp("g1", "r1"), null);
});

test("cancelBulkRoleOp aborta la operación y detiene el bucle antes de procesar a todos", async () => {
  const { members, calls } = makeMembers(5);
  const { ctx, sent, edits } = makeCtx({ members });
  const release = gateFirstAdd(members);
  const pending = runBulk(ctx);

  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(roleModule.cancelBulkRoleOp("g1", "r1"), true);
  assert.equal(roleModule.cancelBulkRoleOp("g1", "r1"), false);
  release();
  await pending;

  assert.ok(calls.length < 5, `Se esperaban menos de 5 llamadas, hubo ${calls.length}`);
  const finalPayload = JSON.stringify(edits.at(-1) ?? sent.at(-1));
  assert.match(finalPayload, /Operación masiva cancelada/);
  assert.equal(roleModule.getActiveRoleOp("g1", "r1"), null);
});

test("executeBulkRole bloquea operaciones concurrentes para el mismo rol", async () => {
  const { members } = makeMembers(2);
  const { ctx, ephemeralCalls } = makeCtx({ members });
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const originalAdd = members[0].roles.add;
  members[0].roles.add = async () => {
    await gate;
    return originalAdd();
  };

  const first = runBulk(ctx);
  await new Promise((resolve) => setImmediate(resolve));
  const second = runBulk(ctx);
  await second;
  assert.deepEqual(ephemeralCalls, ["Ya hay una operación masiva ejecutándose para este rol en este servidor."]);
  release();
  await first;
});

test("executeBulkRole con 10 fallos consecutivos se interrumpe y mantiene el título existente", async () => {
  const { members } = makeMembers(12, { addThrows: true });
  const { ctx, edits, sent } = makeCtx({ members });
  await runBulk(ctx);
  const finalPayload = JSON.stringify(edits.at(-1) ?? sent.at(-1));
  assert.match(finalPayload, /interrumpido por errores|interrupted/i);
});

test("bulkRoleCancel rechaza a quien no es administrador", async () => {
  const routerModule = require("../commands/interactions/bulkRoleCancel");
  const replies = [];
  const interaction = {
    customId: "bulkrole_cancel:g1:r1",
    guildId: "g1",
    guild: { id: "g1", ownerId: "owner1" },
    user: { id: "u1" },
    member: { id: "u1", permissions: { has: () => false } },
    memberPermissions: { has: () => false },
    reply: async (payload) => {
      replies.push(payload);
    },
  };
  await routerModule.data.code({}, interaction);
  assert.equal(replies.length, 1);
  assert.match(JSON.stringify(replies[0]), /Solo los administradores pueden cancelar una operación masiva de roles\./);
});

test("bulkRoleCancel cancela la operación activa del rol para un administrador", async () => {
  const routerModule = require("../commands/interactions/bulkRoleCancel");
  const { members } = makeMembers(3);
  const { ctx } = makeCtx({ members });
  const release = gateFirstAdd(members);
  const pending = runBulk(ctx);
  await new Promise((resolve) => setImmediate(resolve));
  const replies = [];
  const interaction = {
    customId: "bulkrole_cancel:g1:r1",
    guildId: "g1",
    guild: { id: "g1", ownerId: "owner1" },
    user: { id: "admin1" },
    member: { id: "admin1", permissions: { has: () => true } },
    memberPermissions: { has: () => true },
    reply: async (payload) => {
      replies.push(payload);
    },
  };
  await routerModule.data.code({}, interaction);
  assert.match(JSON.stringify(replies[0]), /Cancelando la operación masiva de roles\.\.\./);
  release();
  await pending;
  assert.equal(roleModule.getActiveRoleOp("g1", "r1"), null);
});

test("broadcastDm respeta AbortSignal y no sigue enviando tras abortar", async () => {
  const controller = new AbortController();
  const sentTo = [];
  const members = Array.from({ length: 5 }, (_, i) => ({
    id: `u${i}`,
    user: { bot: false },
    roles: { cache: { has: () => false } },
    send: async () => {
      sentTo.push(`u${i}`);
      if (sentTo.length === 1) controller.abort();
    },
  }));
  const guild = {
    id: "g-dm",
    members: {
      fetch: async () => {},
      cache: new Map(members.map((m) => [m.id, m])),
    },
  };
  const progress = [];
  const result = await runtime.broadcastDm({
    guild,
    embed: { title: "Hola" },
    onProgress: (done, total) => progress.push([done, total]),
    signal: controller.signal,
  });
  assert.equal(result.enviados, 1);
  assert.equal(result.fallidos, 0);
  assert.equal(result.total, 5);
  assert.equal(result.cancelled, true);
  assert.equal(sentTo.length, 1);
  assert.deepEqual(progress[0], [0, 5]);
});

test("broadcastDm actualiza progreso cada 10 elementos o cada segundo", async () => {
  const realNow = Date.now;
  let tick = 0;
  Date.now = () => 1_700_000_000_000 + tick++ * 1500;
  try {
    const members = Array.from({ length: 3 }, (_, i) => ({
      id: `f${i}`,
      user: { bot: false },
      roles: { cache: { has: () => false } },
      send: async () => {
        throw new Error("DM cerrado");
      },
    }));
    const guild = {
      id: "g-dm-2",
      members: {
        fetch: async () => {},
        cache: new Map(members.map((m) => [m.id, m])),
      },
    };
    const progress = [];
    const result = await runtime.broadcastDm({
      guild,
      embed: { title: "Hola" },
      onProgress: (done, total) => progress.push([done, total]),
    });
    assert.equal(result.fallidos, 3);
    assert.equal(result.cancelled, false);
    assert.deepEqual(
      progress.map(([done]) => done),
      [0, 1, 2, 3]
    );
  } finally {
    Date.now = realNow;
  }
});

test("wait(ms, signal) se resuelve de inmediato al abortar", async () => {
  const controller = new AbortController();
  const startedAt = Date.now();
  const pending = realWait(5_000, controller.signal);
  controller.abort();
  await pending;
  assert.ok(Date.now() - startedAt < 1000);
});
