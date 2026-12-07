# Skyfall Cinematic Engine V1.0 — architecture and implementation plan

## Objectives and release boundary

Replace the office background on the existing Skyfall Creations homepage with the approved futuristic sky-lounge artwork. The site should feel alive: restrained camera response, depth-based relative displacement, blue LED/hologram pulses and a small moving light outside the panoramic windows. Retain all application semantics, routes, API requests, support/contact behavior, security gates, user data and responsive typography. Keep first paint independent of JavaScript. No production change is authorized by this package.

## Architecture

```mermaid
flowchart TD
    A[HTML picture: responsive WebP] --> B[Initial static artwork]
    B --> C[Scene controller]
    C --> D{Preference and capability}
    D -->|Reduced motion / Still / data saver| E[Static]
    D -->|Mobile / WebGL unavailable / Lite| F[CSS transforms and SVG light layers]
    D -->|Suitable desktop / Depth requested| G[Native WebGL depth renderer]
    G --> H[Aligned image and depth textures]
    H --> I[Depth displacement shader and ambient lighting]
    G --> J[Frame pacing budget]
    J -->|Sustained slow frames| F
    F -->|Sustained slow frames| E
    K[Pointer / explicitly enabled device tilt] --> C
    L[Visibility / dialog / chat / reduced motion] --> C
    M[Existing HTML AI and contact UI] --> N[Existing app.js and Cloudflare API]
```

### Runtime modes

| Mode | Implementation | Input and fallback |
|---|---|---|
| Still | Original HTML picture and CSS; no render loop | No motion; automatic with reduced-motion or data-saver Auto |
| Lite | Composite transform of responsive picture, independently animated SVG LED/hologram highlights and clipped skyline light | Fine pointer and opt-in tilt; frame pacing may downgrade to Still |
| Depth | Hardware WebGL 1, textured full-screen quad, depth displacement fragment shader; source textures use selected responsive WebP and a small matched depth PNG | Fine pointer and opt-in tilt; context failure, shader/texture error or slow frames fall back to Lite |

Default Auto selects Depth for a fine-pointer desktop >=900 CSS px, unless the data-saver or reported low memory recommends otherwise. Coarse/mobile devices default to Lite. User can select any mode; system reduced-motion always overrides. GPU capability is tested by requesting WebGL with `failIfMajorPerformanceCaveat:true`. The explicit Depth mode still falls back if unavailable. No browser dependency downloads, WebGPU flags, third-party scripts or paid AI calls.

### Rendering model

- Static assets use the existing site's width-descriptor source-selection pattern, with a distinct `/assets/cinematic/` namespace. Eight variants: 1280/1920/2560/3840/5120 landscape; 540/900/1440 portrait. Portrait crop of the master is x=2380..4000, y=0..2880. It prioritizes the future office desk and skyline.
- The approved original is retained in the package, not overwritten. `tools/build-assets.py` (package tooling) creates a 5120×2880 master with Lanczos plus an unsharp mask, then resizes and WebP-compresses. This source does not contain native 5K detail. Each variant is checked against a file budget and SHA-256 manifest.
- Depth map: manually drawn near/mid/far regions corresponding to the skyline, structural elements, desk/chair and foreground objects. Smooth transitions mitigate displacement seams. Depth is relative artistic data, not measured geometry; landscape 1024×576 and portrait 576×1024 maps are aligned with source variants.
- UV mapping uses cover-fit factors and 3.5% overscan. Per-fragment motion is proportional to relative depth, avoiding large displacements. The shader separately applies localized light pulses and a moving city-light trail. A 2.5D displacement cannot reveal actual occluded geometry; extreme camera travel is intentionally disallowed.
- Canvas size uses CSS dimensions × min(devicePixelRatio, 2) × adaptive scale, bounded by 14,745,600 pixels and GPU viewport limits. A 5120×2880 viewport at DPR 1 or 2560×1440 at DPR 2 can request 5K rendering if capability and frame budget permit. Texture dimensions are reduced only if GPU max texture size requires it. At lower rendering quality, visual resolution can be lower than the static asset.
- Pointer vector normalized to [-1,1]; exponential easing time constant 110 ms. Depth maximum UV shift is approximately 0.013 horizontal, 0.009 vertical before relative depth factor; Lite shift is capped at 12 px horizontal and 8 px vertical. Tilt calibration captures first finite beta/gamma sample and compensates for screen angle. Sensor readings remain in memory and are never sent or persisted.
- `requestAnimationFrame` starts only in motion modes. On dialog or active chat, stop rendering and hide canvas. Hidden tabs and pagehide stop frame scheduling; non-BFCache pagehide releases GL resources and aborts listeners. `ResizeObserver` caches viewport bounds. Context loss and image failure use a safe fallback. Missing artwork in the integrated page attempts the preserved prior `/assets/office-hero.webp` via JS; absent JS still preserves static new artwork or the dark background.
- Adaptive controller samples windows of 45 frames. Two consecutive averages above 28 ms reduce scale to 0.8, then 0.64, then Lite. Lite separately falls back to Still after sustained slow frames. This is a conservative control policy, **not measured 60 FPS performance on the user's hardware**.

