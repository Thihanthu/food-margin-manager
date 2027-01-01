import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  getTelegramAppToken,
  isTelegramOrder,
  setTelegramAppToken,
  telegramOrderToSale,
} from "@/lib/telegram-orders";
import type { Row } from "@/lib/store";

export function TelegramOrderSync({ rows, save }: { rows: Row[]; save: (rows: Row[]) => void }) {
  const [token, setToken] = useState(getTelegramAppToken());
  const [code, setCode] = useState("");
  const [available, setAvailable] = useState<boolean | null>(null);
  const [sourceReady, setSourceReady] = useState<boolean | null>(null);
  const [message, setMessage] = useState("");
  const rowsRef = useRef(rows);
  const syncing = useRef(false);
  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);

  useEffect(() => {
    let active = true;
    fetch("/api/health")
      .then((response) => {
        if (active) setAvailable(response.ok);
      })
      .catch(() => {
        if (active) setAvailable(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const sync = useCallback(async () => {
    if (!token || syncing.current) return;
    syncing.current = true;
    try {
      const response = await fetch("/api/orders/pending", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const result: unknown = await response.json();
      if (!response.ok)
        throw new Error(
          result &&
            typeof result === "object" &&
            "error" in result &&
            typeof result.error === "string"
            ? result.error
            : "Telegram အော်ဒါများ ဖတ်မရပါ။",
        );
      if (
        !result ||
        typeof result !== "object" ||
        !("orders" in result) ||
        !Array.isArray(result.orders)
      )
        throw new Error("Telegram အော်ဒါတုံ့ပြန်ချက် မမှန်ပါ။");
      const orders = result.orders;
      if (!orders.every(isTelegramOrder)) throw new Error("Telegram အော်ဒါဒေတာ မမှန်ပါ။");
      setSourceReady("sourceReady" in result && result.sourceReady === true);
      if (!orders.length) {
        setMessage("အတည်ပြုထားသော အော်ဒါအသစ် မရှိပါ။");
        return;
      }

      const existing = new Set(
        rowsRef.current
          .filter((row) => row["source"] === "telegram-order")
          .map((row) => String(row["telegramOrderId"] ?? "")),
      );
      const additions = orders
        .filter((order) => !existing.has(order.orderId))
        .map(telegramOrderToSale);
      if (additions.length) {
        save([...rowsRef.current, ...additions]);
        rowsRef.current = [...rowsRef.current, ...additions];
      }

      const acknowledged = await fetch("/api/orders/ack", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ orderIds: orders.map((order) => order.orderId) }),
      });
      if (!acknowledged.ok) throw new Error("အော်ဒါသိမ်းပြီးကြောင်း local service သို့ အတည်မပြုနိုင်ပါ။");
      setMessage(`${additions.length} ခုကို အရောင်းစာရင်းသို့ ထည့်ပြီးပါပြီ။`);
    } finally {
      syncing.current = false;
    }
  }, [save, token]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const run = () => {
      void sync().catch((error: unknown) => {
        if (!active) return;
        const text = error instanceof Error ? error.message : "အော်ဒါချိတ်ဆက်မရပါ။";
        if (text.includes("access token")) {
          setTelegramAppToken(null);
          setToken(null);
          setMessage("ချိတ်ဆက်မှု သက်တမ်းမရှိတော့ပါ။ ကွန်ပျူတာမှ pairing code အသစ်ယူပါ။");
        } else setMessage(text);
      });
    };
    run();
    const timer = window.setInterval(run, 15_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [sync, token]);

  async function pair(event: React.FormEvent) {
    event.preventDefault();
    setMessage("");
    try {
      const response = await fetch("/api/pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const result: unknown = await response.json();
      if (!response.ok)
        throw new Error(
          result &&
            typeof result === "object" &&
            "error" in result &&
            typeof result.error === "string"
            ? result.error
            : "App ချိတ်မရပါ။",
        );
      if (
        !result ||
        typeof result !== "object" ||
        !("token" in result) ||
        typeof result.token !== "string"
      )
        throw new Error("Local service တုံ့ပြန်ချက် မမှန်ပါ။");
      setTelegramAppToken(result.token);
      setToken(result.token);
      setCode("");
      setMessage("ချိတ်ဆက်ပြီးပါပြီ။ အတည်ပြုထားသော အော်ဒါများကို စစ်ဆေးနေပါသည်။");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "App ချိတ်မရပါ။");
    }
  }

  function disconnect() {
    setTelegramAppToken(null);
    setToken(null);
    setMessage("ချိတ်ဆက်မှုကို ဤစာမျက်နှာမှ ဖြုတ်ပြီးပါပြီ။");
  }

  return (
    <section className="space-y-3 rounded-lg border p-4">
      <div>
        <h3 className="font-semibold">Telegram bot အော်ဒါချိတ်ဆက်မှု</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          အတည်ပြုပြီးသားအော်ဒါများကို ၁၅ စက္ကန့်တိုင်း အရောင်းစာရင်းသို့ ထည့်ပါမည်။ ကုန်ကြမ်းနှင့် အမြတ်ကို မတွက်ပါ။
        </p>
      </div>
      {available === false && (
        <p className="text-sm text-muted-foreground">
          Local app မှ ဖွင့်ပါ။ ဖုန်းနှင့် ကွန်ပျူတာကို Wi-Fi တစ်ခုတည်းချိတ်ပြီး ကွန်ပျူတာတွင်{" "}
          <code>npm run local:start</code> လုပ်ပါ။
        </p>
      )}
      {!token && available !== false && (
        <form onSubmit={pair} className="flex flex-wrap gap-2">
          <label className="min-w-48 flex-1 space-y-1">
            <span className="text-sm">ကွန်ပျူတာရှိ pairing code</span>
            <input
              aria-label="Telegram pairing code"
              required
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
              className="w-full rounded-md border bg-background p-2"
            />
          </label>
          <Button type="submit" className="self-end">
            ချိတ်ဆက်ရန်
          </Button>
          <p className="w-full text-xs text-muted-foreground">
            စက်ထဲရှိ session တစ်ခုအတွက်သာ ချိတ်ဆက်ထားသည်။ Page ပြန်ဖွင့်ပြီးနောက် ပြန်ချိတ်ရန် ကွန်ပျူတာတွင်{" "}
            <code>npm run local:pair-code</code> လုပ်ပါ။
          </p>
        </form>
      )}
      {token && (
        <Button type="button" variant="outline" size="sm" onClick={disconnect}>
          ချိတ်ဆက်မှုဖြုတ်ရန်
        </Button>
      )}
      {sourceReady === false && (
        <p className="text-sm text-amber-700">Bot ၏ orders.json ဖိုင်ကို မတွေ့သေးပါ။</p>
      )}
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
    </section>
  );
}
