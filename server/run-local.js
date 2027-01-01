import { spawn } from "node:child_process";
import { networkInterfaces } from "node:os";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const appPort = Number(process.env.APP_PORT ?? 5173);
const apiPort = 4174;
if (!Number.isInteger(appPort) || appPort < 1 || appPort > 65535) {
  console.error("APP_PORT မှန်ကန်သော port ဖြစ်ရပါမည်။");
  process.exit(1);
}
const api = spawn(process.execPath, ["server/local-ledger.js"], {
  cwd: root,
  env: process.env,
  stdio: "inherit",
});
let vite;
let stopping = false;

function stop(signal = "SIGTERM") {
  if (stopping) return;
  stopping = true;
  api.kill(signal);
  vite?.kill(signal);
}

function watchExit(child, label) {
  child.on("exit", (code) => {
    if (!stopping) {
      console.error(`${label} code ${code ?? "unknown"} ဖြင့် ရပ်သွားပါသည်။`);
      stop();
      process.exitCode = code || 1;
    }
  });
  child.on("error", (error) => {
    console.error(`${label} စတင်မရပါ: ${error.message}`);
    stop();
    process.exitCode = 1;
  });
}

process.on("SIGINT", () => stop("SIGINT"));
process.on("SIGTERM", () => stop("SIGTERM"));
watchExit(api, "Order sync API");

async function waitForApi() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (api.exitCode !== null) throw new Error("Local order sync API မစတင်နိုင်ပါ။");
    try {
      const response = await fetch(`http://127.0.0.1:${apiPort}/api/health`);
      if (response.ok) return;
    } catch {
      await new Promise((resolvePromise) => setTimeout(resolvePromise, 100));
    }
  }
  throw new Error("Local order sync API စောင့်ချိန်ကျော်သွားပါသည်။");
}

async function main() {
  try {
    await waitForApi();
  } catch (error) {
    console.error(error.message);
    stop();
    process.exitCode = 1;
    return;
  }
  const viteCli = resolve(root, "node_modules/vite/bin/vite.js");
  vite = spawn(
    process.execPath,
    [viteCli, "dev", "--host", "0.0.0.0", "--port", String(appPort), "--strictPort"],
    { cwd: root, env: process.env, stdio: "inherit" },
  );
  watchExit(vite, "Vite app");
}

main().catch((error) => {
  console.error(error.message);
  stop();
  process.exitCode = 1;
});

function getLanAddresses() {
  return Object.values(networkInterfaces())
    .flatMap((entries) => entries ?? [])
    .filter((entry) => !entry.internal && entry.family === "IPv4")
    .map((entry) => entry.address);
}

for (const address of getLanAddresses())
  console.log(`Phone on the same Wi-Fi: http://${address}:${appPort}`);
