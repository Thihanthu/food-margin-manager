import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chmod, mkdir, readFile } from "node:fs/promises";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const dataDirectory = resolve(root, "server/data");
const databasePath = resolve(dataDirectory, "orders-sync.sqlite");
const defaultPort = 4174;

const hash = (value) => createHash("sha256").update(value).digest("hex");

function secureHexEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string" || left.length !== right.length)
    return false;
  return timingSafeEqual(Buffer.from(left, "hex"), Buffer.from(right, "hex"));
}

export function initializeDatabase(db) {
  db.exec(`
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS integration (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      pairing_code_hash TEXT,
      app_token_hash TEXT
    );
    INSERT OR IGNORE INTO integration (id) VALUES (1);
    CREATE TABLE IF NOT EXISTS pending_orders (
      order_id TEXT PRIMARY KEY,
      payload TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS imported_orders (
      order_id TEXT PRIMARY KEY,
      imported_at TEXT NOT NULL
    );
  `);
  return db;
}

function integrationState(db) {
  return db.prepare("SELECT * FROM integration WHERE id = 1").get();
}

export function createPairingCode(db) {
  const code = String(randomInt(100_000, 1_000_000));
  db.prepare(
    "UPDATE integration SET pairing_code_hash = ?, app_token_hash = NULL WHERE id = 1",
  ).run(hash(code));
  return code;
}

function pairApp(db, code) {
  const state = integrationState(db);
  if (state.app_token_hash) throw new Error("App ကို ချိတ်ပြီးသားဖြစ်သည်။");
  if (!state.pairing_code_hash || !secureHexEqual(state.pairing_code_hash, hash(code)))
    throw new Error("ချိတ်ဆက်ကုဒ် မှားနေပါသည်။");
  const token = randomBytes(32).toString("hex");
  db.prepare(
    "UPDATE integration SET app_token_hash = ?, pairing_code_hash = NULL WHERE id = 1",
  ).run(hash(token));
  return token;
}

function hasAppAccess(db, token) {
  const stored = integrationState(db).app_token_hash;
  return Boolean(stored && token && secureHexEqual(stored, hash(token)));
}

export function parseBotOrders(text) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error("Bot ရဲ့ orders.json ဖိုင်ကို ဖတ်မရပါ (JSON မမှန်ပါ)။");
  }
  if (!Array.isArray(value) || value.some((order) => !order || typeof order !== "object"))
    throw new Error("Bot ရဲ့ orders.json ပုံစံ မမှန်ပါ။");

  return value.flatMap((order, index) => {
    if (order.status !== "confirmed") return [];
    const amount = Number(order.amount);
    const date = typeof order.confirmedAt === "string" ? new Date(order.confirmedAt) : null;
    if (
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      !date ||
      !Number.isFinite(date.getTime()) ||
      (typeof order.chatId !== "string" && typeof order.chatId !== "number") ||
      !Array.isArray(order.fillings) ||
      order.fillings.length === 0 ||
      order.fillings.some((filling) => typeof filling !== "string")
    )
      throw new Error(`Bot ရဲ့ orders.json ထဲ အတည်ပြုအော်ဒါ ${index + 1} မမှန်ပါ။`);

    const orderId =
      "order-" +
      createHash("sha256")
        .update(`${order.chatId}:${order.confirmedAt}:${index}`)
        .digest("hex")
        .slice(0, 32);
    const optionalText = (key) => {
      const field = order[key];
      if (field === undefined || field === null) return "";
      if (typeof field !== "string") throw new Error(`အော်ဒါ ${index + 1} ၏ ${key} မမှန်ပါ။`);
      return field;
    };
    return [
      {
        orderId,
        confirmedAt: date.toISOString(),
        customer: optionalText("customer") || "အမည်မသိ",
        fillings: order.fillings,
        lime: optionalText("lime"),
        tobacco: optionalText("tobacco"),
        amount,
        phone: optionalText("phone"),
        fulfillment: optionalText("fulfillment"),
        deliveryAddress: optionalText("deliveryAddress"),
        requestedTime: optionalText("requestedTime"),
      },
    ];
  });
}

