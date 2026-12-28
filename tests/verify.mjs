#!/usr/bin/env node
/**
 * Headless checks for the static site. Requires Google Chrome.
 * Usage: node tests/verify.mjs
 */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const chromePath = process.env.CHROME_PATH || "google-chrome";

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

function startServer() {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://127.0.0.1");
      let pathname = decodeURIComponent(url.pathname);
      if (pathname.endsWith("/")) pathname += "index.html";
      const filePath = normalize(join(root, pathname));
      if (!filePath.startsWith(root)) {
        res.writeHead(403);
        res.end("forbidden");
        return;
      }
      const body = await readFile(filePath);
      res.writeHead(200, { "content-type": mime[extname(filePath)] || "application/octet-stream" });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end("not found");
    }
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      resolve({ server, origin: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForJson(url, tries = 50) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch {
      // Chrome is still starting.
    }
    await sleep(100);
  }
  throw new Error("timed out waiting for " + url);
}

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = [];
    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else {
        for (const listener of this.listeners) listener(msg);
      }
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
    });
  }

  on(listener) {
    this.listeners.push(listener);
  }
}

async function withPage(debugPort, fn) {
  const created = await fetch(`http://127.0.0.1:${debugPort}/json/new?about:blank`, { method: "PUT" });
  const target = await created.json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve);
    ws.addEventListener("error", reject);
  });
  const cdp = new Cdp(ws);
  const errors = [];
  cdp.on((msg) => {
    if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
      errors.push(msg.params.args.map((a) => a.value || a.description || "").join(" "));
    }
    if (msg.method === "Runtime.exceptionThrown") {
      const d = msg.params.exceptionDetails;
      errors.push(d.exception?.description || d.text || "exception");
    }
  });
  await cdp.send("Runtime.enable");
  await cdp.send("Page.enable");
  await cdp.send("Network.enable");
  try {
    return await fn(cdp, errors);
  } finally {
    ws.close();
    await fetch(`http://127.0.0.1:${debugPort}/json/close/${target.id}`);
  }
}

async function goto(cdp, url) {
  const loaded = new Promise((resolve) => {
    const listener = (msg) => {
      if (msg.method === "Page.loadEventFired") {
        cdp.listeners = cdp.listeners.filter((l) => l !== listener);
        resolve();
      }
    };
    cdp.on(listener);
  });
  await cdp.send("Page.navigate", { url });
  await Promise.race([
    loaded,
    sleep(8000).then(() => { throw new Error("load timeout: " + url); }),
  ]);
  await sleep(150);
}

async function evaluate(cdp, expression) {
  const result = await cdp.send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  }
  return result.result.value;
}

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

