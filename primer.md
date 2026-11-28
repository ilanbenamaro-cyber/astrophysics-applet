# primer.md — session handoff (2026-11-28)

ACTIVE_PROJECT: Astrophysics Applet — VLBI simulator (vlbi-react/), Harvard EHT talk fall 2026

LAST_COMPLETED (most-recent first, all LIVE on main, 2026-11-28):
1. PORTABLE WORDPRESS EMBED (merge ad4bb3a, --no-ff, pushed 5d8805e..ad4bb3a). `vlbi-react/tools/
   build-embed.mjs` writes a fully vendored, relative-path COPY to `vlbi-react/embed-dist/` +
   `embed-dist.zip` (both git-ignored); live source untouched. Snippets in `vlbi-react/tools/
   wordpress-embed.html`: B (default) `src="/vlbi-simulator/"` self-hosted; A (fallback) GitHub Pages.
   Size 900px / max 90vh / min 720 (re-measured at 1140px). Delivered zip (4.11 MB) built from
   c6fb6c9, VERSION.txt `dirty: false`, six input hashes == source == main. Step 4 passed on the
   EXTRACTED zip: subpath mount, all-external-blocked (+ negative control), same/cross-origin iframe,
   byte-identical inputs. Plan: ~/.claude/plans/files-to-read-first-jazzy-dawn.md.
2. HEADER GRID (aa378a8, CSS only). At ≥1101px the header is title | Tour | buttons as a grid, so the
   Tour button can no longer cover Physics Notes at any width or a11y font size; still exactly centred
   when there's room. Title wraps on narrow desktop (default font: 92px at 1101, 79 at 1140).
3. Knowledge sync: decisions.md (embed build + header grid), gotchas.md (tour narrative SCROLLS BY
   DESIGN — old "scrollHeight == clientHeight" gate SUPERSEDED; layout-measurement + tooling notes),
   codebase.md, SESSION-CONTINUITY.md, MEMORY.md.

CRITICAL HASH STATE (unchanged — worker.js and all six reconstruction inputs byte-identical):
CLEAN **1397912851**, Dirty **1389367993**, Ground Truth 1904227387. Any assertion of the OLDER CLEAN
hash 2154452775 is STALE (pre-beam-fix, which is merged and live since 8bcbc30, 2026-07-21).

MEASUREMENT NOTES (reusable):
- The app's DEFAULT a11y font is `small` (App.js:36). Measure layout after `document.fonts.ready`, on
  a fresh origin or with the font size set explicitly — a saved setting skews header heights.
- Ring hashes are NOT reproducible from a naive canvas FNV; prove the ring path unchanged by
  byte-identical INPUTS (git diff/cmp of worker.js, uvCompute, simCore, simRender, constants,
  black-hole.png). See gotchas.md.
- Playwright: never-used port + no-cache server (scratchpad nocache_server pattern); run_code files
  must live in `.playwright-mcp/`; pass config via `page.context().__cfg`.

EXACT_NEXT_STEP: Hand `vlbi-react/embed-dist.zip` to Alejandro (or whoever has WFU hosting access);
the README inside covers install. It's git-ignored — if missing, rebuild with
`node vlbi-react/tools/build-embed.mjs` on a clean tree and confirm `dirty: false`. After install,
load https://<wfu-site>/vlbi-simulator/ and the page with snippet B (WFU headers were unverifiable).

OPEN (not blockers):
- Stacked layout (≤1100px): Tour button still covers Cite (~760px). Out of the embed's desktop scope.
- `App.js:31` unguarded localStorage → blank app in a cross-origin frame with storage denied
  (affects fallback snippet A only).
- LIVE-APP sidebar still says "Source: 42 μas (52.5% of FOV)" under the old ring-fraction assumption
  (flagged in gotchas).
- `feature/portable-embed` branch still exists (merged; delete when convenient).
- Two untracked `.workflows/_prompts/*.md` files — intentionally left uncommitted.
- HUMAN TODO before the talk: re-run the tour CLEAN timing gate on the PROJECTOR laptop (if CLEAN >
  300 ms, switch presenter-mode Act C to cached-frame playback; TOUR-ENGINE-AUDIT.md §2).

LOCKED ANCHORS (never move): θ 24.7/23.6/24.8/26.7 μas, max baseline 10,883 km, shadow coeff 2√27,
ring 42 μas, BHEX "characteristic ~ R⊕+h", Dirty hash 1389367993, CLEAN hash 1397912851.