export function enqueueNewOrders(db, orders, now = new Date()) {
  const insert = db.prepare(
    `INSERT OR IGNORE INTO pending_orders (order_id, payload, created_at)
     SELECT ?, ?, ? WHERE NOT EXISTS (
       SELECT 1 FROM imported_orders WHERE order_id = ?
     )`,
  );
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const order of orders)
      insert.run(order.orderId, JSON.stringify(order), now.toISOString(), order.orderId);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export async function refreshOrders(db, filePath, now = new Date()) {
  let text;
  try {
    text = await readFile(filePath, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw new Error("Bot ရဲ့ orders.json ဖိုင်ကို ဖတ်မရပါ။");
  }
  const orders = parseBotOrders(text);
  enqueueNewOrders(db, orders, now);
  return true;
}

function sendJson(response, status, value) {
  response.writeHead(status, {
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(JSON.stringify(value));
}

async function readJson(request, maxBytes = 16_384) {
  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBytes) throw new Error("တောင်းဆိုချက် အလွန်ကြီးနေပါသည်။");
    chunks.push(chunk);
  }
  let value;
  try {
    value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new Error("JSON တောင်းဆိုချက် မမှန်ပါ။");
  }
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("တောင်းဆိုချက် မမှန်ပါ။");
  return value;
}

function bearerToken(request) {
  const header = request.headers.authorization ?? "";
  return header.startsWith("Bearer ") ? header.slice(7) : "";
}

export function createApiHandler(db, { ordersFile } = {}) {
  const pairingAttempts = new Map();
  return async function handleApi(request, response, url) {
    const path = url.pathname;
    if (path === "/api/health" && request.method === "GET")
      return sendJson(response, 200, {
        ok: true,
        appPaired: Boolean(integrationState(db).app_token_hash),
      });
    if (path === "/api/pair" && request.method === "POST") {
      const ip = request.socket.remoteAddress ?? "unknown";
      const now = Date.now();
      const attempt = pairingAttempts.get(ip);
      if (attempt && attempt.expiresAt > now && attempt.count >= 5)
        return sendJson(response, 429, { error: "ခဏစောင့်ပြီး ပြန်စမ်းပါ။" });
      try {
        const body = await readJson(request);
        if (typeof body.code !== "string" || !/^\d{6}$/.test(body.code))
          throw new Error("ဂဏန်း ၆ လုံးပါ pairing code ဖြည့်ပါ။");
        const token = pairApp(db, body.code);
        pairingAttempts.delete(ip);
        return sendJson(response, 200, { token });
      } catch (error) {
        const current = pairingAttempts.get(ip);
        pairingAttempts.set(ip, {
          count: current && current.expiresAt > now ? current.count + 1 : 1,
          expiresAt: now + 10 * 60_000,
        });
        const message = error instanceof Error ? error.message : "App ချိတ်မရပါ။";
        return sendJson(response, message.includes("ချိတ်ပြီးသား") ? 409 : 400, {
          error: message,
        });
      }
    }
    if (path === "/api/orders/pending" && request.method === "GET") {
      if (!hasAppAccess(db, bearerToken(request)))
        return sendJson(response, 401, { error: "App access token မမှန်ပါ။" });
      if (!ordersFile)
        return sendJson(response, 503, { error: "BOT_ORDERS_FILE ကို server/.env ထဲ သတ်မှတ်ပါ။" });
      try {
        const sourceReady = await refreshOrders(db, ordersFile);
        const orders = db
          .prepare("SELECT payload FROM pending_orders ORDER BY created_at, order_id LIMIT 100")
          .all()
          .map((row) => JSON.parse(row.payload));
        return sendJson(response, 200, { orders, sourceReady });
      } catch (error) {
        return sendJson(response, 503, {
          error: error instanceof Error ? error.message : "Bot အော်ဒါဖိုင် ဖတ်မရပါ။",
        });
      }
    }
    if (path === "/api/orders/ack" && request.method === "POST") {
      if (!hasAppAccess(db, bearerToken(request)))
        return sendJson(response, 401, { error: "App access token မမှန်ပါ။" });
      let body;
      try {
        body = await readJson(request);
      } catch (error) {
        return sendJson(response, 400, {
          error: error instanceof Error ? error.message : "တောင်းဆိုချက် မမှန်ပါ။",
        });
      }
      if (
        !Array.isArray(body.orderIds) ||
        body.orderIds.length > 100 ||
        body.orderIds.some((id) => typeof id !== "string" || !/^order-[a-f0-9]{32}$/.test(id))
      )
        return sendJson(response, 400, { error: "အတည်ပြုရန် order ID မမှန်ပါ။" });
      const markImported = db.prepare(
        "INSERT OR IGNORE INTO imported_orders (order_id, imported_at) VALUES (?, ?)",
      );
      const removePending = db.prepare("DELETE FROM pending_orders WHERE order_id = ?");
      db.exec("BEGIN IMMEDIATE");
      try {
        for (const id of body.orderIds) {
          if (!db.prepare("SELECT 1 FROM pending_orders WHERE order_id = ?").get(id))
            throw new Error("အတည်ပြုရန် အော်ဒါ မရှိပါ။");
          markImported.run(id, new Date().toISOString());
          removePending.run(id);
        }
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        return sendJson(response, 400, {
          error: error instanceof Error ? error.message : "အော်ဒါအတည်ပြုမရပါ။",
        });
      }
      return sendJson(response, 200, { imported: body.orderIds.length });
    }
    if (path.startsWith("/api/")) return sendJson(response, 404, { error: "API မရှိပါ။" });
    return false;
  };
}

function loadEnvFile() {
  const envPath = resolve(root, "server/.env");
  return readFile(envPath, "utf8")
    .then((contents) => {
      for (const line of contents.split(/\r?\n/)) {
        const match = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
        if (!match || process.env[match[1]] !== undefined) continue;
        process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, "$2");
      }
    })
    .catch((error) => {
      if (error.code !== "ENOENT") throw error;
    });
}

async function main() {
  await loadEnvFile();
  await mkdir(dataDirectory, { recursive: true, mode: 0o700 });
  await chmod(dataDirectory, 0o700);
  const db = initializeDatabase(new DatabaseSync(databasePath));
  await chmod(databasePath, 0o600);
  if (process.argv.includes("--new-pairing-code")) {
    console.log(`App pairing code: ${createPairingCode(db)}`);
    db.close();
    return;
  }
  const source = process.env.BOT_ORDERS_FILE?.trim();
  if (!source) throw new Error("server/.env ထဲမှာ BOT_ORDERS_FILE ထည့်ပါ။");
  const ordersFile = resolve(root, source);
  const state = integrationState(db);
  if (!state.pairing_code_hash && !state.app_token_hash)
    console.log(`App pairing code: ${createPairingCode(db)}`);

  const handleApi = createApiHandler(db, { ordersFile });
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);
      const result = await handleApi(request, response, url);
      if (result !== false) return;
      sendJson(response, 404, { error: "API မရှိပါ။" });
    } catch (error) {
      console.error("Local order sync request failed:", error);
      if (!response.headersSent) sendJson(response, 500, { error: "Local order sync မအောင်မြင်ပါ။" });
      else response.destroy();
    }
  });
  server.listen(defaultPort, "127.0.0.1", () => {
    console.log(`Local order sync API listening on localhost:${defaultPort}`);
  });
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