## Exact file layout and ownership

Package `overlay/` paths become website-root paths after `tools/install.py --apply`.

| File | Responsibility |
|---|---|
| `index.html` (patched) | Replace only hero media subtree; add isolated CSS link, quality/tilt controls, module script. Existing assistant and contact markup untouched. |
| `cinematic.css` | Scoped renderer layers, SVG motion, controls, readability overlay, reduced-motion rules and mobile layout. |
| `js/cinematic/engine.js` | Scene lifecycle, mode selection, permissions, input events, animation scheduling, fallbacks, persistence and cleanup. |
| `js/cinematic/motion.js` | Pure input normalization, orientation math, exponential easing and frame-budget logic. |
| `js/cinematic/depth-renderer.js` | GLSL shaders, WebGL context, texture loading and cleanup, bounded draw buffer, render loop integration. |
| `js/cinematic/package.json` | ES module scope for standalone Node package testing; does not add dependencies. |
| `assets/cinematic/office-{1280,1920,2560,3840,5120}.webp` | Landscape image candidates. |
| `assets/cinematic/office-portrait-{540,900,1440}.webp` | Mobile portrait candidates. |
| `assets/cinematic/depth-{landscape,portrait}.png` | Aligned relative depth maps. |
| `assets/cinematic/manifest.json` | Source hash, crop, enhancement method, dimensions, byte sizes and output digests. |
| `assistant/preview.js` (patched) | Staging-only allowlisted asset proxy, pinned to exact committed revision; existing API logic remains untouched. |
| `scripts/build-preview.mjs` (patched) | Include cinematic JS/CSS in the generated staging bundle and stamp immutable Git revision. Build after commit and push if staging is later approved. |
| `tests/hero-browser.py` (patched) | Preserve previous responsive UI regression coverage, select Still for independent image-selection validation, update expected artwork namespace. |
| `scripts/verify-cinematic-assets.py` | Verify all ten assets against fixed expected dimensions, manifest hashes and byte budgets. |
| `tests/cinematic-motion.test.mjs` | Five deterministic motion and frame-budget tests. |
| `tests/cinematic-browser.py` | Real Chromium viewport, interaction, no-JS, reduced motion, modal and synthetic tilt checks plus actual shader draw/readback. |
| `.github/workflows/verify-cinematic.yml` | Read-only CI for baseline and cinematic regressions; no deployment job. |
| `docs/SKYFALL_CINEMATIC_ENGINE_ARCHITECTURE.md` | This document. |
| `docs/CINEMATIC_RELEASE_WORKFLOW.md` | Integration and approval gates, rollback and physical device checklist. |

Package-only files: `source/future-office-original.png`, `tools/build-assets.py`, `tools/hero-fragment.html`, `tools/controls-fragment.html`, `tools/install.py`, `tools/test-installer.py`, `tools/serve-preview.py`, `tools/verify-native-shader.py`, `tools/requirements-test.txt`, `preview/index.html`, `preview/preview.css`, `preview/preview.js`, `README.md`, `VERIFICATION.md`, and `PACKAGE_SHA256SUMS.txt`. The preview server maps only the required files and is bound to loopback. No simulated backend is provided.

## Engineering workflow

1. Verify baseline and preserve it. Use a clean new branch at the known production commit; the installer checks Git blob identities for all touched or dependent source files. Read existing AGENTS.md and operations instructions before deployment changes.
2. Build and verify image assets. Keep source and manifest; use original image as recovery fallback. Do not modify old asset files.
3. Integrate the hero fragment and CSS/JS modules. Preserve `app.js`, `styles.css`, API Worker, contact form and data handling. Use local standalone preview for scene inspection.
4. Run deterministic unit/asset checks and actual browser tests on the integrated website. CI runs existing `npm ci`, `npm run check`, `npm test`, and prior responsive tests. Synthetic device events are explicitly distinct from actual sensor tests.
5. Confirm physical Safari/iPhone and desktop GPU responsiveness, context-loss behavior, motion settings, form focus and complete real API/email flow under authorized release testing. Review staging with committed assets only if approved.
6. Review differences and require owner approval. Merge only after all release gates are satisfied and the owner explicitly authorizes deployment. GitHub Pages currently publishes main; do not merge prematurely. Verify public delivery after publish, including Cloudflare cache behavior and currentSrc.
7. Roll back by reverting the release commit on main with a new commit, not by force-pushing history; never modify the database or existing backend as part of a graphics rollback.

## Scope deliberately deferred

Full 3D mesh room, WebGPU, physically based reflections and ray tracing, separately reconstructed foreground/occlusion geometry, moving volumetric clouds, neural reconstruction/native 5K source art, real hardware frame-rate certification and Safari-specific release testing are not part of V1's verified implementation. Their omission is explicit to keep V1 lightweight and prevent claims of capabilities not built. A full 3D V2 can be designed after this scene and performance budget are approved.
