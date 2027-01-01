import { localDateTime } from "@/lib/offline-access";
import type { Row } from "@/lib/store";

export type TelegramOrder = {
  orderId: string;
  confirmedAt: string;
  customer: string;
  fillings: string[];
  lime: string;
  tobacco: string;
  amount: number;
  phone: string;
  fulfillment: string;
  deliveryAddress: string;
  requestedTime: string;
};

let appToken: string | null = null;

export function getTelegramAppToken() {
  return appToken;
}

export function setTelegramAppToken(token: string | null) {
  appToken = token;
}

export function isTelegramOrder(value: unknown): value is TelegramOrder {
  if (!value || typeof value !== "object") return false;
  const order = value as Record<string, unknown>;
  return (
    typeof order["orderId"] === "string" &&
    /^order-[a-f0-9]{32}$/.test(order["orderId"]) &&
    typeof order["confirmedAt"] === "string" &&
    Number.isFinite(Date.parse(order["confirmedAt"])) &&
    typeof order["customer"] === "string" &&
    Array.isArray(order["fillings"]) &&
    order["fillings"].length > 0 &&
    order["fillings"].every((item) => typeof item === "string") &&
    ["lime", "tobacco", "phone", "fulfillment", "deliveryAddress", "requestedTime"].every(
      (key) => typeof order[key] === "string",
    ) &&
    Number.isSafeInteger(order["amount"]) &&
    Number(order["amount"]) > 0
  );
}

export function telegramOrderToSale(order: TelegramOrder): Row {
  const timestamp = localDateTime(new Date(order.confirmedAt));
  return {
    id: `telegram-${order.orderId}`,
    telegramOrderId: order.orderId,
    source: "telegram-order",
    date: timestamp.date,
    time: timestamp.time,
    customer: order.customer,
    product: "ကွမ်းယာအော်ဒါ",
    qty: 1,
    price: order.amount,
    fillings: order.fillings.join("၊ "),
    lime: order.lime,
    tobacco: order.tobacco,
    phone: order.phone,
    fulfillment: order.fulfillment,
    deliveryAddress: order.deliveryAddress,
    requestedTime: order.requestedTime,
    costPending: 1,
  };
}
