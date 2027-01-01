import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  createApiHandler,
  createPairingCode,
  initializeDatabase,
  parseBotOrders,
} from "./local-ledger.js";

const confirmed = {
  status: "confirmed",
  chatId: 12345,
  confirmedAt: "2027-01-01T10:20:30.000Z",
  customer: "Example customer",
  fillings: ["ထုံး", "ကွမ်းသီး"],
  lime: "ပါ",
  tobacco: "မပါ",
  amount: 1800,
  phone: "09-123456789",
  fulfillment: "လာယူ",
  deliveryAddress: "",
  requestedTime: "ညနေ",
};

test("parses only confirmed orders and assigns deterministic IDs", () => {
  const text = JSON.stringify([{ status: "draft" }, confirmed]);
  const first = parseBotOrders(text);
  const second = parseBotOrders(text);
  assert.equal(first.length, 1);
  assert.equal(first[0].orderId, second[0].orderId);
  assert.equal(first[0].amount, 1800);
  assert.equal("chatId" in first[0], false);
});

test("rejects malformed order files instead of silently skipping confirmed rows", () => {
  assert.throws(() => parseBotOrders("{"), /JSON/);
  assert.throws(
    () => parseBotOrders(JSON.stringify([{ ...confirmed, amount: "not a price" }])),
    /အတည်ပြုအော်ဒါ/,
  );
});

let directory;
let database;
let server;
let baseUrl;
let pairingCode;

before(async () => {
  directory = await mkdtemp(join(tmpdir(), "food-margin-telegram-"));
  const ordersFile = join(directory, "orders.json");
  await writeFile(ordersFile, JSON.stringify([confirmed]));
  database = initializeDatabase(new DatabaseSync(":memory:"));
  pairingCode = createPairingCode(database);
  const handleApi = createApiHandler(database, { ordersFile });
  server = createServer((request, response) => {
    void handleApi(request, response, new URL(request.url, "http://localhost")).catch(() => {
      response.writeHead(500);
      response.end();
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  database.close();
  await rm(directory, { recursive: true, force: true });
});

test("pairs once, queues existing orders, and acknowledges imported orders", async () => {
  const denied = await fetch(`${baseUrl}/api/orders/pending`);
  assert.equal(denied.status, 401);

  const paired = await fetch(`${baseUrl}/api/pair`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: pairingCode }),
  });
  assert.equal(paired.status, 200);
  const { token } = await paired.json();
  assert.equal(typeof token, "string");

  const headers = { Authorization: `Bearer ${token}` };
  const pendingResponse = await fetch(`${baseUrl}/api/orders/pending`, { headers });
  assert.equal(pendingResponse.status, 200);
  const { orders } = await pendingResponse.json();
  assert.equal(orders.length, 1);
  const repeatedPoll = await fetch(`${baseUrl}/api/orders/pending`, { headers });
  assert.deepEqual((await repeatedPoll.json()).orders, orders);

  const ack = () =>
    fetch(`${baseUrl}/api/orders/ack`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ orderIds: [orders[0].orderId] }),
    });
  assert.equal((await ack()).status, 200);
  assert.equal((await fetch(`${baseUrl}/api/orders/pending`, { headers })).status, 200);
  const next = await fetch(`${baseUrl}/api/orders/pending`, { headers });
  assert.deepEqual((await next.json()).orders, []);
  assert.equal(
    (
      await fetch(`${baseUrl}/api/pair`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: pairingCode }),
      })
    ).status,
    409,
  );
});
