import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { printSection } from "@/lib/print";
import { loadAppSettings } from "@/lib/app-settings";

export function PrintButton({ title, sourceId }: { title: string; sourceId: string }) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      data-print-exclude
      onClick={() => {
        const source = document.getElementById(sourceId);
        if (source) printSection(source, title, loadAppSettings().appName);
      }}
    >
      <Printer className="size-4" /> ပုံနှိပ်ရန် / PDF
    </Button>
  );
}
