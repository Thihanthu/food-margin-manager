/** Snapshot only the mounted, authorized view; never read business storage here. */
export function createPrintSnapshot(
  source: HTMLElement,
  title: string,
  appName: string,
): HTMLElement {
  const report = document.createElement("section");
  report.className = "print-report";
  const heading = document.createElement("h1");
  heading.textContent = `${appName} — ${title}`;
  const time = document.createElement("p");
  time.textContent = new Date().toLocaleString("en-GB");
  const content = source.cloneNode(true) as HTMLElement;
  const originals = source.querySelectorAll("input, select, textarea");
  content.querySelectorAll("input, select, textarea").forEach((node, index) => {
    const original = originals[index];
    const text = document.createElement("span");
    if (original instanceof HTMLSelectElement)
      text.textContent = original.selectedOptions[0]?.textContent ?? "";
    else if (original instanceof HTMLInputElement || original instanceof HTMLTextAreaElement)
      text.textContent = original.type === "password" ? "" : original.value;
    node.replaceWith(text);
  });
  content
    .querySelectorAll(
      "form, button, nav, [data-print-exclude], [role='status'], [role='alert'], svg, datalist",
    )
    .forEach((node) => node.remove());
  content.removeAttribute("id");
  content.querySelectorAll("[id]").forEach((node) => node.removeAttribute("id"));
  report.append(heading, time, content);
  return report;
}

export function printSection(source: HTMLElement, title: string, appName: string): void {
  document.querySelector(".print-report")?.remove();
  const report = createPrintSnapshot(source, title, appName);
  document.body.append(report);
  const cleanup = () => report.remove();
  window.addEventListener("afterprint", cleanup, { once: true });
  try {
    window.print();
  } catch {
    cleanup();
  }
}