async function main() {
  const { server, origin } = await startServer();
  const userData = await mkdtemp(join(tmpdir(), "ledger-chrome-"));
  const debugPort = 9222 + Math.floor(Math.random() * 1000);
  const chrome = spawn(chromePath, [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--disable-dev-shm-usage",
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${userData}`,
    "about:blank",
  ], { stdio: ["ignore", "pipe", "pipe"] });

  const failures = [];
  const check = async (name, fn) => {
    try {
      await fn();
      console.log("ok  " + name);
    } catch (err) {
      failures.push(name + ": " + err.message);
      console.error("fail  " + name + ": " + err.message);
    }
  };

  try {
    await waitForJson(`http://127.0.0.1:${debugPort}/json/version`);

    await check("hub loads with zero console errors", async () => {
      await withPage(debugPort, async (cdp, errors) => {
        await goto(cdp, origin + "/");
        const info = await evaluate(cdp, `({
          title: document.title,
          h1: document.querySelector("h1") && document.querySelector("h1").textContent,
          railway: !!document.querySelector('a[href="./railway-fee-calc/"]'),
          bonus: !!document.querySelector('a[href="./bonus-tax-calc/"]'),
          annual: !!document.querySelector('a[href="./annual-ledger-2026/"]'),
          github: !!document.querySelector('a[href="https://github.com/xiangzongao0922/daily-ledger-tools"]')
        })`);
        assert(info.h1.includes("日常账本工具"), "hub heading missing");
        assert(info.railway && info.bonus && info.annual && info.github, "hub links missing");
        assert(errors.length === 0, "console errors: " + errors.join("; "));
      });
    });

    await check("calculator pages load scripts and back links", async () => {
      for (const path of ["/railway-fee-calc/", "/bonus-tax-calc/", "/annual-ledger-2026/"]) {
        await withPage(debugPort, async (cdp, errors) => {
          await goto(cdp, origin + path);
          const info = await evaluate(cdp, `({
            backHref: document.querySelector("a.back") && document.querySelector("a.back").getAttribute("href"),
            backText: document.querySelector("a.back") && document.querySelector("a.back").textContent.trim(),
            script: document.querySelector("script[src]") && document.querySelector("script[src]").getAttribute("src"),
            ready: document.readyState
          })`);
          assert(info.backHref === "../", path + " back href");
          assert(info.backText === "← 返回工具集", path + " back text");
          assert(info.script === "./assets/app.js", path + " script path");
          assert(errors.length === 0, path + " console errors: " + errors.join("; "));
        });
      }
    });

    await check("all internal links resolve", async () => {
      const pages = ["/", "/railway-fee-calc/", "/bonus-tax-calc/"];
      for (const path of pages) {
        const html = await (await fetch(origin + path)).text();
        const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
        for (const href of hrefs) {
          if (href.startsWith("http")) continue;
          const resolved = new URL(href, origin + path);
          const res = await fetch(resolved);
          assert(res.ok, path + " -> " + href + " (" + resolved.pathname + ") " + res.status);
        }
      }
      for (const asset of ["/railway-fee-calc/assets/app.js", "/bonus-tax-calc/assets/app.js", "/favicon.svg"]) {
        const res = await fetch(origin + asset);
        assert(res.ok, asset + " " + res.status);
      }
    });

    await check("railway refund and missed-change cases", async () => {
      await withPage(debugPort, async (cdp, errors) => {
        await goto(cdp, origin + "/railway-fee-calc/");
        const r = await evaluate(cdp, `(() => {
          const click = (sel) => document.querySelector(sel).click();
          const fee = () => document.getElementById("rFee").textContent.trim();
          const returned = () => {
            const lines = [...document.querySelectorAll("#rLines .r-line")];
            const row = lines.find((el) => el.children[0].textContent === "预计退还");
            return row ? row.children[1].textContent.trim() : "";
          };
          document.getElementById("fare").value = "500";
          document.getElementById("fare").dispatchEvent(new Event("input"));
          click('#tabs .tab[data-mode="refund"]');
          const out = {};
          click('#refScene .opt[data-v="8d"]');
          out.r8 = { fee: fee(), back: returned() };
          click('#refScene .opt[data-v="48h"]');
          out.r48 = { fee: fee(), back: returned() };
          click('#refScene .opt[data-v="24h"]');
          out.r24 = { fee: fee(), back: returned() };
          click('#refScene .opt[data-v="lt24"]');
          out.rlt = { fee: fee(), back: returned() };
          click('#tabs .tab[data-mode="change"]');
          click('#chgScene .opt[data-v="missed"]');
          click('#missedSub .opt[data-v="same"]');
          out.same = fee();
          click('#missedSub .opt[data-v="next"]');
          out.next = fee();
          return out;
        })()`);
        assert(errors.length === 0, "console errors: " + errors.join("; "));
        assert(r.r8.fee === "0" && r.r8.back === "500元", "8d: " + JSON.stringify(r.r8));
        assert(r.r48.fee === "25" && r.r48.back === "475元", "48h: " + JSON.stringify(r.r48));
        assert(r.r24.fee === "50" && r.r24.back === "450元", "24h: " + JSON.stringify(r.r24));
        assert(r.rlt.fee === "100" && r.rlt.back === "400元", "lt24: " + JSON.stringify(r.rlt));
        assert(r.same === "0", "missed same-day: " + r.same);
        assert(r.next === "200", "missed next-day: " + r.next);
      });
    });

    await check("bonus tax cases", async () => {
      await withPage(debugPort, async (cdp, errors) => {
        await goto(cdp, origin + "/bonus-tax-calc/");
        const r = await evaluate(cdp, `(() => {
          const set = (id, value) => {
            const el = document.getElementById(id);
            el.value = value;
            el.dispatchEvent(new Event("input"));
          };
          const bonusTax = () => document.getElementById("sepBonusTax").textContent.trim();
          const sep = () => document.getElementById("sepTax").textContent.replace("元", "").trim();
          const comb = () => document.getElementById("combTax").textContent.replace("元", "").trim();
          const verdict = () => document.getElementById("vV").textContent.trim();
          const out = {};
          set("taxable", "0");
          set("bonus", "36000");
          out.b36000 = bonusTax();
          set("bonus", "36001");
          out.b36001 = bonusTax();
          set("taxable", "120000");
          set("bonus", "36001");
          out.caseA = { sep: sep(), comb: comb(), verdict: verdict() };
          set("taxable", "30000");
          set("bonus", "36001");
          out.caseB = { sep: sep(), comb: comb(), verdict: verdict() };
          return out;
        })()`);
        assert(errors.length === 0, "console errors: " + errors.join("; "));
        assert(r.b36000 === "1,080 元", "36000 tax: " + r.b36000);
        assert(r.b36001 === "3,390.1 元", "36001 tax: " + r.b36001);
        assert(r.caseA.sep === "12,870.1", "sep 120k: " + r.caseA.sep);
        assert(r.caseA.comb === "14,280.2", "comb 120k: " + r.caseA.comb);
        assert(r.caseA.verdict.includes("1,410.1"), "save 1410.1: " + r.caseA.verdict);
        assert(r.caseB.sep === "4,290.1", "sep 30k: " + r.caseB.sep);
        assert(r.caseB.comb === "4,080.1", "comb 30k: " + r.caseB.comb);
        assert(r.caseB.verdict.includes("210"), "save 210: " + r.caseB.verdict);
      });
    });

    await check("annual ledger computes savings rate, persona, and archive card", async () => {
      await withPage(debugPort, async (cdp, errors) => {
        await goto(cdp, origin + "/annual-ledger-2026/");
        await evaluate(cdp, `document.querySelector('[data-preset="rent"]').click()`);
        await sleep(150);
        const r = await evaluate(cdp, `({ rate: document.getElementById("rateText").textContent, expense: document.getElementById("expenseText").textContent, net: document.getElementById("netText").textContent, persona: document.getElementById("personaTag").textContent, disabled: document.getElementById("genBtn").disabled })`);
        // rent preset: income 96000, expenses 21600+18000+4800+12000 = 56400, net 39600, rate 41.25%
        assert(r.rate.includes("41.25"), "rent rate: " + r.rate);
        assert(r.expense.includes("56,400"), "rent expense: " + r.expense);
        assert(r.net.includes("39,600"), "rent net: " + r.net);
        assert(r.persona.includes("稳健攒钱大师"), "rent persona: " + r.persona);
        assert(r.disabled === false, "generate button still disabled");
        await evaluate(cdp, `document.querySelector('#mode button[data-mode="month"]').click()`);
        await sleep(150);
        const m = await evaluate(cdp, `({ rate: document.getElementById("rateText").textContent, income: document.getElementById("income").value })`);
        assert(m.rate.includes("41.25"), "month mode changed rate: " + m.rate);
        assert(m.income === "8000", "month mode income: " + m.income);
        await evaluate(cdp, `document.getElementById("genBtn").click()`);
        await sleep(300);
        const c = await evaluate(cdp, `({ shown: document.getElementById("mask").className.includes("show"), png: (document.getElementById("cardImg").src || "").slice(0, 22) })`);
        assert(c.shown, "archive card modal not shown");
        assert(c.png === "data:image/png;base64,", "archive card not a png: " + c.png);
        await evaluate(cdp, `document.getElementById("closeBtn").click(); document.getElementById("clearBtn").click()`);
        await sleep(150);
        const e = await evaluate(cdp, `({ rate: document.getElementById("rateText").textContent, disabled: document.getElementById("genBtn").disabled, shown: document.getElementById("mask").className.includes("show") })`);
        assert(e.rate.trim() === "—" && e.disabled === true && e.shown === false, "clear did not reset: " + JSON.stringify(e));
        assert(errors.length === 0, "console errors: " + errors.join("; "));
      });
    });

    await check("back navigation returns to hub", async () => {
      await withPage(debugPort, async (cdp, errors) => {
        await goto(cdp, origin + "/railway-fee-calc/");
        await evaluate(cdp, `document.querySelector("a.back").click()`);
        await sleep(300);
        const href = await evaluate(cdp, `location.pathname + " | " + document.querySelector("h1").textContent`);
        assert(href.includes("日常账本工具"), "railway back did not reach hub: " + href);
        await goto(cdp, origin + "/bonus-tax-calc/");
        await evaluate(cdp, `document.querySelector("a.back").click()`);
        await sleep(300);
        const href2 = await evaluate(cdp, `location.pathname + " | " + document.querySelector("h1").textContent`);
        assert(href2.includes("日常账本工具"), "bonus back did not reach hub: " + href2);
        await goto(cdp, origin + "/annual-ledger-2026/");
        await evaluate(cdp, `document.querySelector("a.back").click()`);
        await sleep(300);
        const href3 = await evaluate(cdp, `location.pathname + " | " + document.querySelector("h1").textContent`);
        assert(href3.includes("日常账本工具"), "annual back did not reach hub: " + href3);
        assert(errors.length === 0, "console errors: " + errors.join("; "));
      });
    });
  } finally {
    chrome.kill("SIGKILL");
    await new Promise((resolve) => {
      if (chrome.exitCode !== null) resolve();
      else chrome.once("exit", resolve);
      setTimeout(resolve, 1000);
    });
    server.close();
    await rm(userData, { recursive: true, force: true }).catch(() => {});
  }

  if (failures.length) {
    console.error("\n" + failures.length + " failed");
    process.exit(1);
  }
  console.log("\nall checks passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
