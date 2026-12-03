# 中文练功房

A personal Mandarin trainer built around one problem: reading is far ahead of writing, and reading itself is slow.
It was made for one learner (the repo owner), so some parts assume that learner's history and accounts. See
[Using it yourself](#using-it-yourself) for what that means and what you'd need.

The live copy: https://rj1551.github.io/zhongwen-practice/ (add it to the home screen; it works offline).

## Engineering highlights
- **Offline-first PWA, no server.** The whole app is one HTML file plus a service worker. With no signal it opens
  from the saved copy within ~3 s instead of hanging. The ~7 MB dictionary is cached on its own, so a normal release
  downloads ~1 MB. Everything local works offline; typed answers written offline are queued and graded
  automatically once the device is back online.
- **Merge-only sync over a private GitHub repo.** The Git Data API is the only backend. Each device builds a commit
  and moves the branch with a non-forced ref update. If another device wrote first, the update is refused, so the
  device re-reads and merges before writing again. Merges only ever add (answer logs are unions; other fields merge by time),
  and deletes go through a 30-day bin, so no device can overwrite another's progress.
- **Script-lock Content-Security-Policy.** At build time `tools/csp.py` pins the page's single script by its SHA-256
  fingerprint and refuses to build if the page has a second script block or any inline `on…=` handler. Injected text
  can't run code, even text from the AI models, lyrics or pasted articles. It doesn't protect against a bug in
  the app's own script or a compromised GitHub account, and `connect-src` stays open to `https:` because the AI
  service address is user-configurable.
- **Browser tests in CI with faked services.** 39 Playwright suites drive the built page in Chromium on every push.
  A fake GitHub (in-memory git that enforces fast-forward), fake Gemini/Groq (busy, quota, retired-model and timeout
  modes) and a fake Cloudflare R2 that recomputes every request's AWS Signature V4 replace the real services. They
  cover sync conflicts, the grading fallback chain, opening with no signal, cache upgrades and the script lock. CI
  also rebuilds the site and fails if the deployed `docs/` doesn't match the sources.
  See [`tools/tests/`](tools/tests/README.md) and [`.github/workflows/tests.yml`](.github/workflows/tests.yml).
- **Model graders checked against a reference.** See [How the graders were evaluated](#how-the-graders-were-evaluated).

<p>
  <img src=".github/screenshots/graded-answer.png" width="260" alt="A typed answer graded by Gemini: corrected sentence, note, reference answers, and buttons to override the grade or ask Claude">
  <img src=".github/screenshots/word-popup.png" width="260" alt="A news passage with the word popup open on 青睐: pinyin, meaning, and Add to review">
  <img src=".github/screenshots/sentence-parsing.png" width="260" alt="A sentence-parsing card after a wrong pick: the right reading highlighted and a breakdown of how the sentence parses">
</p>

*Left to right: a typed answer graded by the model, with buttons to override it or ask Claude; tap-a-word lookup
while reading; a sentence-parsing card after a wrong answer. Screenshots are from a fresh copy with built-in
content only; the grade on the left comes from a mocked Gemini reply.*

## What's in it
- **练 Practice**: one endless session (optional 5/15/30-minute goal). Each day starts with **today's set**: reviews, a
  daily allowance of new items, one free-writing question, then a reading passage; a ✓ when it's done, and you can
  keep going. Drill types: production ladder (pick the natural sentence → cloze → tiles → hinted typing → free
  typing), sentence parsing (短句精读), words in context and new words, free writing (a question in Chinese answered
  in one sentence, no reference answer; a miss comes back once a few days later), re-reads. Reviews are scheduled
  with FSRS; no due counts, no visible clocks, slow-but-right is never wrong.
- **读 Reading**: built-in and generated passages (including 微博·抖音-style posts that use current slang), or paste
  your own text. Tap any word for pinyin and meaning (CC-CEDICT) and save it for review. First reads are timed
  quietly to track reading speed.
  **书架 Books**: add a book as .txt (UTF-8 or GBK) or .epub (not copy-protected). Chapters come from the book's table
  of contents or from heading lines (第一章…, "1. 标题"…); traditional books are shown in simplified, with the original
  a tap away. Read by scrolling or by pages, with font size, search through the whole book (🔍 or Ctrl/Cmd+F), an
  automatic bookmark and the same word popup. Book reading has its own speed and lookups-per-1,000-characters
  figures (in 进度, never while reading) and doesn't count toward today's set.
- **听 Listening**: your own audio from a file or link, with a transcript or timed lyrics from LRCLIB. Follow mode,
  line replay, lost-it marks, line-by-line timing (对时间) and tap-along, 简/繁 both ways, inline pinyin with 一/不
  tone changes, play all (连播), karaoke-style view for songs.
  **刷歌词 Lyric feed**: runs of lyric lines with the song playing from just before them, no pinyin, 简/繁 toggle;
  tap a character you weren't sure of to see its reading in that line. Those characters come back sooner, in other
  lines.
- **进度 Progress**: skills, time spent (today's set / extra / writing / reading / books / KTV), book reading figures,
  saved words, settings, sync, AI keys, cloud storage (audio and books, Download all before a trip), stock for the
  daily run, recently deleted (30 days), error log, export to Anki/Pleco, version + build time at the bottom.

## How the pieces fit
- **Sync**: progress syncs through a private GitHub repo (`progress/`) and is always merged, never overwritten.
  Each device enters only a GitHub token; other keys sync from that repo (`settings/`).
- **Grading** of typed answers: Gemini Flash-Lite → Groq Qwen → self-grade. Answers written offline are graded
  automatically once back online. Claude re-checks a sample of model grades, and every free-writing answer, in the
  daily run.
- **Daily Claude run**: a scheduled Claude task reads the app's note (`outbox.json`: what's running short to stay
  ahead, requests such as regrades, example sentences, free-writing checks, pinyin checks for songs), writes a pack to
  `packs/`, and the app picks it up on its next sync. Runbook, input checks, pack checker and push script are in
  `tools/daily-run/`. It never searches the web: social-media slang comes only from `data/slang.json`.
- **Cloud storage**: listening audio and book texts go to the user's own Cloudflare R2 bucket (`audio/`, `books/`) so
  other devices can download them; progress only holds small records. Books and audio are also kept on each device.
- **Offline**: the service worker serves the last version opened online (after at most ~3 s with no signal);
  everything local works, and network things (sync, grading, packs, LRCLIB, downloads) wait. The dictionary files
  sit in their own cache, so a normal update downloads ~1 MB, not ~8 MB.
- **Script lock**: the page carries a Content-Security-Policy that lets only its own script run (by SHA-256
  fingerprint, written by `tools/csp.py` at build time), so injected text can't run code.
- A **Claude-hosted artifact** version (much older code) still exists as the owner's backup, bridged only by
  copy/merge codes under 进度 → 搬运进度.

No lyrics, audio or book texts are shipped in this repo.

## How the graders were evaluated
Typed answers are scored 0–3 against one shared rubric (`GRADE_RUBRIC` in `index.html`); a score of 2 or more is a
pass. Claude is the reference grader, but the standalone app can't call Claude directly. A cheaper model grades
live, and the evaluation asks how often that model agrees with Claude.

**Choosing the model.** A fixed set of 21 answers (`PROV_TEST` in `index.html`), each with a Claude grade, is run
through a candidate model from inside the app (进度 → 其他 AI):

| Model | Same score | Same pass/fail | Run |
|---|---|---|---|
| Gemini Flash-Lite | 17/21 | 18/21 | 2026-11-06 |
| Qwen3 on Groq | 14/21 | 17/21 | 2026-11-06 |
| gpt-oss-120b on Groq | 10/21 | 15/21 | 2026-11-02 |

Flash-Lite was also the fastest (~0.9 s an answer) and wrote clean English notes. It is now the first grader, with
Qwen as the fallback when Gemini is busy or over quota.

**Checking it every night.** A scheduled Claude run regrades a random sample of up to 10 recent model grades each
day. The runbook has it grade each answer before reading the model's score. Claude's grade then replaces the
model's in the learner's schedule, and the app keeps the last 60 comparisons per model. If pass/fail agreement over
the last 30 drops below 80%, or the model behind the `-latest` alias changes, the app prompts for a fresh comparison
run.

**Results so far.** Gemini Flash-Lite's last 60 checked grades (2026-11-24 to 2026-12-02):
- **57/60 (95%) same pass/fail** (29 of the last 30);
- 48/60 (80%) same exact score; only 1 differed by 2 or more points;
- all 3 pass/fail disagreements were Gemini passing an answer Claude failed, usually a wrong word whose meaning
  still came through.

An earlier window (to 2026-11-13) had 52/58 (90%) same pass/fail.

**Limits.** Agreement with Claude isn't correctness: Claude is the reference, not a native speaker. A small check with
native speakers is in progress. In one early round a native speaker sided with Claude on about 5 of 8 answers where
the graders split. The samples are small. Every grade can also be overridden in the app.

## Using it yourself
Opening the live link gives you an empty copy that keeps its progress in your browser only. Nothing of yours reaches
the owner, and nothing of the owner's reaches you. What works with nothing set up, and what each extra unlocks:

| You have | What works |
|---|---|
| Just the link | Built-in drills, parsing sentences and passages; your own texts; the dictionary; books and listening files on this device; the lyric feed. Typed answers are self-graded. Progress lives in this browser only (clearing site data loses it; export a code under 进度 → 搬运进度 to keep a copy). |
| + a **private GitHub repo** and a fine-grained token with *Contents: read and write* on that repo only | Sync between devices and a backup of everything. Enter both under 进度 → 同步 on each device (the repo box defaults to the owner's, so change it to yours). AI and cloud keys entered on one device then reach your others. |
| + a **Gemini API key** (Google AI Studio, free tier) and/or a **Groq key** | Typed answers graded by a model instead of by you (进度 → 其他 AI). |
| + a **Cloudflare R2 bucket** (free tier: 10 GB) with an API token limited to it (*Object Read & Write*) and a CORS rule allowing GET, PUT and DELETE from the app's address (any headers, exposing `ETag` and `Content-Length`) | Audio and books on all your devices (进度 → 云端存储). |
| + a **Claude plan with scheduled tasks** (Claude Code on the web) and the GitHub repo above | New material and checks every night: drills, sentences, passages, example sentences for saved words, free-writing prompts and checks, regrades, pinyin checks for songs. The task clones this repo read-only and your data repo with push access, and follows `tools/daily-run/RUNBOOK.md`. Without it, the built-in material eventually runs out; you can also ask any Claude chat for a pack and paste it under 进度 → 备货. |

Parts that are the owner's and would need changing for someone else, which is easier in a fork (your own GitHub
Pages copy) than through the owner's link:
- **Word list**: `data/words.json` comes from the owner's Anki history. It decides the 熟 / 顽固 / … labels in the word
  popup, the "known words" share on passages, and which words the nightly run targets. Regenerate it from your own
  Anki export with `tools/mkwords.py` (see `tools/README.md`), or expect those labels to describe the owner, not you.
- **Built-in content** (drills, parsing sentences, passages) was written for the owner's weak points; it's general
  enough to use, but not tuned to you.
- **Names**: the RUNBOOK and the sync box's default name the owner's data repo (`rj1551/zhongwen-data`); change both.
- **Updates**: the live link changes whenever the owner releases. A fork lets you take updates when you choose.

## Working on it
- Rules for Claude sessions (and a good checklist for anyone): `CLAUDE.md`.
- Edit `index.html` (the whole app) or `data/`, then run `./build.sh` to refresh `docs/`, which GitHub Pages serves
  (deploys in ~1–2 min). Never edit `docs/` by hand: the build stamps the version and the script fingerprint.
- Every release bumps `CACHE` in `sw.js` (`zwlgf-vNN`); `DATA` (`zwlgf-data-N`) only when `data/cedict.txt` or
  `data/zhconv.txt` changes. A home-screen app updates after a full close and reopen online, or via 切换 Switch when
  it says a new version is ready.
- **Tests**: `tools/tests/run-all.sh` builds, starts its own servers and runs every browser suite (Playwright +
  Chromium, with fake GitHub/Gemini/Groq/R2; ~3 min); `--no-build` tests `docs/` as committed; name suites to run
  only those. GitHub runs the same on every push (`.github/workflows/tests.yml`) and also checks `docs/` matches the
  sources. Details: `tools/tests/README.md`.
- `tools/`: data generators for `data/` (see `tools/README.md`), the daily run (`tools/daily-run/`), `csp.py`, tests.

## Credits
Dictionary: [CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cedict) (CC BY-SA 4.0, `data/CEDICT-LICENSE.txt`). Simplified ⇄ traditional table from [OpenCC](https://github.com/BYVoid/OpenCC) (Apache-2.0, `data/OPENCC-LICENSE.txt`). Timed lyrics are looked up live from [LRCLIB](https://lrclib.net).
