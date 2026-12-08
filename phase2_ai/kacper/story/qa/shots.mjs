// Screenshot + QA pass for the built page, over the Chrome DevTools Protocol (Node 22+, no packages).
//
//   node phase2_ai/kacper/story/qa/shots.mjs [page.html] [--only desktop-light,mobile-dark] [--no-steps] [--reduced-motion]
//
// Loads the page at 1440x900 and 390x844 in light and dark, scrolls to every scroll step and every
// standalone figure, saves screenshots to qa/shots/, exercises each interactive control once, and reports
// console errors and horizontal overflow. Exit code 1 on errors or overflow.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, rmSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME || "/home/kacperzaleski/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome";
const args = process.argv.slice(2);
const onlyArg = args.includes("--only") ? args[args.indexOf("--only") + 1].split(",") : null;
const positional = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--only");
const pagePath = resolve(positional[0] || join(HERE, "..", "out", "index.html"));
const noSteps = args.includes("--no-steps");
const reduced = args.includes("--reduced-motion"); // emulate prefers-reduced-motion: reduce
const OUT = join(HERE, "shots");
mkdirSync(OUT, { recursive: true });

const CONFIGS = [
  { name: "desktop-light", width: 1440, height: 900, dark: false },
  { name: "desktop-dark", width: 1440, height: 900, dark: true },
  { name: "mobile-light", width: 390, height: 844, dark: false },
  { name: "mobile-dark", width: 390, height: 844, dark: true },
].filter((c) => !onlyArg || onlyArg.includes(c.name));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = 9300 + Math.floor(Math.random() * 500);
const profile = mkdtempSync(join(tmpdir(), "story-shots-"));
const chrome = spawn(CHROME, [
  "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "--force-color-profile=srgb", "about:blank",
], { stdio: "ignore" });

async function json(path, method = "GET") {
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}${path}`, { method });
      if (r.ok) return await r.json();
    } catch { /* not up yet */ }
    await sleep(100);
  }
  throw new Error(`Chrome did not answer on ${path}`);
}

function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
  const listeners = [];
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve: ok, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? reject(new Error(msg.error.message)) : ok(msg.result);
    } else if (msg.method) listeners.forEach((fn) => fn(msg));
  });
  return new Promise((ready) => ws.addEventListener("open", () => ready({
    send: (method, params = {}) => new Promise((ok, reject) => {
      const i = ++id;
      pending.set(i, { resolve: ok, reject });
      ws.send(JSON.stringify({ id: i, method, params }));
    }),
    on: (fn) => listeners.push(fn),
    close: () => ws.close(),
  })));
}

async function evaluate(cdp, expression) {
  const r = await cdp.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(`${expression.slice(0, 80)}…: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
  return r.result.value;
}

async function shot(cdp, file) {
  const { data } = await cdp.send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(OUT, file), Buffer.from(data, "base64"));
}

