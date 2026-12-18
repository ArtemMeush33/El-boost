# Progress log

## Learnings
<!-- Short, durable facts future runs need. Keep under 20 lines. -->
- App is one file: `index.html` (heat map, Talk, parser, export). PDF template: `eicr-template.html`.
- Speech: `wireDict()` uses Claude dictation if available, else Web Speech (`webSpeechDict()`). Parser: `normSpeech()` + the function after it; AI path in `send()` / `applyOps()`.
- Heat map cells: `.cell[data-k]` inside `#grid`, rendered by `renderReport()`. Click handler on `#grid` currently opens the detail drawer.
- Hidden progress elements already exist: `#pct #meter #counts #legend`.

## Runs
- 2026-12-18 · setup · Created `dev` branch, loop files and tasks V1–V9 from Artem's voice + visual control idea. Backup of main: `backup-2026-12-18`.
