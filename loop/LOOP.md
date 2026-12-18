# El-boost build loop

Instructions for one loop run. Each run starts with no memory: everything it needs is in this folder and in git.

## Files
- `loop/LOOP.md` — this file. Rules for every run.
- `loop/tasks.json` — the task list. Edit only `status` and `notes` on existing tasks; add new tasks only when Artem asks.
- `loop/progress.md` — the log. Append one short entry per run. Read the "Learnings" section first.

## Branches
- Work only on `dev`. Never push to `main` (main is the live app the electrician tests).
- `backup-2026-12-18` is a frozen copy of the app before the loop. Never touch it.
- Preview of dev on a phone: https://raw.githack.com/ArtemMeush33/el-boost/dev/index.html

## One run, step by step
1. Get bearings: `git pull` on `dev`, read `progress.md` (Learnings + last 3 entries), read `tasks.json`.
2. Pick the first task with `status: "todo"` whose `after` tasks are all `done`. If none: stop and tell Artem "all tasks done".
3. Set it to `in_progress`, commit.
4. Build it. One task per run. Small, working steps.
5. Check it against every line of its `done_when`:
   - open `index.html` in Playwright at 390×844 (phone), take a screenshot, look at it;
   - no console errors;
   - voice can't run headless: use the test hook `window.elboostSay("text")` (task V1 adds it) to simulate speech.
6. Pass → set `done`, commit with a clear message, push `dev`.
   Fail twice on the same task → set `blocked`, write why in `notes`, push, and stop the loop.
7. Append a progress entry (what changed, what was checked, anything learned).
8. Tell Artem (see Notifications). Then start the next run unless a stop rule applies.

## Stop rules — stop the loop and message Artem when
- a task is `blocked` (failed its check twice);
- a decision is needed that the tasks don't answer (design choice, data meaning, anything hard to undo);
- the run budget Artem gave is used up;
- the work would touch `main`, real client data, or the AI server secrets;
- continuing makes no sense without Artem (say why in one line).

## Notifications
- After each task: one line — "Done: <task> · Check: <preview link> · Next: <task>".
- When a milestone (all tasks with the same `milestone`) is finished: push notification + short summary.
- When stopped: push notification with the reason and the one question for Artem.
- Keep messages short. Artem prefers small chunks.

## Rules that always apply
- Public repo: never commit real client data. Sample data stays fake.
- Mobile first, one hand, works at 390px wide. Big touch targets (44px+).
- Keep the existing dark shadcn/zinc style and tokens in `index.html`.
- Don't break what works: Save PDF, the built-in parser, the AI server path.
- Don't delete or rewrite tasks or `done_when` lines to make a check pass.
