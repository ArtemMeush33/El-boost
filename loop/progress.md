# Progress log

## Learnings
<!-- Short, durable facts future runs need. Keep under 20 lines. -->
- App is one file: `index.html` (heat map, Talk, parser, export). PDF template: `eicr-template.html`.
- Speech: `wireDict()` uses Claude dictation if available, else Web Speech (`webSpeechDict()`). Parser: `normSpeech()` + the function after it; AI path in `send()` / `applyOps()`.
- Heat map cells: `div.cell[data-k]` inside `#grid`, rendered by `renderReport()`. Background only since V2 (no taps). `#detailWrap` drawer is unused now.
- Hidden progress elements already exist: `#pct #meter #counts #legend`.
- Tests: `node loop/test.js`. Google Fonts is blocked in the sandbox; test stubs it. Screenshots go to `loop/shots/` (gitignored).
- Toast (z 25) sits above overlays (z 20): hide it when opening a drawer.
- Listening is OFF by default since 21 Dec (muted=true in openReport); tests tap #talk first. Voice since V4: `startListen()` / `stopListen()` / `relisten()`; flags `listening, muted, micOk, micBlocked`. Test `speak()` waits for listening, says lines, `elboostStop()` = pause → note sent → listening resumes.
- CSS: put reduced-motion overrides AFTER the rule they override (V4 bug).

- Matching since 21 Dec: `matchFields(text)` = parser groups (`localParse` ops tagged `g`) first, then type/range-fit alternatives (tables CT/FT/BT). Bare number only counts with no other words; context = mentioned circuit or `lastCirc`. Panel `#heard` (#caption, #matches), pick via `pickMatch(i)` or `voiceCmd` ('number two', 'cancel'). AI is asked only when local finds nothing.

## Runs
- 2026-12-18 · setup · Created `dev` branch, loop files and tasks V1–V9 from Artem's voice + visual control idea. Backup of main: `backup-2026-12-18`.
- 2026-12-18 · run 1 · V1 done. Added ?test fake mic (`elboostSay`, `elboostStop`). Added fake test dataset + `loop/test.js` (creates a test report via UI, 9 spoken phrases, interim text, reload persistence, PDF preview, no console errors). 21/21 pass.
- 2026-12-18 · run 2 · V2 done. Heat map is background only: no taps, no outline, aria-hidden. Tests added: tap opens nothing, fills screen above bar, glow + state colours. All pass.
- 2026-12-18 · run 3 · V3 done. Details button + progress drawer. Screenshot caught a toast covering the drawer; fixed + test added. All pass. Milestone M1 Foundations complete. Per agreement: notify Artem (Check Usage) and wait for go.
- 2026-12-18 · run 4 · V4 done. Always-on listening + mute toggle + blocked-mic fallback. Tests caught a real bug (reduced-motion rule placed before .dot rule) — fixed. Also fixed screenshots taken mid-fade (added shot()). Rules updated: screenshot checklist, 'Improving the loop' section. 42 checks pass.
- 2026-12-20 · T1 (asked by Artem, outside the V-list) · Faint 'Test' buttons on new report, report screen and typed-reading drawer fill random fake data. Report subtitle now truncates instead of wrapping. Tests added (fills all, random each time, no header overlap at 390px). All pass. V5 is still next.
- 2026-12-20 · L1 (asked by Artem) · Heat map: no gaps, no border, rectangular cells filling all space above Talk (fitGrid picks cols/rows). Bigger title (wraps 2 lines) and back button; Talk 40px from bottom. Layout tests at 390x844, 375x667, 430x932. All pass.
- 2026-12-21 · L1 update + S1 (asked by Artem) · 1px gaps between cells, square heat-map corners. First cell cycles 4 fill stages (25/50/75/100%). Tests updated + added. All pass.
- 2026-12-21 · M1 (asked by Artem) · Details and Download PDF moved into a ⋯ dropdown (#moreBtn/#morePop; ids detBtn/exp kept). Tests open the menu first. All pass.
- 2026-12-21 · P1 (asked by Artem) · Header %, 17px title, report Test removed, cumulative fill stages, Talk off by default with visible listening state, Test beside Talk imitates speech (testTalk/fakePhrase). Tests updated. All pass.
- 2026-12-21 · V5–V8 (Artem's spec) · Heard panel above Talk: live transcript, then up to 5 ranked fields (label, where, value); irrelevant speech lists nothing ('No matching field'); pick by tap or 'number two'/'second', 'cancel' clears. Picked value written, cell glows, persists. 10-phrase ranking test in shots/matches.txt. All pass. V9 (end-to-end + README) still todo.
- 2026-12-21 · R1 (asked by Artem) · Read mode in ⋯ menu: filled template, gaps marked yellow, fitted to phone. Export unchanged. Tests: gaps at 25%, none at 100%, export has no gaps. All pass.
- 2026-12-21 · R1 update · 'Read mode' → 'Template preview', now a button below Talk (#readBtn). Bar bottom padding back to 16px. All pass.
