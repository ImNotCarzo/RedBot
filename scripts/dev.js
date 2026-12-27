// Arranque en modo desarrollo multiplataforma (sin depender de sintaxis de shell).
// Usa `node --watch` cuando está disponible y reenvía SIGINT/SIGTERM al proceso hijo.
const path = require("node:path");
const { spawn } = require("node:child_process");

process.env.LOG_LEVEL = process.env.LOG_LEVEL || "debug";

const entry = path.join(__dirname, "..", "src", "index.js");
const supportsWatch =
  process.allowedNodeEnvironmentFlags?.has("--watch") &&
  process.allowedNodeEnvironmentFlags?.has("--watch-preserve-output");

const args = supportsWatch ? ["--watch", "--watch-preserve-output", entry] : [entry];
const child = spawn(process.execPath, args, { stdio: "inherit", env: process.env });

let forwarding = false;
const forwardSignal = (signal) => {
  if (forwarding) return;
  forwarding = true;
  if (!child.killed) child.kill(signal);
};

process.once("SIGINT", () => forwardSignal("SIGINT"));
process.once("SIGTERM", () => forwardSignal("SIGTERM"));

child.on("error", (err) => {
  console.error(`[dev] No se pudo iniciar el proceso: ${err.message}`);
  process.exit(1);
});

child.on("exit", (code, signal) => {
  if (signal) {
    console.error(`[dev] Proceso finalizado por señal ${signal}`);
    process.exit(1);
  }
  process.exit(code ?? 0);
});
