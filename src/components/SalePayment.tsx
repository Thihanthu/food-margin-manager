import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DecimalInput } from "@/components/DecimalInput";
import { addRepayment, paymentBalance, paymentLabel, repayments } from "@/lib/sale-payments";
import { localDateTime } from "@/lib/offline-access";
import { ks, uid, type Row } from "@/lib/store";

export function SalePaymentFields({ row, change }: { row: Row; change: (row: Row) => void }) {
  return <div className="space-y-3">
    <label className="block space-y-2">
      <span className="block">ငွေပေးချေမှုပုံစံ</span>
      <select aria-label="ငွေပေးချေမှုပုံစံ" required value={String(row["paymentType"] ?? "")}
        onChange={(e) => change({ ...row, paymentType: e.target.value })}
        className="w-full rounded-md border bg-background p-3">
        <option value="">ရွေးပါ</option><option value="cash">လက်ငင်း</option><option value="credit">အကြွေး</option>
      </select>
    </label>
    {row["paymentType"] === "credit" && <label className="block space-y-2">
      <span className="block">အရောင်းချိန် လက်ခံရရှိငွေ</span>
      <DecimalInput required aria-label="အရောင်းချိန် လက်ခံရရှိငွေ" value={row["initialPaid"] ?? 0}
        onValueChange={(value) => change({ ...row, initialPaid: value })}
        className="w-full rounded-md border bg-background p-3" />
      <span className="block text-xs text-muted-foreground">မပေးရသေးလျှင် 0 ဖြည့်ပါ။ ဖောက်သည်အမည် လိုအပ်ပါသည်။</span>
    </label>}
  </div>;
}

export function SalePaymentRecord({ row, save }: { row: Row; save: (row: Row) => void }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => localDateTime().date);
  const [error, setError] = useState("");
  const balance = paymentBalance(row);
  const history = repayments(row);
  return <div className="space-y-3 rounded-lg border p-3">
    <p className="font-medium">ငွေပေးချေမှု: {paymentLabel(row)}</p>
    {balance.type !== "unknown" && <p className="text-sm">လက်ခံရရှိငွေ: {ks(balance.paid)} · ရရန်ကျန်ငွေ: {ks(balance.due)}</p>}
    {balance.type === "unknown" && <div data-print-exclude className="flex flex-wrap gap-2">
      <Button size="sm" variant="outline" onClick={() => { try { save({ ...row, paymentType: "cash" }); setError(""); } catch (e) { setError(e instanceof Error ? e.message : "သိမ်းမရပါ။"); } }}>လက်ငင်းသတ်မှတ်ရန်</Button>
      <Button size="sm" variant="outline" onClick={() => { try { save({ ...row, paymentType: "credit", initialPaid: 0 }); setError(""); } catch (e) { setError(e instanceof Error ? e.message : "သိမ်းမရပါ။"); } }}>အကြွေးသတ်မှတ်ရန်</Button>
    </div>}
    {history.length > 0 && <ul className="space-y-1 text-sm">{history.map((item) => <li key={item.id}>{item.date} · အကြွေးဆပ်ငွေ {ks(item.amount)}</li>)}</ul>}
    {balance.type === "credit" && balance.due > 0 && !open && <Button size="sm" variant="outline" onClick={() => setOpen(true)}>အကြွေးဆပ်ငွေထည့်ရန်</Button>}
    {open && balance.due > 0 && <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => {
      e.preventDefault();
      try { save(addRepayment(row, { id: uid(), date, amount: Number(amount) })); setOpen(false); setAmount(""); setError(""); }
      catch (e) { setError(e instanceof Error ? e.message : "သိမ်းမရပါ။"); }
    }}>
      <label className="space-y-1"><span className="block">အကြွေးဆပ်ရက်</span><input required aria-label="အကြွေးဆပ်ရက်" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-md border bg-background p-2" /></label>
      <label className="space-y-1"><span className="block">ဆပ်ငွေ (ကျပ်)</span><DecimalInput required aria-label="ဆပ်ငွေ (ကျပ်)" value={amount} onValueChange={setAmount} className="w-full rounded-md border bg-background p-2" /></label>
      <Button type="submit" size="sm">ဆပ်ငွေသိမ်းရန်</Button><Button type="button" size="sm" variant="outline" onClick={() => { setOpen(false); setError(""); }}>မလုပ်တော့ပါ</Button>
    </form>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </div>;
}