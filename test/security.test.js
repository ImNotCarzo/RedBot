const test = require("node:test");
const assert = require("node:assert/strict");

const {
  normalizeOrigin,
  parseCorsAllowlist,
  isOriginAllowed,
  verifyMutationOrigin,
  resolveRequestId,
  setCors,
} = require("../src/api/http");
const { isSecureRequest } = require("../src/api/oauth");
const { state } = require("../src/api/context");

const CONFIG = { API_CORS_ORIGIN: "https://redbot.me,https://www.redbot.me" };

test("normalizeOrigin normaliza esquema/host y rechaza valores invalidos", () => {
  assert.equal(normalizeOrigin("https://RedBot.me/"), "https://redbot.me");
  assert.equal(normalizeOrigin("https://www.redbot.me/tickets?x=1"), "https://www.redbot.me");
  assert.equal(normalizeOrigin("http://127.0.0.1:4321"), "http://127.0.0.1:4321");
  assert.equal(normalizeOrigin("*"), "*");
  assert.equal(normalizeOrigin(""), "");
  assert.equal(normalizeOrigin("null"), "");
  assert.equal(normalizeOrigin("ftp://redbot.me"), "");
  assert.equal(normalizeOrigin("not a url"), "");
});

test("parseCorsAllowlist separa, normaliza y deduplica", () => {
  assert.deepEqual(parseCorsAllowlist("https://redbot.me, https://www.redbot.me/"), [
    "https://redbot.me",
    "https://www.redbot.me",
  ]);
  assert.deepEqual(parseCorsAllowlist("https://redbot.me,https://redbot.me,*"), ["https://redbot.me", "*"]);
  assert.deepEqual(parseCorsAllowlist(""), []);
  assert.deepEqual(parseCorsAllowlist(undefined), []);
  assert.deepEqual(parseCorsAllowlist(["https://redbot.me", "https://www.redbot.me"]), [
    "https://redbot.me",
    "https://www.redbot.me",
  ]);
});

test("isOriginAllowed permite allowlist, wildcard y ausencia de Origin", () => {
  assert.equal(isOriginAllowed({ headers: {} }, CONFIG), true);
  assert.equal(isOriginAllowed({ headers: { origin: "https://redbot.me" } }, CONFIG), true);
  assert.equal(isOriginAllowed({ headers: { origin: "https://www.redbot.me" } }, CONFIG), true);
  assert.equal(isOriginAllowed({ headers: { origin: "https://evil.example" } }, CONFIG), false);
  assert.equal(isOriginAllowed({ headers: { origin: "null" } }, CONFIG), false);
  assert.equal(isOriginAllowed({ headers: { origin: "https://evil.example" } }, { API_CORS_ORIGIN: "*" }), true);
  assert.equal(isOriginAllowed({ headers: { origin: "https://redbot.me" } }, {}), true);
});

test("verifyMutationOrigin permite GET y peticiones sin cookie; exige Origin/Referer con cookie en produccion", () => {
  const foreign = { origin: "https://evil.example" };
  const cookie = "redbot_session=abc";
  const prodConfig = { ...CONFIG, NODE_ENV: "production" };
  assert.equal(verifyMutationOrigin({ method: "GET", headers: { ...foreign, cookie } }, CONFIG), true);
  assert.equal(verifyMutationOrigin({ method: "POST", headers: { ...foreign } }, CONFIG), true);
  assert.equal(verifyMutationOrigin({ method: "POST", headers: { cookie } }, CONFIG), true);
  assert.equal(
    verifyMutationOrigin({ method: "POST", headers: { cookie } }, { ...CONFIG, NODE_ENV: "development" }),
    true
  );
  assert.equal(verifyMutationOrigin({ method: "POST", headers: { cookie } }, prodConfig), false);
  assert.equal(verifyMutationOrigin({ method: "PUT", headers: { authorization: "Bearer x" } }, prodConfig), true);
  assert.equal(
    verifyMutationOrigin(
      { method: "PUT", headers: { authorization: "Bearer x", origin: "https://evil.example" } },
      CONFIG
    ),
    true
  );
});

