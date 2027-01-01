import { describe, expect, it } from "vitest";
import { deleteSupplierEntry, saveSupplierPurchase } from "@/lib/supplier-inventory";
import type { Row } from "@/lib/store";

function createStorage(stock: Row[] = []) {
  const values = new Map<string, string>([
    ["biz:stock", JSON.stringify(stock)],
    ["biz:supplierLedger", "[]"],
  ]);
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
    rows: (key: string) => JSON.parse(values.get(key) ?? "[]") as Row[],
    raw: (key: string) => values.get(key) ?? null,
  };
}

function purchase(id: string, item: string, unit: string, qty: number, unitPrice: number): Row {
  return {
    id,
    date: "2026-12-05",
    time: "10:00",
    supplierId: "supplier-1",
    supplier: "Supplier",
    kind: "purchase",
    item,
    unit,
    qty,
    unitPrice,
    amount: qty * unitPrice,
    paid: 0,
  };
}

describe("Supplier purchases update inventory", () => {
  it("adds a newly purchased item to stock and links the ledger entry", () => {
    const storage = createStorage();

    const saved = saveSupplierPurchase(purchase("purchase-1", "Rice", "kg", 5, 120), storage);

    expect(storage.rows("biz:stock")).toEqual([
      {
        id: saved["stockId"],
        name: "Rice",
        unit: "kg",
        qty: 5,
        min: 0,
        unitCost: 120,
        supplier: "Supplier",
      },
    ]);
    expect(storage.rows("biz:supplierLedger")).toEqual([saved]);
  });

  it("adds quantities to the matching item and uses the latest purchase price", () => {
    const storage = createStorage([
      { id: "rice", name: "Rice", unit: "kg", qty: 4, min: 1, unitCost: 100 },
    ]);

    saveSupplierPurchase(purchase("purchase-1", " rice ", "KG", 2.5, 125), storage);

    expect(storage.rows("biz:stock")).toEqual([
      {
        id: "rice",
        name: "Rice",
        unit: "kg",
        qty: 6.5,
        min: 1,
        unitCost: 125,
        supplier: "Supplier",
      },
    ]);
  });

  it("keeps the same named item in a different unit as separate stock", () => {
    const storage = createStorage([
      { id: "rice-bag", name: "Rice", unit: "bag", qty: 2, min: 0, unitCost: 30000 },
    ]);

    saveSupplierPurchase(purchase("purchase-kg", "Rice", "kg", 5, 120), storage);

    expect(storage.rows("biz:stock")).toHaveLength(2);
    expect(storage.rows("biz:stock").map((row) => row["unit"])).toEqual(["bag", "kg"]);
  });

  it("reverses a deleted purchase and restores the previous purchase price", () => {
    const storage = createStorage([
      { id: "rice", name: "Rice", unit: "kg", qty: 10, min: 1, unitCost: 80 },
    ]);
    saveSupplierPurchase(purchase("purchase-1", "Rice", "kg", 5, 100), storage);
    saveSupplierPurchase(purchase("purchase-2", "Rice", "kg", 2, 130), storage);

    deleteSupplierEntry("purchase-2", storage);

    expect(storage.rows("biz:stock")[0]).toMatchObject({ qty: 15, unitCost: 100 });
    expect(storage.rows("biz:supplierLedger").map((row) => row.id)).toEqual(["purchase-1"]);

    deleteSupplierEntry("purchase-1", storage);
    expect(storage.rows("biz:stock")[0]).toMatchObject({ qty: 10, unitCost: 80 });
  });

  it("refuses to delete a purchase if the received stock has already been used", () => {
    const storage = createStorage([
      { id: "rice", name: "Rice", unit: "kg", qty: 0, min: 0, unitCost: 80 },
    ]);
    saveSupplierPurchase(purchase("purchase-1", "Rice", "kg", 5, 100), storage);
    storage.setItem("biz:stock", JSON.stringify([{ ...storage.rows("biz:stock")[0], qty: 2 }]));
    const beforeLedger = storage.raw("biz:supplierLedger");

    expect(() => deleteSupplierEntry("purchase-1", storage)).toThrow(
      "ဤဝယ်ယူမှုမှ ပစ္စည်းအချို့ကို သုံးပြီးဖြစ်သောကြောင့် စာရင်းကို ဖျက်မရပါ။",
    );
    expect(storage.raw("biz:supplierLedger")).toBe(beforeLedger);
    expect(storage.rows("biz:stock")[0]?.["qty"]).toBe(2);
  });

  it("rejects ambiguous duplicate inventory matches without saving anything", () => {
    const storage = createStorage([
      { id: "rice-1", name: "Rice", unit: "kg", qty: 1, min: 0, unitCost: 80 },
      { id: "rice-2", name: "rice", unit: "KG", qty: 2, min: 0, unitCost: 90 },
    ]);
    const beforeStock = storage.raw("biz:stock");

    expect(() =>
      saveSupplierPurchase(purchase("purchase-1", "Rice", "kg", 1, 100), storage),
    ).toThrow("အမည်နှင့် ယူနစ်တူသော ကုန်ပစ္စည်းစာရင်းများ အများကြီးရှိနေပါသည်။ အရင်ရှင်းလင်းပါ။");
    expect(storage.raw("biz:stock")).toBe(beforeStock);
    expect(storage.rows("biz:supplierLedger")).toEqual([]);
  });

  it("rolls inventory back if the corresponding supplier ledger cannot be saved", () => {
    const storage = createStorage([{ id: "rice", name: "Rice", unit: "kg", qty: 4, min: 0 }]);
    let failLedgerWrite = true;
    const transactionalStorage = {
      getItem: storage.getItem,
      removeItem: storage.removeItem,
      setItem: (key: string, value: string) => {
        if (key === "biz:supplierLedger" && failLedgerWrite) {
          failLedgerWrite = false;
          throw new Error("storage full");
        }
        storage.setItem(key, value);
      },
    };
    const beforeStock = storage.raw("biz:stock");

    expect(() =>
      saveSupplierPurchase(purchase("purchase-1", "Rice", "kg", 2, 100), transactionalStorage),
    ).toThrow("storage full");
    expect(storage.raw("biz:stock")).toBe(beforeStock);
    expect(storage.rows("biz:supplierLedger")).toEqual([]);
  });
});