const report = {};
try {
  await json("/json/version");
  const target = await json("/json/new?about:blank", "PUT");
  const cdp = await connect(target.webSocketDebuggerUrl);
  const errors = [];
  cdp.on((m) => {
    if (m.method === "Runtime.exceptionThrown") errors.push(`exception: ${m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text}`);
    if (m.method === "Runtime.consoleAPICalled" && (m.params.type === "error" || m.params.type === "warning"))
      errors.push(`console.${m.params.type}: ${m.params.args.map((a) => a.value ?? a.description).join(" ")}`);
    if (m.method === "Log.entryAdded" && m.params.entry.level === "error") errors.push(`log: ${m.params.entry.text}`);
  });
  await cdp.send("Runtime.enable");
  await cdp.send("Log.enable");
  await cdp.send("Page.enable");

  for (const cfg of CONFIGS) {
    errors.length = 0;
    const mobile = cfg.width < 600;
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: cfg.width, height: cfg.height, deviceScaleFactor: 1, mobile });
    await cdp.send("Emulation.setEmulatedMedia", { features: [
      { name: "prefers-color-scheme", value: cfg.dark ? "dark" : "light" },
      { name: "prefers-reduced-motion", value: reduced ? "reduce" : "no-preference" },
    ] });
    await cdp.send("Page.navigate", { url: pathToFileURL(pagePath).href });
    await sleep(1800);
    // a theme stored by the previous config's toggle test would override the emulated colour scheme
    if (await evaluate(cdp, "(() => { const had = localStorage.length > 0; localStorage.clear(); return had; })()")) {
      await cdp.send("Page.reload", {});
      await sleep(1800);
    }
    const themeNow = await evaluate(cdp, "document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')");
    if (themeNow !== (cfg.dark ? "dark" : "light")) errors.push(`theme is ${themeNow}, expected ${cfg.dark ? "dark" : "light"}`);
    let n = 0;
    const tag = (s) => `${cfg.name}-${String(++n).padStart(2, "0")}-${s}.png`;
    await shot(cdp, tag("hero"));

    // every scroll step: put its top just below the trigger line, wait for transitions
    if (!noSteps) {
      const steps = await evaluate(cdp, `[...document.querySelectorAll('.step')].map((s, i) => ({ i, sec: s.closest('section')?.id || '?', k: [...s.parentNode.children].indexOf(s) }))`);
      for (const s of steps) {
        await evaluate(cdp, `(() => { const el = document.querySelectorAll('.step')[${s.i}]; const r = el.getBoundingClientRect();
          const line = innerHeight * ${mobile ? 0.7 : 0.5}; window.scrollBy(0, r.top - line + 40); return true; })()`);
        await sleep(1500);
        await shot(cdp, tag(`${s.sec}-step${s.k}`));
      }
    }
    // standalone figures
    const figs = await evaluate(cdp, `[...document.querySelectorAll('figure.fig')].filter(f => !f.closest('.scrolly__graphic')).map(f => f.id)`);
    for (const id of figs) {
      await evaluate(cdp, `document.getElementById('${id}').scrollIntoView({block: 'start'}); window.scrollBy(0, -60); true`);
      await sleep(1600);
      await shot(cdp, tag(id));
    }

    // interactions: each control once
    const interactions = await evaluate(cdp, `(async () => {
      const wait = (ms) => new Promise(r => setTimeout(r, ms));
      const out = [];
      const fire = (el, type) => el.dispatchEvent(new Event(type, { bubbles: true }));
      for (const input of document.querySelectorAll('.controls input[type=range]')) {
        const fig = input.closest('figure').id;
        input.value = input.min; fire(input, 'input'); await wait(80);
        input.value = input.max; fire(input, 'input'); await wait(80);
        out.push(fig + ': slider ' + input.closest('label').textContent.trim().slice(0, 20));
      }
      for (const b of document.querySelectorAll('.seg button, .chip, .switch')) { b.click(); await wait(60); }
      out.push('buttons clicked: ' + document.querySelectorAll('.seg button, .chip, .switch').length);
      const play = document.querySelector('.play-btn'); if (play) { play.click(); await wait(600); play.click(); out.push('play'); }
      const pause = document.querySelector('.flow-pause'); if (pause && !pause.hidden) { pause.click(); await wait(100); pause.click(); out.push('flow pause'); }
      let tables = 0;
      for (const t of document.querySelectorAll('.table-toggle[aria-expanded], .table-toggle[aria-haspopup]')) {
        t.click(); await wait(50);
        const dlg = document.getElementById('table-dialog');
        if (dlg.open) { if (dlg.querySelectorAll('tbody tr').length) tables++; dlg.close(); }
        else { const v = t.closest('figure').querySelector('.table-view'); if (v && v.querySelectorAll('tbody tr').length) tables++; t.click(); }
      }
      out.push('tables with rows: ' + tables + ' of ' + document.querySelectorAll('.table-toggle[aria-expanded], .table-toggle[aria-haspopup]').length);
      document.querySelector('.theme-toggle').click(); await wait(300); document.querySelector('.theme-toggle').click(); await wait(300);
      out.push('theme toggled twice');
      return out;
    })()`);

    const overflow = await evaluate(cdp, `(() => {
      const de = document.documentElement; const wide = [];
      // content inside a horizontal scroll box (e.g. the chip row on mobile) is reachable by scrolling it
      const inScroller = (el) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll') return true; } return false; };
      for (const el of document.querySelectorAll('body *')) {
        const r = el.getBoundingClientRect();
        if (r.width && (r.right > de.clientWidth + 1 || r.left < -1) && !el.closest('.skip') && getComputedStyle(el).position !== 'fixed' && !inScroller(el))
          wide.push((el.id ? '#' + el.id : el.tagName.toLowerCase() + '.' + [...el.classList].join('.')) + ' ' + Math.round(r.left) + '..' + Math.round(r.right));
      }
      return { scrollWidth: de.scrollWidth, clientWidth: de.clientWidth, wide: wide.slice(0, 12) };
    })()`);
    const banner = await evaluate(cdp, `!!document.querySelector('.fixture-banner')`);
    report[cfg.name] = { errors: [...errors], overflow, interactions, fixtureBanner: banner, shots: n };
    const ok = !errors.length && overflow.scrollWidth <= overflow.clientWidth;
    console.log(`${ok ? "OK " : "!! "}${cfg.name}: ${errors.length} console errors, scrollWidth ${overflow.scrollWidth}/${overflow.clientWidth}, ${n} shots${banner ? ", SYNTHETIC banner" : ""}`);
    errors.forEach((e) => console.log("   ", e));
    overflow.wide.forEach((e) => console.log("    wide:", e));
    interactions.forEach((e) => console.log("    ·", e));
  }
  cdp.close();
} finally {
  chrome.kill();
  await sleep(200);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* ignore */ }
}
writeFileSync(join(OUT, "report.json"), JSON.stringify(report, null, 2));
const bad = Object.values(report).some((r) => r.errors.length || r.overflow.scrollWidth > r.overflow.clientWidth);
process.exit(bad ? 1 : 0);
