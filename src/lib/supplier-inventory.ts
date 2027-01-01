import { uid, type Row } from "./store";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const stockKey = "biz:stock";
const ledgerKey = "biz:supplierLedger";

function readRows(storage: StorageLike, key: string): Row[] {
  const raw = storage.getItem(key);
  if (raw === null) return [];
  const value: unknown = JSON.parse(raw);
  if (
    !Array.isArray(value) ||
    value.some((row) => !row || typeof row !== "object" || typeof row.id !== "string")
  )
    throw new Error("ကုန်ပစ္စည်း သို့မဟုတ် ကုန်သည်စာရင်းဖတ်မရပါ။");
  return value as Row[];
}

function saveRows(storage: StorageLike, updates: Array<[string, Row[]]>) {
  const previous = updates.map(([key]) => [key, storage.getItem(key)] as const);
  try {
    for (const [key, rows] of updates) storage.setItem(key, JSON.stringify(rows));
  } catch (error) {
    let rollbackFailed = false;
    for (const [key, value] of previous) {
      try {
        if (value === null) storage.removeItem(key);
        else storage.setItem(key, value);
      } catch {
        rollbackFailed = true;
      }
    }
    if (rollbackFailed)
      throw new Error("စာရင်းသိမ်းရာတွင် အမှားဖြစ်ပြီး ယခင်ဒေတာပြန်ထားမရပါ။", { cause: error });
    throw error;
  }
}

function notifyTablesChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event("biz:changed"));
}

function normalize(value: unknown) {
  return String(value ?? "")
    .trim()
    .normalize("NFC")
    .toLocaleLowerCase();
}

function rounded(value: number) {
  return Math.round(value * 1e9) / 1e9;
}

export function saveSupplierPurchase(purchase: Row, storage: StorageLike = localStorage): Row {
  const item = String(purchase["item"] ?? "").trim();
  const unit = String(purchase["unit"] ?? "").trim();
  const quantity = Number(purchase["qty"]);
  const unitPrice = Number(purchase["unitPrice"]);
  if (
    !item ||
    !unit ||
    !Number.isFinite(quantity) ||
    quantity <= 0 ||
    !Number.isFinite(unitPrice) ||
    unitPrice < 0
  )
    throw new Error("ဝယ်ယူသောပစ္စည်း၊ ယူနစ်၊ အရေအတွက်နှင့် တစ်ခုဈေးကို စစ်ဆေးပါ။");

  const stock = readRows(storage, stockKey);
  const entries = readRows(storage, ledgerKey);
  const matches = stock.filter(
    (row) =>
      normalize(row["name"]) === normalize(item) && normalize(row["unit"]) === normalize(unit),
  );
  if (matches.length > 1)
    throw new Error("အမည်နှင့် ယူနစ်တူသော ကုန်ပစ္စည်းစာရင်းများ အများကြီးရှိနေပါသည်။ အရင်ရှင်းလင်းပါ။");

  const existing = matches[0];
  const stockId = existing?.id ?? uid();
  if (entries.some((entry) => entry.id === purchase.id))
    throw new Error("ဤကုန်သည်လယ်ဂျာစာရင်း ရှိပြီးသားဖြစ်နေပါသည်။");

  const linkedPurchases = entries.filter(
    (entry) => entry["kind"] === "purchase" && entry["stockId"] === stockId,
  );
  const firstLinkedPurchase = linkedPurchases[0];
  const baselineUnitCost = firstLinkedPurchase
    ? Number(firstLinkedPurchase["baselineUnitCost"] ?? 0)
    : Number(existing?.["unitCost"] ?? 0);
  const baselineSupplier = firstLinkedPurchase
    ? String(firstLinkedPurchase["baselineSupplier"] ?? "")
    : String(existing?.["supplier"] ?? "");

  const stockRow: Row = existing
    ? {
        ...existing,
        qty: rounded(Number(existing["qty"] ?? 0) + quantity),
        unitCost: unitPrice,
        supplier: String(purchase["supplier"] ?? ""),
      }
    : {
        id: stockId,
        name: item,
        unit,
        qty: rounded(quantity),
        min: 0,
        unitCost: unitPrice,
        supplier: String(purchase["supplier"] ?? ""),
      };
  if (!Number.isFinite(Number(stockRow["qty"]))) throw new Error("လက်ရှိကုန်ပစ္စည်းလက်ကျန်ကို ဖတ်မရပါ။");

  const savedPurchase: Row = {
    ...purchase,
    item,
    unit,
    qty: quantity,
    unitPrice,
    stockId,
    baselineUnitCost,
    baselineSupplier,
  };
  const nextStock = existing
    ? stock.map((row) => (row.id === stockId ? stockRow : row))
    : [...stock, stockRow];

  saveRows(storage, [
    [stockKey, nextStock],
    [ledgerKey, [...entries, savedPurchase]],
  ]);
  notifyTablesChanged();
  return savedPurchase;
}

