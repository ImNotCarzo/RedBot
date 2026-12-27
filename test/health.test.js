const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { handleHealth } = require("../src/api/publicRoutes");
const { state } = require("../src/api/context");

function withReadyState(value, fn) {
  const descriptor = Object.getOwnPropertyDescriptor(mongoose.connection, "readyState");
  Object.defineProperty(mongoose.connection, "readyState", { value, configurable: true, writable: true });
  try {
    return fn();
  } finally {
    if (descriptor) Object.defineProperty(mongoose.connection, "readyState", descriptor);
  }
}

test("handleHealth mantiene campos actuales y agrega ok, requestId y checks", () => {
  const prevClient = state.botClient;
  state.botClient = { readyAt: new Date(), uptime: 1234, ws: { ping: 42, status: 0 } };
  try {
    const health = withReadyState(1, () => handleHealth({ requestId: "req-12345678" }));
    assert.equal(health.status, "operational");
    assert.equal(health.ok, true);
    assert.equal(health.requestId, "req-12345678");
    assert.equal(health.database, "connected");
    assert.deepEqual(health.checks.database, { state: "connected", ok: true });
    assert.deepEqual(health.checks.gateway, { connected: true, ping: 42 });
    assert.equal(typeof health.checks.schedulers, "object");
    assert.equal(typeof health.checks.schedulers.timerCount, "number");
    assert.equal(typeof health.checks.schedulers.intervalCount, "number");
    assert.equal(typeof health.checks.schedulers.started, "boolean");
    assert.equal(typeof health.checks.schedulers.services, "object");
    assert.equal(health.uptime, 1234);
    assert.equal(typeof health.timestamp, "string");
  } finally {
    state.botClient = prevClient;
  }
});

test("handleHealth degrada cuando el bot no esta listo o la DB no esta conectada", () => {
  const prevClient = state.botClient;
  state.botClient = null;
  try {
    const health = withReadyState(0, () => handleHealth());
    assert.equal(health.status, "degraded");
    assert.equal(health.ok, false);
    assert.equal(health.requestId, null);
    assert.equal(health.database, "disconnected");
    assert.equal(health.checks.database.ok, false);
    assert.equal(health.checks.gateway.connected, false);
    assert.equal(health.checks.gateway.ping, -1);
  } finally {
    state.botClient = prevClient;
  }
});
