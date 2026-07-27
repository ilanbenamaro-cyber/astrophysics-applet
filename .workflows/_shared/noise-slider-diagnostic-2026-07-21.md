# Noise-Slider Diagnostic — "a tiny shift destroys the image"

**Date:** 2026-07-27 · **Scope:** vlbi-react/ · **worker.js READ-only (unchanged).**
**Verdict: cause (A) MAPPING ARTIFACT — correct physics, bad linear control. Fixed in the control
layer (slider→noiseScale remap); worker.js and both ring hashes untouched.**

## Method
Real `worker.js` driven in Node via a `self`-shim, with **read-only telemetry** injected into a COPY
(CLEAN component count, visRms, stopLevel) — proven NON-INVASIVE (at noise=0 the instrumented
dirty+restored are byte-identical to the pristine worker). Config = the app default: M87*, EHT 2017,
black-hole.png, FOV 80 μas (effectiveSourceFraction 1.233, ringFraction 0.426), 7298 UV points,
230 GHz, 12 h, N=512. 24 noiseScale steps across the full slider range [0,1], **10 realizations each**
(noise is a random Gaussian realization), averaged. Metrics on the UNDERLYING reconstruction arrays
(not the contour display): NCC vs the noise=0 reconstruction, DR = the app's MAD metric on `restored`,
CLEAN component count, and the characteristic injected σ (= noiseScale · visRms; visRms = 1.44e6).

## STEP 1 — Formula (worker.js:86–125, READ only)
`σ = noiseScale · visRms · (√(SEFDᵢ·SEFDⱼ)/sefdGeomMean)`, injected per UV point **once**, before
masking (worker.js:171). Matches the documented model. **noiseScale is LINEAR** (the `sigma_char`
column below is exactly proportional to slider) — not squared, exponentiated, or compounded across
CLEAN iterations (noiseRms/stopLevel computed once at worker.js:263–264). Slider (ControlsPanel.js:21):
min 0 / max 1 / **step 0.01**, value = noiseScale directly (useSimulation.js:232). **Default = 0.**

## STEP 2 — Data (averaged over 10 realizations)

visRms = 1.44e6 · sigma_char = slider · visRms · nComp@0 = 12 · DR@0 = 100

| slider (=old noiseScale) | sigma_char | NCC_dirty (sd) | NCC_restored (sd) | DR (sd) | CLEAN comps (sd) |
|--:|--:|--:|--:|--:|--:|
| 0.000 | 0.00e+0 | 1.000 (0.00) | 1.000 (0.00) | 100 (0) | 12.0 (0.0) |
| 0.002 | 2.88e+3 | 0.987 (0.01) | 0.988 (0.01) | 100 (0) | 11.6 (1.9) |
| 0.004 | 5.75e+3 | 0.958 (0.02) | 0.958 (0.03) | 100 (0) | 8.5 (3.1) |
| 0.006 | 8.63e+3 | 0.912 (0.06) | 0.913 (0.07) | 100 (0) | 9.4 (4.5) |
| 0.008 | 1.15e+4 | 0.895 (0.03) | 0.904 (0.03) | 100 (0) | 6.2 (3.7) |
| 0.010 | 1.44e+4 | 0.856 (0.05) | 0.869 (0.05) | 100 (0) | 6.3 (1.7) |
| 0.013 | 1.87e+4 | 0.769 (0.08) | 0.772 (0.10) | 100 (0) | 5.2 (4.3) |
| 0.016 | 2.30e+4 | 0.662 (0.08) | 0.673 (0.09) | 100 (0) | 3.3 (4.2) |
| 0.020 | 2.88e+4 | 0.589 (0.13) | 0.581 (0.14) | 100 (0) | 3.4 (3.3) |
| 0.025 | 3.59e+4 | 0.575 (0.09) | 0.571 (0.10) | 100 (0) | 2.2 (2.6) |
| 0.030 | 4.31e+4 | 0.459 (0.18) | 0.449 (0.20) | 100 (0) | 1.7 (1.8) |
| 0.040 | 5.75e+4 | 0.382 (0.18) | 0.366 (0.20) | 100 (0) | 1.5 (2.8) |
| 0.050 | 7.19e+4 | 0.317 (0.26) | 0.330 (0.28) | 100 (0) | 0.2 (0.4) |
| 0.070 | 1.01e+5 | 0.215 (0.23) | 0.225 (0.24) | 100 (0) | 1.8 (1.8) |
| 0.100 | 1.44e+5 | 0.189 (0.33) | 0.193 (0.35) | 100 (0) | 2.8 (6.1) |
| 0.130 | 1.87e+5 | 0.050 (0.31) | 0.059 (0.33) | 100 (0) | 0.8 (1.5) |
| 0.160 | 2.30e+5 | 0.082 (0.28) | 0.076 (0.32) | 100 (0) | 0.8 (1.5) |
| 0.200 | 2.88e+5 | 0.042 (0.28) | 0.039 (0.30) | 100 (0) | 0.5 (0.7) |
| 0.300 | 4.31e+5 | 0.019 (0.25) | 0.014 (0.27) | 100 (0) | 1.4 (2.3) |
| 0.400 | 5.75e+5 | -0.006 (0.26) | 0.001 (0.28) | 100 (0) | 0.4 (0.9) |
| 0.500 | 7.19e+5 | 0.057 (0.31) | 0.058 (0.35) | 100 (0) | 2.2 (3.6) |
| 0.650 | 9.35e+5 | 0.011 (0.26) | 0.016 (0.28) | 100 (0) | 0.1 (0.3) |
| 0.800 | 1.15e+6 | -0.005 (0.27) | -0.028 (0.29) | 100 (0) | 0.0 (0.0) |
| 1.000 | 1.44e+6 | -0.038 (0.25) | -0.055 (0.27) | 100 (0) | 0.1 (0.3) |

