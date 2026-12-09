// Screenshot a scripted Atlas demo from a running dev server (default http://localhost:5173).
// Usage: node presentation/qa/atlas_shots.mjs <steps.json> <outdir>
// steps.json: [{ "name": "...", "url": "?finding=pushback", "js": ["...", ...], "wait": 1500 }, ...]
// A step without "url" continues on the current page; each "js" entry runs in order with 600 ms in between.
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync, mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const CHROME = process.env.CHROME || "/home/kacperzaleski/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome";
const BASE = process.env.ATLAS || "http://localhost:5173/";
const [stepsFile, outdir] = process.argv.slice(2);
mkdirSync(outdir, { recursive: true });
const steps = JSON.parse(readFileSync(stepsFile, "utf8"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = 9700 + Math.floor(Math.random() * 90);
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "atlas-"))}`,
  "--no-first-run", "--hide-scrollbars", "--force-color-profile=srgb", "about:blank"], { stdio: "ignore" });
async function json(p, m = "GET") { for (let i = 0; i < 80; i++) { try { const r = await fetch(`http://127.0.0.1:${port}${p}`, { method: m }); if (r.ok) return r.json(); } catch {} await sleep(100); } throw new Error("no chrome"); }
const t = await json("/json/new?about:blank", "PUT");
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener("open", r));
let id = 0; const pend = new Map(); const errors = [];
ws.addEventListener("message", (e) => { const m = JSON.parse(e.data);
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); }
  if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description?.slice(0, 200)); });
const send = (method, params = {}) => new Promise((ok) => { const i = ++id; pend.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result;
await send("Runtime.enable"); await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1600, height: 900, deviceScaleFactor: 1.25, mobile: false });
await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });
for (const s of steps) {
  if (s.url !== undefined) { await send("Page.navigate", { url: new URL(s.url, BASE).href }); await sleep(3500); }
  for (const js of s.js || []) { const r = await ev(js); if (r?.value !== undefined) console.log(`  ${s.name}: ${JSON.stringify(r.value).slice(0, 300)}`); await sleep(600); }
  await sleep(s.wait ?? 1200);
  if (s.name) { const { data } = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(outdir, `${s.name}.png`), Buffer.from(data, "base64")); console.log("shot", s.name); }
}
console.log("errors:", errors.length, errors.slice(0, 3));
ws.close(); chrome.kill();
