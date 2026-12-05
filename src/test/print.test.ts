import { expect, it } from "vitest";
import { createPrintSnapshot } from "@/lib/print";

it("prints mounted staff fields without fetching owner records or credentials", () => {
  localStorage.setItem("biz:suppliers", JSON.stringify([{ phone: "private-contact" }]));
  const source = document.createElement("main");
  source.innerHTML =
    '<article>ဆန် <input value="0.0001" /></article><form><input type="password" value="private-password" /></form><div data-print-exclude>draft</div>';
  const result = createPrintSnapshot(source, "လက်ကျန်", "ဆိုင်");
  expect(result.textContent).toContain("0.0001");
  expect(result.textContent).not.toContain("private-contact");
  expect(result.textContent).not.toContain("private-password");
  expect(result.textContent).not.toContain("draft");
});
