# primer.md — session handoff (2026-07-27)

ACTIVE_PROJECT: Astrophysics Applet — VLBI simulator (vlbi-react/), Harvard EHT talk fall 2026

LAST_COMPLETED: PASS 2 — user-image BHEX window RE-SWEPT against the corrected restore beam —
MERGED + PUSHED + LIVE on main (merge 749c2a5, 7bc4efc..749c2a5, 2026-07-27). The old 300–350
sweep was invalidated by the beam fix (2× wider). Re-measured with the REAL worker.js run in Node
(self-shim → byte-identical CLEAN) + real uvCompute/simCore, over {EHT2017,2022,ngEHT}×{BHEX off/on}
×FOV 200–1600 on a ring target + WFU seal. WINDOW = EHT 2022 @ **300 μas** (was 350): ground-only a
bounded partial ring, +BHEX completes to clean concentric rings (ΔNCC +0.044, 0% aliased). Ilan
picked 300 from the presented table. Closed audit Check 4 (undocumented 350-vs-300), Check 5 (added
an in-product content-dependence caveat to ResolutionBudget), Check 3 (shipped-default figure now
self-consistent). Docs: decisions.md entry + CUSTOM-SOURCE-PHYSICS.md re-swept (old section marked
SUPERSEDED) + full grid in _shared/user-image-bhex-resweep-2026-07-21.md.

CRITICAL HASH STATE (UNCHANGED this pass — worker.js untouched): CLEAN **1397912851**, Dirty
**1389367993**, Ground Truth 1904227387. Pass 2 was Custom-regime only; the M87* reconstruction path
is byte-identical (proven: worker/uvCompute/simCore/simRender/black-hole.png identical baseline↔
merged; sole constants.js change = Custom-only CUSTOM_DEFAULT_FOV_UAS 350→300). Any assertion of the
OLDER CLEAN hash 2154452775 is STALE (that was pre-beam-fix).

MEASUREMENT NOTE (reusable): the recorded canvas-FNV ring hashes are NOT reproducible from a naive
full-RGBA FNV of `.contour-map-canvas` (the original harness hashed a different byte-source — likely
the Float64 reconstruction buffer). To prove the ring path is unchanged, verify byte-identical
INPUTS via git diff (worker.js/uvCompute/simCore/simRender/black-hole.png + M87*-path constants),
not by re-deriving the number. See gotchas.md.

EXACT_NEXT_STEP: No open code task queued. Everything from the restore-beam fix + Pass 2 is LIVE.
Candidate follow-ups if asked: (1) the LIVE-APP sidebar still says "Source: 42 μas (52.5% of FOV)"
under the black-hole ring-fraction assumption the tour already fixed (flagged in gotchas, out of
prior scope); (2) optionally track the two untracked _prompts/*.md files.

OPEN_BLOCKERS: none code-side. Standing HUMAN TODO before the talk: re-run the tour CLEAN timing
gate on the PROJECTOR laptop (if CLEAN > 300 ms there, switch presenter-mode Act C to cached-frame
playback; numbers in TOUR-ENGINE-AUDIT.md §2). CLEAN ~119 ms on dev.

LOCKED ANCHORS (never move): θ 24.7/23.6/24.8/26.7 μas, max baseline 10,883 km, shadow coeff 2√27,
ring 42 μas, BHEX "characteristic ~ R⊕+h", Dirty hash 1389367993, CLEAN hash 1397912851.