## STEP 3 — Classification: (A) MAPPING ARTIFACT
- **Smooth, monotonic, continuous** NCC(σ) — no step. Intermediate images (NCC 0.96/0.91/0.86/0.77/
  0.59/0.46) exist and are reachable at finely-spaced σ. restored ≈ dirty throughout (CLEAN near-inert
  — the documented Högbom-sparse behavior), so **no restored-specific cliff**.
- **Usable band crushed into ~3 % of slider travel.** NCC 1.0→0.5 lives in slider **[0, 0.03]**; the
  other 97 % is NCC≈0. With step 0.01 the first nudge (0.01) already reads NCC 0.86 → "tiny shift
  destroys it." Linear slider on correct physics.
- **(B) ruled out:** DR is pinned at **100 at every level** (border-MAD fallback saturates on these
  sidelobe-heavy images — known gotcha), so it never crosses the 80/200 contour thresholds; no
  adaptive-level flip. Not a display artifact.
- **(C) ruled out:** σ exactly linear in noiseScale; magnitude a sane fraction of visRms (noise ∝
  signal RMS, dominated by low frequencies — legitimate). **Default (0) sits at the flat top, NOT on
  the knee** (knee ≈ σ 0.01–0.03). No worker change is warranted; the steepness is correct physics.
- **Falsifiers tested & absent:** NCC step at 0+ (none); σ nonlinear/exp (none); break↔DR-flip (none —
  DR constant 100); default mid-cliff (no — at 0).
- **Honest nuance:** the degradation is genuinely steep (a real SNR cliff), but continuous with
  reachable intermediates — the remap improves navigability without softening (or masking) the physics.

## STEP 4 — Fix applied (case A): control-layer perceptual remap
`useSimulation.js` — `noiseSliderToScale(pos) = (1000^pos − 1)/999`, applied ONLY at the worker
dispatch (`noise: noiseSliderToScale(controls.noise)`). Exponential; endpoints exact: **f(0)=0**
(default → byte-identical noiseless reconstruction → hashes unchanged) and **f(1)=1** (max preserved).
The slider stays position [0,1]/step 0.01; worker.js untouched. 25/50/75 % travel now map to
noiseScale 0.0046 / 0.031 / 0.177 (NCC ≈ 0.94 / 0.45 / 0.07) — a graded descent instead of a one-step
cliff.

**Before/after:** `noise-diag-assets/noise-remap-before-after.png` — rows = slider 25/50/75 %; cols =
[noise=0 reference (ring+shadow) | OLD linear (destroyed at all three) | NEW remap (ring survives at
25 %, degrades gracefully to 75 %)].

## STEP 5 — Verification
worker.js diff EMPTY; default noise=0 → map(0)=0 → default M87* reconstruction byte-identical → CLEAN
1397912851 / Dirty 1389367993 unchanged (proves control-layer only). See commit + decisions.md note.