test("verifyMutationOrigin bloquea mutaciones con cookie y Origin/Referer ajeno y acepta allowlist", () => {
  const cookie = "redbot_session=abc";
  const base = { method: "POST", headers: { cookie } };
  assert.equal(
    verifyMutationOrigin({ ...base, headers: { ...base.headers, origin: "https://redbot.me" } }, CONFIG),
    true
  );
  assert.equal(
    verifyMutationOrigin({ ...base, headers: { ...base.headers, origin: "https://www.redbot.me" } }, CONFIG),
    true
  );
  assert.equal(
    verifyMutationOrigin({ ...base, headers: { ...base.headers, origin: "https://evil.example" } }, CONFIG),
    false
  );
  assert.equal(verifyMutationOrigin({ ...base, headers: { ...base.headers, origin: "null" } }, CONFIG), false);
  assert.equal(
    verifyMutationOrigin({ ...base, headers: { ...base.headers, referer: "https://redbot.me/tickets" } }, CONFIG),
    true
  );
  assert.equal(
    verifyMutationOrigin({ ...base, headers: { ...base.headers, referer: "https://evil.example/x" } }, CONFIG),
    false
  );
  assert.equal(verifyMutationOrigin({ ...base, headers: { ...base.headers, referer: "not a url" } }, CONFIG), false);
  // Origin tiene prioridad sobre Referer
  assert.equal(
    verifyMutationOrigin(
      { ...base, headers: { ...base.headers, origin: "https://evil.example", referer: "https://redbot.me/" } },
      CONFIG
    ),
    false
  );
  // Mismo host que la peticion se considera same-origin
  assert.equal(
    verifyMutationOrigin(
      { ...base, headers: { ...base.headers, origin: "https://api.redbot.me", host: "api.redbot.me" } },
      CONFIG
    ),
    true
  );
  // Wildcard permite cualquier origen (solo desarrollo; produccion lo rechaza en validateEnv)
  assert.equal(
    verifyMutationOrigin(
      { ...base, headers: { ...base.headers, origin: "https://evil.example" } },
      { API_CORS_ORIGIN: "*" }
    ),
    true
  );
});

test("resolveRequestId respeta ids validos y genera UUID si faltan o son invalidos", () => {
  assert.equal(resolveRequestId({ headers: { "x-request-id": "req-abc-12345" } }), "req-abc-12345");
  const generated = resolveRequestId({ headers: {} });
  assert.match(generated, /^[A-Za-z0-9._-]{8,64}$/);
  assert.notEqual(resolveRequestId({ headers: { "x-request-id": "bad id!" } }), "bad id!");
  assert.notEqual(resolveRequestId({ headers: { "x-request-id": "short" } }), "short");
});

test("setCors devuelve literal '*' en wildcard y solo hace echo de origenes permitidos en allowlist", () => {
  const makeRes = () => {
    const headers = {};
    return {
      headers,
      setHeader(k, v) {
        headers[k.toLowerCase()] = v;
      },
    };
  };

  const resWild = makeRes();
  setCors({ headers: { origin: "https://evil.example" } }, resWild, { API_CORS_ORIGIN: "*" });
  assert.equal(resWild.headers["access-control-allow-origin"], "*");

  const resAllowed = makeRes();
  setCors({ headers: { origin: "https://www.redbot.me" } }, resAllowed, CONFIG);
  assert.equal(resAllowed.headers["access-control-allow-origin"], "https://www.redbot.me");

  const resDenied = makeRes();
  setCors({ headers: { origin: "https://evil.example" } }, resDenied, CONFIG);
  assert.equal(resDenied.headers["access-control-allow-origin"], undefined);
});

test("isSecureRequest combina socket, TRUST_PROXY y redirect https", () => {
  const previousConfig = state.apiConfig;
  try {
    state.apiConfig = { TRUST_PROXY: false };
    assert.equal(isSecureRequest({ socket: { encrypted: true }, headers: {} }, "http://127.0.0.1/cb"), true);
    assert.equal(
      isSecureRequest({ socket: {}, headers: { "x-forwarded-proto": "https" } }, "http://127.0.0.1/cb"),
      false
    );
    assert.equal(isSecureRequest({ socket: {}, headers: {} }, "https://redbot.me/cb"), true);
    assert.equal(isSecureRequest({ socket: {}, headers: {} }, "http://127.0.0.1/cb"), false);

    state.apiConfig = { TRUST_PROXY: true };
    assert.equal(
      isSecureRequest({ socket: {}, headers: { "x-forwarded-proto": "https" } }, "http://127.0.0.1/cb"),
      true
    );
  } finally {
    state.apiConfig = previousConfig;
  }
});
