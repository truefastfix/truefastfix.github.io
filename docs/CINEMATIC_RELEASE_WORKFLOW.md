# Cinematic V1 — release workflow (HOLD)

## Release control

Owner instruction: do not deploy until explicitly authorized. Current state: local build archive only. Production main observed at `856ea4974920b3a552e6398f03300af5bf9d1019`; no remote writes made in this build. Do not treat this document as deployment authorization.

## Review sequence

1. Extract archive and run local graphics preview. Review future office design, readability, mouse motion, light intensity, static mode, and reduced-motion behavior. Physical iPhone: check portrait, landscape, tilt permission allow/deny, orientation rotation, enable/disable, and zero motion without consent. Keep data saver and reduced-motion overrides.
2. Clone repository into a separate working directory; create `feature/cinematic-hero-v1` locally. Run installer preflight, then `--apply`; inspect diff and untracked additions. Preserve `app.js`, existing CSS, backend, forms, old assets and old workflows. If any expected base file changed, rebase and review instead of overriding.
3. Run all package and integrated tests from README. Run actual browser tests on a workstation or CI; the local workspace browser attempt was blocked by admin policy. Assess physical device GPU frame pacing and readability, including 5K/Retina, 4K, 1080p, iPhone and smaller screens. Use browser network panel to check image variants, one background WebP request, at most one extra small map in Depth, no external dependencies, no motion requests/telemetry.
4. Review existing repository `AGENTS.md` and `docs/ASSISTANT_OPERATIONS.md`. Before production, test live AI and both actual project/support email flows per repository release instructions; only explicitly labeled test submissions and only after owner approves that external action. Do not equate local mocked backend tests with actual delivery.
5. If permitted, stage and commit on feature branch; push feature branch only when desired. A draft PR can be opened for review but must not be merged. CI is read-only. Existing GitHub Pages configuration deploys main, not feature branches. Do not change Pages source settings. Staging is not deployed automatically by this package. `npm run build:preview` must run at the committed feature revision after pushing assets to GitHub; it pins that revision for the staging proxy. Any staging Worker deployment requires explicit approval and preservation of its bindings. Do not expose production secrets.
6. Owner must explicitly say deploy. Confirm fresh main head, preserve a `backup/pre-cinematic-hero-v1` ref at current known-good commit, check actual branch diff and CI, confirm release checks. Merge only after authorization and acceptance, then inspect GitHub Pages run and publicly served cache key, asset hashes, currentSrc and real workflow. A merge is not the same as successful publication.

## Acceptance matrix (before production)

| Gate | Acceptance |
|---|---|
| Source integrity | 10 assets decode with expected dimensions and hashes; source original retained in package |
| Desktop responsiveness | 1920, 3840, 5120 CSS px and 2560 CSS px/DPR 2 select correct source; no horizontal overflow |
| Mobile | 390 CSS px DPR 1 and 3 select appropriate portrait; real iOS Safari controls and tilt verified |
| Input | Pointer bounded, smooth return; tilt permission requested only by button; no sensor telemetry |
| Renderer | No GL errors; context loss fallback; actual GPU frame pacing measured; adaptive quality observed |
| Accessibility | Reduced-motion always wins, no-JS static, keyboard focus, readable controls and text, no animated UI interference |
| App regression | Existing tests pass; contact modal opens/closes; AI chat, reset, brief and both actual email delivery paths verified |
| Operations | Source reviewed, backup ref recorded, no worker/db/billing/config change, explicit deployment authorization |
| Publication | GitHub Pages successful, production HTML/version and new assets confirmed, live smoke tests |

## Rollback

If release is later merged and causes problems, revert the actual merge on main (review `git revert -m 1 <release-merge-sha>` before executing; use the real commit ID after release). Do not force push. Existing 5K office assets and app remain in repository, so reverting restores prior hero markup and behavior. Keep DB and Cloudflare API settings unchanged. If the branch is never merged, production is unaffected; simply leave the review branch unmerged.
