import { describe, it, expect } from "vitest";
import { addRepayment, paymentBalance, paymentLabel } from "@/lib/sale-payments";
import { reconcileSales } from "@/lib/recipes";
import { parseBackup, TABLE_KEYS } from "@/lib/offline-access";
import type { Row } from "@/lib/store";

const credit: Row = { id: "sale", productId: "tea", product: "Tea", customer: "မမေ", qty: 2, price: 1000, paymentType: "credit", initialPaid: 500 };
const payment = { id: "p1", date: "2027-01-02", amount: 700 };
describe("Cash and credit sale payments", () => {
  it("records cash as fully received with no debt", () => {
    expect(paymentBalance({ ...credit, paymentType: "cash" })).toMatchObject({ paid: 2000, due: 0 });
  });
  it("tracks partial initial credit payment and dated repayments", () => {
    expect(paymentBalance(credit).due).toBe(1500);
    const next = addRepayment(credit, payment);
    expect(paymentBalance(next)).toMatchObject({ paid: 1200, due: 800 });
    expect(JSON.parse(String(next["repayments"]))).toEqual([payment]);
  });
  it("marks fully repaid credit as settled", () => {
    expect(paymentLabel(addRepayment(credit, { ...payment, amount: 1500 }))).toBe("အကြွေးကျေပြီး");
  });
  it("does not assume legacy or Telegram orders are paid", () => {
    expect(paymentBalance({ id: "old", qty: 1, price: 1000 }).type).toBe("unknown");
    expect(paymentBalance({ id: "bot", source: "telegram-order", qty: 1, price: 1000 }).type).toBe("unknown");
  });
  it("requires a named customer for credit", () => {
    expect(() => paymentBalance({ ...credit, customer: " " })).toThrow();
  });
  it("rejects invalid initial payments and overpayments", () => {
    for (const initialPaid of [-1, 2001, "bad"]) expect(() => paymentBalance({ ...credit, initialPaid })).toThrow();
    for (const amount of [0, -1, 1501, Number.NaN]) expect(() => addRepayment(credit, { ...payment, amount })).toThrow();
  });
  it("rejects duplicate repayment identifiers and invalid dates", () => {
    const next = addRepayment(credit, payment);
    expect(() => addRepayment(next, payment)).toThrow();
    expect(() => addRepayment(credit, { ...payment, date: "invalid" })).toThrow();
  });
  it("prevents price reduction below collected money and cash conversion with repayments", () => {
    const next = addRepayment(credit, payment);
    expect(() => paymentBalance({ ...next, price: 500 })).toThrow();
    expect(() => paymentBalance({ ...next, paymentType: "cash" })).toThrow();
  });
  it("preserves inventory usage and historical costs on collection-only updates", () => {
    const product: Row = { id: "tea", name: "Tea", recipe: JSON.stringify([{ stockId: "leaf", qty: 0.1 }]) };
    const stock: Row[] = [{ id: "leaf", qty: 10, unitCost: 100 }];
    const saved = reconcileSales([], [credit], [product], stock);
    const row = saved.sales[0]!;
    const result = reconcileSales(saved.sales, [addRepayment(row, payment)], [product], saved.stock);
    expect(result.stock).toEqual(saved.stock);
    expect(result.sales[0]?.["usage"]).toBe(row["usage"]);
    expect(result.sales[0]?.["unitCost"]).toBe(row["unitCost"]);
  });
  it("validates credit balances on backup restore and retains legacy backups", () => {
    const tables = Object.fromEntries(TABLE_KEYS.map((key) => [key, key === "sales" ? [addRepayment(credit, payment)] : []]));
    const backup = () => JSON.stringify({ app: "food-margin-manager", version: 1, tables });
    const restored = parseBackup(backup())["sales"][0]!;
    expect(paymentBalance({ ...restored, id: String(restored["id"]) })).toMatchObject({ due: 800 });
    tables["sales"] = [{ ...credit, initialPaid: 9999 }];
    expect(() => parseBackup(backup())).toThrow();
    tables["sales"] = [{ id: "old", qty: 1, price: 1000 }];
    expect(parseBackup(backup())["sales"]).toHaveLength(1);
  });
});