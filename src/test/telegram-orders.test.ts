import { describe, expect, it } from "vitest";
import { isTelegramOrder, telegramOrderToSale, type TelegramOrder } from "@/lib/telegram-orders";

const order: TelegramOrder = {
  orderId: "order-0123456789abcdef0123456789abcdef",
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

describe("Telegram order imports", () => {
  it("validates the local service response shape", () => {
    expect(isTelegramOrder(order)).toBe(true);
    expect(isTelegramOrder({ ...order, amount: "1800" })).toBe(false);
    expect(isTelegramOrder({ ...order, orderId: "arbitrary" })).toBe(false);
  });

  it("maps confirmed bot orders to one sale without inventory or profit assumptions", () => {
    const sale = telegramOrderToSale(order);
    expect(sale).toMatchObject({
      id: `telegram-${order.orderId}`,
      telegramOrderId: order.orderId,
      source: "telegram-order",
      customer: order.customer,
      product: "ကွမ်းယာအော်ဒါ",
      qty: 1,
      price: 1800,
      fillings: "ထုံး၊ ကွမ်းသီး",
      phone: order.phone,
      requestedTime: order.requestedTime,
      costPending: 1,
    });
    expect(String(sale["date"])).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(String(sale["time"])).toMatch(/^\d{2}:\d{2}$/);
  });
});
