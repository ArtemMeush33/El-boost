// Interface test for El-boost. Run: node loop/test.js
// Serves the repo, opens the app on a phone-sized screen in ?test mode,
// feeds loop/test-data.json through the fake mic and checks the results.
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium } = require("playwright");

const ROOT = path.resolve(__dirname, ".."), SHOTS = path.join(__dirname, "shots");
const DATA = JSON.parse(fs.readFileSync(path.join(__dirname, "test-data.json"), "utf8"));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css" };

const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]).replace(/^\/$/, "/index.html"));
  if (!p.startsWith(ROOT) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TYPES[path.extname(p)] || "application/octet-stream" });
  fs.createReadStream(p).pipe(res);
});

let failed = 0;
const ok = (cond, name, extra = "") => { console.log((cond ? "  ✓ " : "  ✗ ") + name + (cond ? "" : "  " + extra)); if (!cond) failed++; };

(async () => {
  await new Promise(r => server.listen(0, r));
  const url = `http://localhost:${server.address().port}/index.html?test`;
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  // the test sandbox can't reach Google Fonts: serve empty CSS so it isn't counted as an app error
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, contentType: "text/css", body: "" }));
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });

  await page.goto(url);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  ok(await page.evaluate(() => typeof window.elboostSay === "function"), "test hook exists in ?test mode");
  await page.screenshot({ path: path.join(SHOTS, "1-home.png") });

  // create the fake test report through the UI
  const R = DATA.report;
  await page.click("#newBtn");
  await page.fill("#nAddr", R.addr); await page.fill("#nOcc", R.occ);
  await page.fill("#nClient", R.client); await page.fill("#nClientAddr", R.clientAddr);
  await page.click("#newForm button[type=submit]");
  ok(await page.isVisible("#report"), "test report opens");

  // value reader: "supply.ze_ohm", "DB1/3/zs", "insp:4.3"
  const read = key => page.evaluate(key => {
    const d = cur.data;
    if (key.startsWith("insp:")) return d.inspection[key.slice(5)];
    if (key.includes("/")) { const [b, ref, f] = key.split("/");
      const bd = d.boards.find(x => x.ref === b); const row = bd && bd.circuits.find(r => String(r[0]) === ref);
      return row ? row[COLS.indexOf(f)] : undefined; }
    return key.split(".").reduce((o, k) => o && o[k], d);
  }, key);

  // one Talk session per case, same path as real speech
  async function speak(lines) {
    await page.click("#talk");
    for (const l of lines) await page.evaluate(t => elboostSay(t), l);
    await page.evaluate(() => elboostStop());
    await page.waitForFunction(() => !document.getElementById("talk").disabled);
  }

  console.log("speech cases");
  for (const c of DATA.cases) {
    await speak(c.say);
    for (const [k, want] of Object.entries(c.expect)) {
      const got = await read(k);
      ok(String(got) === want, `"${c.say.join(" / ")}" → ${k} = ${want}`, `(got ${JSON.stringify(got)})`);
    }
  }

  console.log("heat map is background only (V2)");
  ok(await page.evaluate(() => document.querySelectorAll("#grid .cell.hot").length > 0), "cells glow after a value is written");
  const box = await page.locator("#grid .cell").nth(5).boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  ok(await page.isHidden("#detailWrap"), "tapping a cell opens nothing");
  ok(await page.evaluate(() => getComputedStyle(document.getElementById("grid")).pointerEvents === "none"), "heat map ignores taps");
  const fill = await page.evaluate(() => { const g = document.getElementById("grid").getBoundingClientRect(), b = document.getElementById("talkBar").getBoundingClientRect();
    return { gap: b.top - g.bottom, h: g.height }; });
  ok(fill.gap >= 0 && fill.gap < 40 && fill.h > 600, "heat map fills the screen above the bar", JSON.stringify(fill));
  ok(await page.evaluate(() => ["ok", "check", "issue"].some(c => document.querySelector("#grid .cell." + c))), "cells coloured by state");

  console.log("details drawer (V3)");
  ok(await page.isVisible("#detBtn"), "Details button visible");
  await page.click("#detBtn");
  ok(await page.isVisible("#progWrap"), "Details opens");
  ok(await page.isHidden("#toast"), "nothing covers the drawer");
  const prog = await page.evaluate(() => {
    const f = fillPct(cur), c = progCounts(), txt = document.getElementById("progWrap").textContent;
    return { pct: txt.includes(f.p + "% complete"), sum: c.ok + c.check + c.issue + c.empty === allKeys().length,
      empty: c.empty === f.t - f.n, labels: ["Done", "Needs check", "Issue", "Empty"].every(l => txt.includes(l)) };
  });
  ok(prog.pct && prog.sum && prog.empty && prog.labels, "shows % and counts that add up", JSON.stringify(prog));
  await page.screenshot({ path: path.join(SHOTS, "4-details.png") });
  await page.click("#progClose"); ok(await page.isHidden("#progWrap"), "closes by button");
  await page.click("#detBtn"); await page.mouse.click(195, 60); ok(await page.isHidden("#progWrap"), "closes by tapping outside");
  await page.click("#detBtn"); await page.keyboard.press("Escape"); ok(await page.isHidden("#progWrap"), "closes by Escape");
  const before = await page.evaluate(() => progCounts().empty);
  await speak(["voltage 230"]);
  ok(await page.evaluate(b => progCounts().empty === b - 1, before), "counts update after a new value");

  console.log("interim text");
  await page.click("#talk");
  await page.evaluate(t => elboostSay(t, { final: false }), DATA.interim.say);
  const cap = await page.textContent("#caption");
  ok(cap.includes(DATA.interim.caption_contains), "interim speech shows live", `(caption "${cap}")`);
  await page.screenshot({ path: path.join(SHOTS, "2-listening.png") });
  await page.evaluate(() => elboostSay("", { final: false }));
  await page.evaluate(() => elboostStop());
  await page.waitForFunction(() => !document.getElementById("talk").disabled);

  console.log("persistence + export");
  await page.reload();
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem("eicr.voice.reports.v1")).some(r => r.data.supply.ze_ohm === "0.21"));
  ok(kept, "values persist after reload");
  await page.click("#list button[data-id]");
  await page.screenshot({ path: path.join(SHOTS, "3-report.png") });
  await page.click("#exp");
  await page.waitForSelector("#preview:not([hidden])");
  ok(await page.isVisible("#pFrame"), "PDF preview opens");
  await page.click("#pClose");

  // normal mode must not expose the hook
  await page.goto(url.replace("?test", ""));
  ok(await page.evaluate(() => typeof window.elboostSay === "undefined"), "no test hook without ?test");

  ok(errors.length === 0, "no console errors", errors.join(" | "));
  await browser.close(); server.close();
  console.log(failed ? `\nFAILED: ${failed}` : "\nALL PASSED");
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); server.close(); process.exit(1); });
