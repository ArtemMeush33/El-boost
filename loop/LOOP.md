# El-boost build loop

Instructions for one loop run. Each run starts with no memory: everything it needs is in this folder and in git.

## Files
- `loop/LOOP.md` — this file. Rules for every run.
- `loop/tasks.json` — the task list. Edit only `status` and `notes` on existing tasks; add new tasks only when Artem asks.
- `loop/progress.md` — the log. Append one short entry per run. Read the "Learnings" section first.
- `loop/test-data.json` — fake test dataset (spoken phrases + expected results). `loop/test.js` — interface test.

## Branches
- Work only on `dev`. Never push to `main` (main is the live app the electrician tests).
- `backup-2026-12-18` is a frozen copy of the app before the loop. Never touch it.
- Preview of dev on a phone: https://raw.githack.com/ArtemMeush33/el-boost/dev/index.html

## One run, step by step
1. Get bearings: `git pull` on `dev`, read `progress.md` (Learnings + last 3 entries), read `tasks.json`.
2. Pick the first task with `status: "todo"` whose `after` tasks are all `done`. If none: stop and tell Artem "all tasks done".
3. Set it to `in_progress`, commit.
4. Build it. One task per run. Small, working steps.
5. Test the interface after every run, not only the new task:
   - run `node loop/test.js` — it opens the app at 390×844 (phone) in `?test` mode, feeds the test dataset `loop/test-data.json` through the speech hook `window.elboostSay(text)`, checks results, fails on console errors, and saves screenshots to `loop/shots/`;
   - add test cases for the new task's `done_when` lines to `loop/test-data.json` / `loop/test.js`;
   - look at the screenshots yourself: check for overlaps, cut-off text, wrong colours. Screenshots are taken after fades settle and with the mouse moved away (`shot()` in test.js), so what you see is what the phone shows.
6. Tests fail → fix before moving on. Never start the next task with a failing test.
   Pass → set `done`, commit with a clear message, push `dev` (every run ends pushed, so Artem can see it on his phone).
   Still failing after 2 fix attempts → set `blocked`, write why in `notes`, push, and stop the loop.
7. Append a progress entry (what changed, what was checked, anything learned).
8. Tell Artem (see Notifications). Then start the next run unless a stop rule applies.

## Stop rules — stop the loop and message Artem when
- a task is `blocked` (failed its check twice);
- a decision is needed that the tasks don't answer (design choice, data meaning, anything hard to undo);
- the run budget Artem gave is used up;
- the work would touch `main`, real client data, or the AI server secrets;
- continuing makes no sense without Artem (say why in one line).

## Running and notifications (agreed 18 Dec 2026)
- Runs 1–3 after Artem starts the loop: run back to back, no confirmation, no notifications.
- From run 3 on: after each run, send a push notification + chat line
  "Done: <task> · Check Usage · Next: <task>" and WAIT.
  The phone preview link can lag a few minutes after a push (githack cache). Artem checks usage on his phone and replies to start the next run.
- When stopped by a stop rule: push notification with the reason and the one question for Artem.
- If tokens run out mid-run, the work stops; everything up to the last push is safe, and the next run picks up the `in_progress` task.
- Keep messages short. Artem prefers small chunks.

## Interface design
- Minimal. Build only what the task asks for. No extra labels, hints, icons, stats or decoration Artem hasn't asked for.

## Improving the loop
- If a run finds a problem in the process itself (a flaky test, a missing check, a rule that didn't work), fix the rule or the test in the same run and note it in `progress.md`.

## Rules that always apply
- Public repo: never commit real client data. Sample data stays fake.
- Mobile first, one hand, works at 390px wide. Big touch targets (44px+).
- Keep the existing dark shadcn/zinc style and tokens in `index.html`.
- Don't break what works: Save PDF, the built-in parser, the AI server path.
- Don't delete or rewrite tasks or `done_when` lines to make a check pass.