export function deleteSupplierEntry(entryId: string, storage: StorageLike = localStorage) {
  const stock = readRows(storage, stockKey);
  const entries = readRows(storage, ledgerKey);
  const entry = entries.find((row) => row.id === entryId);
  if (!entry) throw new Error("ကုန်သည်လယ်ဂျာစာရင်းကို ရှာမတွေ့ပါ။");
  const nextEntries = entries.filter((row) => row.id !== entryId);

  if (entry["kind"] !== "purchase" || typeof entry["stockId"] !== "string") {
    saveRows(storage, [[ledgerKey, nextEntries]]);
    notifyTablesChanged();
    return;
  }

  const stockIndex = stock.findIndex((row) => row.id === entry["stockId"]);
  if (stockIndex < 0) throw new Error("ဝယ်ယူမှုနှင့် ချိတ်ထားသော ကုန်ပစ္စည်းစာရင်း မရှိတော့ပါ။");
  const stockRow = stock[stockIndex];
  if (!stockRow) throw new Error("ကုန်ပစ္စည်းလက်ကျန်ကို ဖတ်မရပါ။");

  const oldQuantity = Number(stockRow["qty"]);
  const purchaseQuantity = Number(entry["qty"]);
  if (!Number.isFinite(oldQuantity) || !Number.isFinite(purchaseQuantity) || purchaseQuantity <= 0)
    throw new Error("ပြန်နုတ်ရမည့် ကုန်ပစ္စည်းလက်ကျန်ကို ဖတ်မရပါ။");
  const remainingQuantity = rounded(oldQuantity - purchaseQuantity);
  if (remainingQuantity < 0) throw new Error("ဤဝယ်ယူမှုမှ ပစ္စည်းအချို့ကို သုံးပြီးဖြစ်သောကြောင့် စာရင်းကို ဖျက်မရပါ။");

  const remainingPurchases = nextEntries.filter(
    (row) => row["kind"] === "purchase" && row["stockId"] === entry["stockId"],
  );
  const latestPurchase = remainingPurchases.at(-1);
  const firstPurchase = entries.find(
    (row) => row["kind"] === "purchase" && row["stockId"] === entry["stockId"],
  );
  const baseline = firstPurchase ?? entry;
  const nextStockRow: Row = {
    ...stockRow,
    qty: Math.max(0, remainingQuantity),
    unitCost: latestPurchase
      ? Number(latestPurchase["unitPrice"])
      : Number(baseline["baselineUnitCost"] ?? 0),
    supplier: latestPurchase
      ? String(latestPurchase["supplier"] ?? "")
      : String(baseline["baselineSupplier"] ?? ""),
  };

  saveRows(storage, [
    [stockKey, stock.map((row, index) => (index === stockIndex ? nextStockRow : row))],
    [ledgerKey, nextEntries],
  ]);
  notifyTablesChanged();
}
