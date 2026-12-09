// Screenshot every slide and step of presentation/slides.html with headless Chrome (CDP, no dependencies).
// Usage: node presentation/qa/deck_shots.mjs [width height]   -> presentation/qa/shots/NN-SS.png
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME || "/home/kacperzaleski/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome";
const [W, H] = [Number(process.argv[2] || 1920), Number(process.argv[3] || 1080)];
const OUT = join(HERE, "shots");
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = 9800 + Math.floor(Math.random() * 150);
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "deck-"))}`,
  "--no-first-run", "--hide-scrollbars", "--force-color-profile=srgb", "about:blank"], { stdio: "ignore" });
async function json(path, method = "GET") {
  for (let i = 0; i < 80; i++) { try { const r = await fetch(`http://127.0.0.1:${port}${path}`, { method }); if (r.ok) return r.json(); } catch {} await sleep(100); }
  throw new Error("no chrome");
}
const target = await json("/json/new?about:blank", "PUT");
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0; const pending = new Map(); const errors = [];
ws.addEventListener("message", (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); }
  if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description);
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
});
const send = (method, params = {}) => new Promise((ok) => { const i = ++id; pending.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true })).result.value;
await send("Runtime.enable"); await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: pathToFileURL(resolve(HERE, "..", "slides.html")).href });
await sleep(2500);
const n = await ev("document.querySelectorAll('.slide').length");
for (let s = 0; s < n; s++) {
  const k = await ev(`(document.querySelector('.slide.is-active').dataset.steps||'0').split(',').length`);
  for (let f = 0; f < k; f++) {
    await sleep(1300);
    const { data } = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(OUT, `${String(s + 1).padStart(2, "0")}-${f}.png`), Buffer.from(data, "base64"));
    await ev(`document.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowRight'}))`);
  }
}
console.log(`${n} slides, ${errors.length} errors`, errors.slice(0, 5));
ws.close(); chrome.kill();
