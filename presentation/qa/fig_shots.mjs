// Screenshot single story figures (element clip) for suppl.md.
// Usage: node presentation/qa/fig_shots.mjs <outdir> sweep:s1_layer_sweep catcos:s3_harm_types ...
import { spawn } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const HERE = dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME || "/home/kacperzaleski/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome";
const [outdir, ...jobs] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = 9950 + Math.floor(Math.random() * 40);
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "fig-"))}`,
  "--no-first-run", "--hide-scrollbars", "--force-color-profile=srgb", "about:blank"], { stdio: "ignore" });
async function json(p, m = "GET") { for (let i = 0; i < 80; i++) { try { const r = await fetch(`http://127.0.0.1:${port}${p}`, { method: m }); if (r.ok) return r.json(); } catch {} await sleep(100); } throw new Error("no chrome"); }
const t = await json("/json/new?about:blank", "PUT");
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener("open", r));
let id = 0; const pend = new Map();
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } });
const send = (method, params = {}) => new Promise((ok) => { const i = ++id; pend.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result.value;
await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1.5, mobile: false });
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });
await send("Page.navigate", { url: pathToFileURL(resolve(HERE, "../../phase2_ai/kacper/story/out/index.html")).href });
await sleep(2500);
for (const job of jobs) {
  const [chart, name] = job.split(":");
  await ev(`document.getElementById('fig-${chart}').scrollIntoView({block:'center'})`);
  await sleep(1500);
  const r = await ev(`(()=>{const b=document.getElementById('fig-${chart}').getBoundingClientRect();return {x:b.x,y:b.y+window.scrollY,w:b.width,h:b.height}})()`);
  const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: r.x - 8, y: r.y - 8, width: r.w + 16, height: r.h + 16, scale: 1 } });
  writeFileSync(join(outdir, `${name}.png`), Buffer.from(data, "base64"));
  console.log(name, Math.round(r.w), "x", Math.round(r.h));
}
ws.close(); chrome.kill();
