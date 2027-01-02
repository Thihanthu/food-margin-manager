import type { Row } from "./store";

export type Repayment = { id: string; date: string; amount: number };
const round = (n: number) => Math.round(n * 1e9) / 1e9;
export function repayments(row: Row): Repayment[] {
  const value: unknown = JSON.parse(String(row["repayments"] ?? "[]"));
  if (!Array.isArray(value) || value.some((item) =>
    !item || typeof item.id !== "string" || typeof item.date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(item.date) || !Number.isFinite(Date.parse(item.date)) ||
    typeof item.amount !== "number" || !Number.isFinite(item.amount) || item.amount <= 0
  )) throw new Error("အကြွေးဆပ်မှတ်တမ်း မမှန်ပါ။");
  if (new Set(value.map((item) => item.id)).size !== value.length)
    throw new Error("အကြွေးဆပ်မှတ်တမ်း ထပ်နေပါသည်။");
  return value;
}
export function paymentBalance(row: Row) {
  const total = round(Number(row["qty"]) * Number(row["price"]));
  const type = row["paymentType"];
  if (type === undefined || type === "") {
    if (row["initialPaid"] !== undefined || row["repayments"] !== undefined)
      throw new Error("ငွေပေးချေမှုပုံစံ ရွေးပါ။");
    return { type: "unknown", paid: 0, due: 0, total };
  }
  if (type !== "cash" && type !== "credit") throw new Error("ငွေပေးချေမှုပုံစံ မမှန်ပါ။");
  if (!Number.isFinite(total) || total < 0) throw new Error("ကျသင့်ငွေ မမှန်ပါ။");
  if (type === "cash") {
    if (repayments(row).length) throw new Error("အကြွေးဆပ်မှတ်တမ်းရှိသော အရောင်းကို လက်ငင်းပြောင်း၍မရပါ။");
    return { type, paid: total, due: 0, total };
  }
  if (!String(row["customer"] ?? "").trim()) throw new Error("အကြွေးအရောင်းအတွက် ဖောက်သည်အမည် ဖြည့်ပါ။");
  const initial = Number(row["initialPaid"] ?? 0);
  if (!Number.isFinite(initial) || initial < 0) throw new Error("လက်ခံရရှိငွေ မှန်ကန်စွာ ဖြည့်ပါ။");
  const paid = round(repayments(row).reduce((sum, item) => sum + item.amount, initial));
  if (paid > total) throw new Error("လက်ခံရရှိငွေသည် ကျသင့်ငွေထက် မပိုရပါ။");
  return { type, total, paid, due: round(total - paid) };
}
export function addRepayment(row: Row, payment: Repayment): Row {
  if (paymentBalance(row).type !== "credit") throw new Error("အကြွေးအရောင်းကိုသာ ဆပ်ငွေထည့်နိုင်ပါသည်။");
  const next = { ...row, repayments: JSON.stringify([...repayments(row), payment]) };
  paymentBalance(next);
  return next;
}
export function paymentLabel(row: Row) {
  const balance = paymentBalance(row);
  return balance.type === "cash" ? "လက်ငင်း" : balance.type === "credit"
    ? balance.due > 0 ? "အကြွေး" : "အကြွေးကျေပြီး" : "မသတ်မှတ်ရသေး";
}