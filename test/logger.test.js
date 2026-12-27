const test = require("node:test");
const assert = require("node:assert/strict");
const { Logger, resolveLogFormat, redactSecrets, redactMeta } = require("../src/runtime");

function captureConsole() {
  const original = console.log;
  const lines = [];
  console.log = (...args) => {
    lines.push(args.join(" "));
  };
  return {
    lines,
    restore() {
      console.log = original;
    },
  };
}

test("resolveLogFormat usa pretty en desarrollo y json en produccion", () => {
  const prevEnv = process.env.NODE_ENV;
  const prevFormat = process.env.LOG_FORMAT;
  try {
    delete process.env.LOG_FORMAT;
    process.env.NODE_ENV = "development";
    assert.equal(resolveLogFormat(), "pretty");
    process.env.NODE_ENV = "production";
    assert.equal(resolveLogFormat(), "json");
    process.env.LOG_FORMAT = "pretty";
    assert.equal(resolveLogFormat(), "pretty");
    process.env.LOG_FORMAT = "JSON";
    assert.equal(resolveLogFormat(), "json");
  } finally {
    if (prevEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevEnv;
    if (prevFormat === undefined) delete process.env.LOG_FORMAT;
    else process.env.LOG_FORMAT = prevFormat;
  }
});

test("Logger JSON emite lineas { ts, level, label, msg, ...meta } con secretos redactados", () => {
  const prevToken = process.env.TOKEN;
  process.env.TOKEN = "super-secret-token-123456";
  const cap = captureConsole();
  try {
    const log = new Logger("TEST", "debug", "json");
    log.info("token super-secret-token-123456 expuesto", {
      err: new Error("fallo con super-secret-token-123456"),
      nested: { auth: "Bearer abc.def.ghi", token: "super-secret-token-123456" },
    });
    assert.equal(cap.lines.length, 1);
    const record = JSON.parse(cap.lines[0]);
    assert.match(record.ts, /^\d{4}-\d{2}-\d{2}T/);
    assert.equal(record.level, "INFO");
    assert.equal(record.label, "TEST");
    assert.ok(record.msg.includes("[REDACTED_TOKEN]"));
    assert.ok(!cap.lines[0].includes("super-secret-token-123456"));
    assert.ok(!record.err.includes("super-secret-token-123456"));
    assert.ok(!record.nested.auth.includes("abc.def.ghi"));
    assert.equal(record.nested.token, "[REDACTED_TOKEN]");
  } finally {
    cap.restore();
    if (prevToken === undefined) delete process.env.TOKEN;
    else process.env.TOKEN = prevToken;
  }
});

test("Logger pretty mantiene formato legible y filtra por nivel", () => {
  const cap = captureConsole();
  try {
    const log = new Logger("TEST", "info", "pretty");
    log.debug("no debe aparecer");
    log.info("hola mundo", { n: 1 });
    assert.equal(cap.lines.length, 1);
    assert.match(cap.lines[0], /^\d{4}-\d{2}-\d{2}T.* \[TEST\] INFO: hola mundo \{.*"n":1.*\}$/);
  } finally {
    cap.restore();
  }
});

test("redactSecrets y redactMeta no lanzan con entradas raras", () => {
  assert.equal(redactSecrets(undefined), "");
  assert.equal(redactSecrets("Bearer abc123"), "Bearer [REDACTED]");
  assert.deepEqual(redactMeta(null), {});
  assert.equal(redactMetaValueBigInt(), "10");
});

function redactMetaValueBigInt() {
  return redactMeta({ big: BigInt(10) }).big;
}
