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
  const shot = async () => { await page.mouse.move(0, 0); await page.waitForTimeout(450); }; // let fades finish, no hover
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });

  await page.goto(url);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  ok(await page.evaluate(() => typeof window.elboostSay === "function"), "test hook exists in ?test mode");
  await shot(); await page.screenshot({ path: path.join(SHOTS, "1-home.png") });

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
  // listening is off until Talk is tapped; then: speak, the recogniser ends (pause), the note is sent, listening resumes
  async function speak(lines, opts = {}) {
    if (await page.evaluate(() => muted)) await page.click("#talk");
    await page.waitForFunction(() => listening && !muted && !document.getElementById("talk").disabled);
    for (const l of lines) await page.evaluate(t => elboostSay(t), l);
    await page.evaluate(() => elboostStop());
    await page.waitForFunction(() => listening && !muted && !document.getElementById("talk").disabled);
    if (opts.pick === false) return;
    for (let n = 0; n < 6 && await page.$("#matches .match"); n++) await page.click("#matches .match"); // user taps option 1 for each value
  }

  console.log("Talk starts listening (V4, changed 21 Dec)");
  await page.waitForTimeout(400);
  ok(await page.evaluate(() => muted && !listening), "listening is off when the report opens");
  ok((await page.textContent("#talkLbl")) === "Talk" && await page.isHidden("#talkDot") && await page.isHidden("#tTalk"), "button says Talk, no indicator, no Test");
  await page.click("#talk");
  await page.waitForFunction(() => listening && !muted && !document.getElementById("talk").disabled);
  ok(await page.isVisible("#talkDot") && (await page.textContent("#talkLbl")).startsWith("Listening"), "Talk starts listening, indicator shown");
  ok(await page.isVisible("#tTalk"), "Test button shows while listening");
  await shot(); await page.screenshot({ path: path.join(SHOTS, "2-listening.png") });
  await page.click("#talk");
  ok(await page.evaluate(() => muted && !listening) && (await page.textContent("#talkLbl")) === "Talk" && await page.isHidden("#talkDot"), "tap stops listening, back to Talk");
  await shot(); await page.screenshot({ path: path.join(SHOTS, "2b-muted.png") });
  await page.click("#talk");
  await page.waitForFunction(() => listening && !muted && !document.getElementById("talk").disabled);
  ok(true, "tap again resumes listening");
  await page.evaluate(() => elboostStop());
  await page.waitForFunction(() => listening && !muted && !document.getElementById("talk").disabled);
  ok(true, "keeps listening after a silent pause");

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
  ok(await page.isVisible("#moreBtn"), "⋯ button visible");
  ok(await page.isHidden("#detBtn") && await page.isHidden("#exp"), "Details and Download are inside the menu");
  await page.click("#moreBtn"); ok(await page.isVisible("#morePop"), "⋯ opens the menu");
  await shot(); await page.screenshot({ path: path.join(SHOTS, "9-menu.png") });
  await page.mouse.click(195, 400); ok(await page.isHidden("#morePop"), "menu closes by tapping outside");
  await page.click("#moreBtn"); await page.keyboard.press("Escape"); ok(await page.isHidden("#morePop"), "menu closes by Escape");
  await page.click("#moreBtn"); await page.click("#detBtn"); ok(await page.isHidden("#morePop"), "menu closes after picking");
  ok(await page.isVisible("#progWrap"), "Details opens");
  ok(await page.isHidden("#toast"), "nothing covers the drawer");
  const prog = await page.evaluate(() => {
    const f = fillPct(cur), c = progCounts(), txt = document.getElementById("progWrap").textContent;
    return { pct: txt.includes(f.p + "% complete"), sum: c.ok + c.check + c.issue + c.empty === allKeys().length,
      empty: c.empty === f.t - f.n, labels: ["Done", "Needs check", "Issue", "Empty"].every(l => txt.includes(l)) };
  });
  ok(prog.pct && prog.sum && prog.empty && prog.labels, "shows % and counts that add up", JSON.stringify(prog));
  await shot(); await page.screenshot({ path: path.join(SHOTS, "4-details.png") });
  await page.click("#progClose"); ok(await page.isHidden("#progWrap"), "closes by button");
  await page.click("#moreBtn"); await page.click("#detBtn"); await page.mouse.click(195, 60); ok(await page.isHidden("#progWrap"), "closes by tapping outside");
  await page.click("#moreBtn"); await page.click("#detBtn"); await page.keyboard.press("Escape"); ok(await page.isHidden("#progWrap"), "closes by Escape");
  const before = await page.evaluate(() => progCounts().empty);
  await speak(["voltage 230"]);
  ok(await page.evaluate(b => progCounts().empty === b - 1, before), "counts update after a new value");

  console.log("interim text");
  await page.waitForFunction(() => listening && !muted && !document.getElementById("talk").disabled);
  await page.evaluate(t => elboostSay(t, { final: false }), DATA.interim.say);
  const cap = await page.textContent("#caption");
  ok(cap.includes(DATA.interim.caption_contains), "interim speech shows live", `(caption "${cap}")`);
  await shot(); await page.screenshot({ path: path.join(SHOTS, "2c-interim.png") });
  await page.evaluate(() => elboostSay("", { final: false }));
  await page.evaluate(() => elboostStop());
  await page.waitForFunction(() => !document.getElementById("talk").disabled);

  console.log("persistence + export");
  await page.reload();
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem("eicr.voice.reports.v1")).some(r => r.data.supply.ze_ohm === "0.21"));
  ok(kept, "values persist after reload");
  await page.click("#list button[data-id]");
  await shot(); await page.screenshot({ path: path.join(SHOTS, "3-report.png") });
  await page.click("#moreBtn"); await page.click("#exp");
  await page.waitForSelector("#preview:not([hidden])");
  ok(await page.isVisible("#pFrame"), "PDF preview opens");
  await page.click("#pClose");

  console.log("blocked mic (V4)");
  await page.click("#back");
  ok(await page.evaluate(() => !listening), "leaving the report stops listening");
  await page.evaluate(() => { window.elboostBlockMic = true; micOk = false; micBlocked = false; muted = false; });
  await page.click("#list button[data-id]");
  await page.click("#talk");
  await page.waitForFunction(() => micBlocked);
  ok((await page.textContent("#talkLbl")).includes("Mic unavailable"), "blocked mic is shown");
  await page.click("#talk");
  ok(await page.isVisible("#sayDrawer"), "typed input offered");
  await page.click("#tSay");
  ok((await page.inputValue("#say")).trim().length > 0, "Test button fills the typed reading");
  await shot(); await page.screenshot({ path: path.join(SHOTS, "2d-blocked.png") });
  await page.click("#sayCancel");
  await page.emulateMedia({ reducedMotion: "reduce" });
  ok(await page.evaluate(() => getComputedStyle(document.getElementById("talkDot")).animationName === "none"), "reduced motion: no pulse");
  await page.emulateMedia({ reducedMotion: "no-preference" });

  console.log("Test buttons (T1)");
  await page.click("#back");
  await page.click("#newBtn");
  ok(await page.isVisible("#tNew"), "Test button on new report");
  await page.click("#tNew");
  const nf = await page.evaluate(() => ["nAddr", "nOcc", "nClient", "nClientAddr", "nReason"].every(i => document.getElementById(i).value.trim()));
  ok(nf, "Test fills every new-report input");
  await shot(); await page.screenshot({ path: path.join(SHOTS, "5-test-new.png") });
  await page.click("#newForm button[type=submit]");
  ok(await page.$("#tReport") === null, "no Test button in the report header");
  ok(await page.evaluate(() => /^\d+%$/.test(document.getElementById("rPct").textContent) && document.getElementById("rPct").textContent === fillPct(cur).p + "%"), "header shows progress %");
  const hb = await page.evaluate(() => { const r = id => document.getElementById(id).getBoundingClientRect(); return r("rAddr").right <= r("rPct").left + 1 && r("rPct").right <= r("moreBtn").left && r("moreBtn").right <= 390; });
  ok(hb, "header items don't overlap at 390px");
  ok(await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById("rAddr")).fontSize) === 17), "title is 17px");
  await shot(); await page.screenshot({ path: path.join(SHOTS, "6-test-report.png") });

  console.log("report screen layout (L1)");
  const L = async () => page.evaluate(() => { const g = document.getElementById("grid"), gr = g.getBoundingClientRect(), cs = getComputedStyle(g),
      bar = document.getElementById("talk").getBoundingClientRect(), c = [...g.children].map(e => e.getBoundingClientRect()), back = document.getElementById("back").getBoundingClientRect();
    return { gap: cs.columnGap === "1px" && cs.rowGap === "1px", border: cs.borderTopWidth === "0px" && cs.borderTopLeftRadius === "0px", fillsW: Math.abs(gr.width - g.parentElement.clientWidth + parseFloat(getComputedStyle(g.parentElement).paddingLeft) * 2) < 2,
      fillsH: bar.top - gr.bottom >= 0 && bar.top - gr.bottom <= 30, cellsIn: c.every(r => r.bottom <= gr.bottom + 1 && r.right <= gr.right + 1),
      touching: c.length > 1 && Math.abs(c[1].left - c[0].right - 1) < 0.6, below: innerHeight - bar.bottom >= 40, back: back.width >= 44 && back.height >= 44,
      title: parseFloat(getComputedStyle(document.getElementById("rAddr")).fontSize) === 17 }; });
  for (const [w, h] of [[390, 844], [375, 667], [430, 932]]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(200);
    const l = await L(); ok(Object.values(l).every(Boolean), `layout at ${w}x${h}: no gaps, no border, fills space, Talk 40px up, big back, 17px title`, JSON.stringify(l));
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(); await page.screenshot({ path: path.join(SHOTS, "7-layout.png") });

  console.log("fill stages (S1)");
  const pcts = [];
  for (let i = 0; i < 5; i++) { await page.locator("#grid .cell").first().click(); pcts.push(await page.evaluate(() => fillPct(cur).p)); }
  const cum = await page.evaluate(() => { const filled = () => new Set(allKeys().filter(k => check(k)[0] !== "empty"));
    stageI = -1; const out = []; let prev = null; for (let i = 0; i < 4; i++) { cycleStage(); const f = filled(); if (prev && ![...prev].every(k => f.has(k))) out.push(i); prev = f; } return { bad: out, stage: stageI }; });
  ok(cum.bad.length === 0, "each stage keeps everything filled before it", JSON.stringify(cum));
  ok(Math.abs(pcts[0] - 25) <= 3 && Math.abs(pcts[1] - 50) <= 3 && Math.abs(pcts[2] - 75) <= 3 && pcts[3] === 100 && Math.abs(pcts[4] - 25) <= 3, "first cell cycles 25/50/75/100% and wraps", JSON.stringify(pcts));
  const other = await page.locator("#grid .cell").nth(5).boundingBox(); const p0 = await page.evaluate(() => fillPct(cur).p);
  await page.mouse.click(other.x + other.width / 2, other.y + other.height / 2);
  ok(await page.evaluate(p => fillPct(cur).p === p, p0), "other cells still ignore taps");
  await page.locator("#grid .cell").first().click();
  await shot(); await page.screenshot({ path: path.join(SHOTS, "8-stage-50.png") });

  console.log("Talk Test (imitated speech)");
  await page.evaluate(() => { window.elboostBlockMic = false; micBlocked = false; micOk = true; muted = true; listening = false; updateTalk(); });
  await page.click("#talk");
  await page.waitForFunction(() => listening && !document.getElementById("talk").disabled);
  await page.evaluate(() => { cycleStage(); while (stageI !== 0) cycleStage(); });
  await page.click("#tTalk");
  await page.waitForSelector("#matches .match", { timeout: 8000 });
  ok(true, "Test imitates speech and lists matching fields");
  await page.click("#matches .match");
  ok(await page.evaluate(() => document.querySelectorAll("#grid .cell.hot").length > 0), "picking an option lights up its cell");
  ok(await page.evaluate(() => listening && !muted), "still listening after the test note");
  await shot(); await page.screenshot({ path: path.join(SHOTS, "10-talk-test.png") });
  await page.click("#talk"); ok(await page.isHidden("#tTalk"), "Test hides when listening stops");

  console.log("heard + matching fields (V5–V8)");
  await page.evaluate(() => { muted = true; stopListen(); listening = false; updateTalk(); });
  await page.click("#talk");
  await page.waitForFunction(() => listening && !document.getElementById("talk").disabled);
  await page.evaluate(() => elboostSay("circuit 3 zs nought point", { final: false }));
  ok(await page.isVisible("#heard") && (await page.textContent("#caption")).includes("circuit 3 zs") && await page.evaluate(() => document.getElementById("caption").classList.contains("live")), "live: what is heard shows while speaking");
  await page.evaluate(() => elboostSay("", { final: false }));
  const top = async (say) => { await speak([say], { pick: false });
    return page.evaluate(() => [...document.querySelectorAll("#matches .match")].map(b => b.querySelector(".ml b").textContent + " @ " + b.querySelector(".ml span").textContent + " = " + b.querySelector(".mv").textContent)); };
  const clear = () => page.evaluate(() => { heardPending = false; clearHeard(); });
  const cases = [["ze 0.35", "Ze @ Supply"], ["pfc 1.2", "PFC @ Supply"], ["circuit 3 lights b6", "Breaker @ DB1 · Circuit 3"], ["circuit 3 zs 0.62", "Zs @ DB1 · Circuit 3"],
    ["circuit 3 r1 plus r2 0.4", "R1+R2 @ DB1 · Circuit 3"], ["circuit 3 rcd 23 ms", "RCD trip time @ DB1 · Circuit 3"], ["circuit 3 insulation greater than 999", "Insulation @ DB1 · Circuit 3"],
    ["voltage 232", "Voltage @ Supply"], ["item 4.3 c3", "Item 4.3 @ Inspection"], ["max demand 80", "Max demand @ Installation"]];
  const log8 = [];
  for (const [say, want] of cases) { const m = await top(say); log8.push(`${say} → ${m[0] || "nothing"}`);
    ok(m.length >= 1 && m[0].startsWith(want), `"${say}" → option 1 is ${want}`, JSON.stringify(m)); await clear(); }
  fs.writeFileSync(path.join(SHOTS, "matches.txt"), log8.join("\n"));
  await page.evaluate(() => { lastCirc = "3"; });
  const bare = await top("0.45");
  ok(bare.length >= 2 && bare.length <= 5 && bare.every(x => x.includes("Circuit 3")), "a bare number lists fields of the circuit in use, max 5", JSON.stringify(bare));
  await shot(); await page.screenshot({ path: path.join(SHOTS, "11-options.png") });
  await page.evaluate(() => elboostSay("number two")); await page.evaluate(() => elboostStop());
  await page.waitForFunction(() => !heardPending);
  const v2 = await page.evaluate((lbl) => { const c = cur.data.boards[0].circuits.find(r => r[0] === "3"); return c && c.some(v => v === "0.45"); });
  ok(v2, "saying 'number two' writes option 2");
  ok(!(await read("supply.ze_ohm") === "number two"), "voice command is not saved as data");
  await top("circuit 3 zs 0.66");
  await page.evaluate(() => elboostSay("cancel")); await page.evaluate(() => elboostStop());
  await page.waitForFunction(() => !heardPending);
  ok(await read("DB1/3/zs") !== "0.66" && await page.isHidden("#heard"), "'cancel' clears without writing");
  for (const junk of ["hello how are you", "lovely day today", "the weather is nice 25"]) {
    const m = await top(junk); ok(m.length === 0 && await page.isVisible("#noMatch"), `irrelevant "${junk}" lists nothing`, JSON.stringify(m)); await clear(); }
  await top("circuit 3 zs 0.71");
  await page.click("#matches .match");
  ok(await read("DB1/3/zs") === "0.71" && await page.isHidden("#heard"), "tapping option 1 writes it and clears the panel");
  ok(await page.evaluate(() => [...hot].some(k => keyVal(k) === "0.71")), "picked cell glows");
  await page.reload(); const kept2 = await page.evaluate(() => JSON.parse(localStorage.getItem("eicr.voice.reports.v1")).some(r => r.data.boards[0].circuits.some(c => c[0] === "3" && c[28] === "0.71")));
  ok(kept2, "picked value persists after reload");

  console.log("template preview (R1)");
  if (await page.isVisible("#home")) await page.click("#list button[data-id]");
  ok(await page.evaluate(() => { const t = document.getElementById("talk").getBoundingClientRect(), r = document.getElementById("readBtn").getBoundingClientRect();
    return r.top >= t.bottom && r.height >= 44 && document.getElementById("readBtn").textContent.trim() === "Template preview" && !document.getElementById("morePop").textContent.includes("Read"); }), "Template preview button sits below Talk, not in the menu");
  await page.evaluate(() => { stageI = -1; cycleStage(); });   // 25% filled
  await page.click("#readBtn");
  await page.waitForSelector("#preview:not([hidden])");
  const fr = page.frameLocator("#pFrame");
  await fr.locator(".page").first().waitFor();
  const rd = await page.evaluate(() => { const d = document.getElementById("pFrame").contentDocument;
    return { gaps: d.querySelectorAll(".gap,.gap-out").length, zoom: parseFloat(d.body.style.zoom), toolbar: getComputedStyle(d.querySelector(".toolbar")).display, info: document.getElementById("pInfo").textContent }; });
  ok(rd.gaps > 50 && rd.zoom < 1 && rd.toolbar === "none" && rd.info.startsWith("Template preview"), "read mode shows the template with gaps marked, fitted to the phone", JSON.stringify(rd));
  await shot(); await page.screenshot({ path: path.join(SHOTS, "12-read-25.png") });
  await page.click("#pClose");
  await page.evaluate(() => { stageI = 2; cycleStage(); });    // 100%
  await page.click("#readBtn");
  await fr.locator(".page").first().waitFor();
  const full = await page.evaluate(() => document.getElementById("pFrame").contentDocument.querySelectorAll(".gap,.gap-out").length);
  ok(full === 0, "fully filled report has no gaps", String(full));
  await page.click("#pClose");
  await page.click("#moreBtn"); await page.click("#exp"); await fr.locator(".page").first().waitFor();
  ok(await page.evaluate(() => document.getElementById("pFrame").contentDocument.querySelectorAll(".gap").length === 0 && !document.getElementById("pInfo").textContent.startsWith("Template preview")), "Download PDF view still shows N/A, not gaps");
  await page.click("#pClose");

  // normal mode must not expose the hook
  await page.goto(url.replace("?test", ""));
  ok(await page.evaluate(() => typeof window.elboostSay === "undefined"), "no test hook without ?test");

  ok(errors.length === 0, "no console errors", errors.join(" | "));
  await browser.close(); server.close();
  console.log(failed ? `\nFAILED: ${failed}` : "\nALL PASSED");
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); server.close(); process.exit(1); });
