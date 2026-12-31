import { useEffect, useState } from "react";
import { Download, Check, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { registerOfflineApp, isPreviewHost } from "@/lib/pwa-registration";

interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallApp() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable" | "preview">("loading");
  const [help, setHelp] = useState(false);

  async function prepare() {
    setStatus("loading");
    try {
      const ready = await registerOfflineApp();
      const preview = !import.meta.env.PROD || window.self !== window.top || isPreviewHost(location.hostname);
      setStatus(preview ? "preview" : ready ? "ready" : "unavailable");
    } catch {
      setStatus("unavailable");
    }
  }

  useEffect(() => {
    void prepare();
    setInstalled(window.matchMedia("(display-mode: standalone)").matches);
    const capture = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    const complete = () => { setInstalled(true); setPrompt(null); setHelp(false); };
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", complete);
    window.addEventListener("online", prepare);
    return () => {
      window.removeEventListener("beforeinstallprompt", capture);
      window.removeEventListener("appinstalled", complete);
      window.removeEventListener("online", prepare);
    };
  }, []);

  async function install() {
    if (!prompt) { setHelp(!help); return; }
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      setPrompt(null);
      if (choice.outcome === "accepted") {
        setHelp(false);
        // Ask Chrome to retain local records; denial does not prevent installation.
        void navigator.storage?.persist?.().catch(() => false);
      }
    } catch { setHelp(true); }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 py-2 text-xs">
      {status === "preview" ? (
        <Button type="button" variant="outline" size="sm" asChild>
          <a href="https://food-margin-manager.lovable.app" target="_blank" rel="noopener noreferrer">
            <Download className="size-4" /> Chrome ဖြင့် ဖွင့်ရန်
          </a>
        </Button>
      ) : (
        <>
          {!installed && status === "ready" && (
            <Button type="button" variant="outline" size="sm" onClick={() => void install()}>
              <Download className="size-4" /> ဖုန်းထဲတင်ရန်
            </Button>
          )}
          <span role="status" className="flex items-center gap-1 text-muted-foreground">
            {status === "ready" ? <Check className="size-4 text-primary" /> : status === "loading" ? <LoaderCircle className="size-4 animate-spin" /> : null}
            {status === "ready" ? "အင်တာနက်မရှိဘဲ ပြန်ဖွင့်နိုင်ပါပြီ" : status === "loading" ? "အော့ဖ်လိုင်းအတွက် သိမ်းနေသည်…" : "အော့ဖ်လိုင်းအတွက် မသိမ်းရသေးပါ"}
          </span>
          {status === "unavailable" && <Button type="button" variant="ghost" size="sm" onClick={() => void prepare()}>ပြန်စစ်ရန်</Button>}
        </>
      )}
      {help && <p className="w-full text-muted-foreground">Chrome ⋮ မီနူးမှ “Install app” သို့မဟုတ် “Add to Home screen” ကို ရွေးပါ။</p>}
    </div>
  );
}