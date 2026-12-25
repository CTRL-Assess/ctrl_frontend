/** Opens the print window for some plain text, where it can be saved as a PDF. */
export function printText(title: string, text: string) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  Object.assign(frame.style, { position: "fixed", width: "0", height: "0", border: "0" });
  document.body.append(frame);
  const page = frame.contentDocument!;
  page.title = title;
  const heading = page.createElement("h1");
  heading.textContent = title;
  heading.style.fontSize = "20px";
  const body = page.createElement("p");
  body.textContent = text;
  Object.assign(body.style, { whiteSpace: "pre-wrap", overflowWrap: "anywhere", lineHeight: "1.6" });
  Object.assign(page.body.style, { fontFamily: "Arial, sans-serif", fontSize: "14px" });
  page.body.append(heading, body);
  // Removing it any sooner closes the print window in some browsers.
  window.addEventListener("focus", () => frame.remove(), { once: true });
  frame.contentWindow!.focus();
  frame.contentWindow!.print();
}
