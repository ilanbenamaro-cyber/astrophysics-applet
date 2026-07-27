# primer.md — session handoff (2026-07-27)

ACTIVE_PROJECT: Astrophysics Applet — VLBI simulator (vlbi-react/), Harvard EHT talk fall 2026

LAST_COMPLETED (most-recent first, all LIVE on main, 2026-07-27):
1. NOISE-SLIDER PERCEPTUAL REMAP (merge 7895409). "A tiny shift destroys the image" diagnosed via
   the instrumented real worker (self-shim + read-only telemetry, proven non-invasive) → cause =
   MAPPING ARTIFACT (case A), NOT physics: NCC(σ) smooth/monotonic, σ exactly linear, DR pinned at
   100 (no contour flip → case B out), default 0 at the flat top not the knee (case C out). The
   usable band (NCC 1→0.5) was ~3% of the old linear [0,1] slider. Fix = control-layer only:
   `noiseSliderToScale(pos)=(1000^pos−1)/999` at the worker dispatch (useSimulation.js); worker.js
   + noise physics UNTOUCHED; endpoints exact (f(0)=0, f(1)=1) → hashes unchanged. Diagnostic +
   before/after montage: _shared/noise-slider-diagnostic-2026-07-21.md.
2. CUSTOM-REGIME UI (merge 98e9f1c). Upload is now a 4th gallery tile beside Resolution Target
   (was a dashed dropzone); invert-brightness moved out of the Source Image gallery to its own
   labeled control under the "Image Reconstruction" heading. ⚠ Discovery: invert is NOT display-only
   — it reflects the source before the FFT (feeds the worker); no-op when off. Presentation-only
   diffs; hashes unchanged.
3. PASS 2 — user-image BHEX window RE-SWEPT vs the corrected beam (merge 749c2a5). WINDOW =
   EHT 2022 @ **300 μas** (was 350; Ilan picked 300 from the table). Closed audit Checks 3/4/5. Docs:
   decisions.md + CUSTOM-SOURCE-PHYSICS.md re-swept + _shared/user-image-bhex-resweep-2026-07-21.md.

CRITICAL HASH STATE (UNCHANGED across ALL three passes this session — worker.js never written):
CLEAN **1397912851**, Dirty **1389367993**, Ground Truth 1904227387. Each pass was proven
control/display-layer only by the input-diff gate (reconstruction path byte-identical baseline↔merged;
the noise remap is identity at the default noise 0). Any assertion of the OLDER CLEAN hash 2154452775
is STALE (that was pre-beam-fix).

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
