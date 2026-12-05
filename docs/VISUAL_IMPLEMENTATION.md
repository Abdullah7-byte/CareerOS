# CareerOS local visual handoff · 4 December 2026

## Current checkpoint

| ID | Result |
| --- | --- |
| V0 · Preserve the starting tree | Complete. Branch `feature/evidence-lab`, HEAD `a87e7fe5c804a407df65b59e553ab9be95e8a96e`. Verified 111 starting files byte-for-byte, comprising 71 modified tracked and 40 untracked files. Original archive, checksum, Git inventories and owner’s earlier handover remain available. |
| V1 · Read the specification and inspect the references | Complete. Used the revised prompt, all 13 PNG boards and the 13-page audit PDF in `CareerOS_Visual_Handoff`. |
| V2 · Shared system and priority defects | Complete. See the implementation inventory below. |
| V3 · Route-specific refinement | Complete across the 19 page routes, role redirect, résumé states and the four existing handler contracts. |
| V4 · Local verification | Passed. The uninterrupted production browser run exited 0. Across 20 settled states on 19 page routes, it recorded zero horizontal overflows, zero targeted axe violations and zero unexpected browser errors. |

**Resume point.** Local implementation and acceptance are complete. The next step is owner review. `browser-acceptance.log` records the uninterrupted pass. Unit, evaluation and database results carry forward from the checkpoint because their implementations remained unchanged. The final work is local and unstaged at the original HEAD.

## Verification record

| Command or check | Local result |
| --- | --- |
| `node_modules/.bin/next typegen` and `node_modules/.bin/tsc --noEmit` | Passed. |
| `npm run lint` and `git diff --check` | Passed. |
| `npm test` | 9 of 9 scoring and transport tests passed. |
| `npm run evaluate` | 35/35 development and 14/15 held-out classifications. One held-out false negative. All 50 replays were identical, all 13 omitted requirements were rejected, and the evaluation made zero paid requests. |
| `npm run test:db` | Passed fresh, August and November migrations, authorized reads/writes, immutable snapshots, withdrawn-stage rules, deletion permissions, atomic commit/rollback, leases, retry exhaustion, quotas and concurrent claims. |
| `next build --webpack` inside the isolated browser fixture | Passed with synthetic loopback endpoints and bundled local fonts. |
| `npm run test:browser` with `CAREEROS_TEST_BIN_DIR` and `CAREEROS_TEST_CAPTURES` | Chromium, Next production server, PostgreSQL, GoTrue, PostgREST and mailbox run locally. Only provider output is simulated. Verification covers registration/confirmation, reset/change/sign-out, résumé editing/AI/preview/PDF, matching, employer workflows and ownership boundaries. The command exited 0. Actual registration and password emails were captured in the fixture mailbox. The intentional jobs-read failure produced the expected error boundary, and Try again fetched a fresh response. |

The scoring checks cover an actual committed 0%, 33% (8.3/25) and 100% (25/25). The receipt is usable while the fixture provider is blocked. Another submitted résumé produces a distinct snapshot on reapplication. Following 30 actual status reads, the browser tested both a manual eligible retry and a separate worker completing while automatic reads were paused. Each UI result was checked against persisted data. The compatibility test also exercised the older single-record scoring read before restoring the batch RPC in the disposable database.

The priority regressions included long posting access, the 13-plus-résumé picker in 390×640 with a native touch swipe and keyboard selection, narrow evidence labels, neutral zero, safe destructive focus, the dashboard prerequisite and employer metric semantics. Additional reproduced fixes cover résumé rename/save preserving the draft, rapid employer filters, same-page expired recovery links, 200% CSS reflow and retrying the job board after a real read fault. Test instrumentation now waits for visible keyboard focus during streamed navigation and for overlay motion to settle before capturing.

## Implementation and evidence inventory

The full changed-file inventory for this handoff is `/Users/abdullah/CareerOS-local-review/visual-1_qt7gh7/session-changes.txt`. It compares the current tree with the saved working files and HEAD. A plain Git diff also includes the owner's earlier work.

| Area | Shared changes and affected routes |
| --- | --- |
| Public and authentication | Landing hero and feature proof use the Engineering Lab example and locally cropped synthetic product captures. Login, registration and password recovery share the responsive AuthShell. The recovery form handles an expired fragment arriving while already open. Geist is served locally. |
| Workspace | PageHeader, shared fields, shell, navigation, CSS tokens, divided collections, error/loading states, focus and motion primitives. Role-aware dashboard redirect and both dashboards retain their original data sources. |
| Candidate | Candidate dashboard and Job Board share one application picker and receipt. Jobs show the full posting and pay before submission. Applications and Match Evidence share status behavior and preserve the originating list. Evidence stacks labels and sources at narrow widths. |
| Résumé and settings | One résumé chooser and action menu, editor, preview and return-to-editing controls. Renaming preserves an unsaved draft through the next save. Both role settings pages use shared account controls and a short-height password dialog. |
| Employer | Dashboard metric semantics, Manage Jobs, create/edit job form and compensation, candidate filters, applicant review and submitted résumé. Candidate search and job/status updates share pending URL state. |
| Verification | The existing browser fixture gained workflow and visual helpers for real states, durable scoring, focus, errors, scroll sections, touch and normal/reduced motion. No new dependency or backend migration was needed for the visual handoff. |

The starting tree already had immutable résumé/job snapshots, provider-independent submission, normalized scoring and valid zero, worker backoff and claims, historical evidence and recalculation, the 1120px report, pay storage, and Lato PDF/project wrapping. The handoff changed the surrounding presentation and recovery behavior. The scoring algorithm, database policies and submitted PDF implementation retain their starting versions.

The route sweep measured document and workspace overflow at 320, 390, 768, 1024, 1440 and 1920px. At 390px, axe checked WCAG 2 A/AA, 2.1 A/AA and 2.2 AA tags across all 20 states. The Job Board also passed 200% CSS reflow at a 640px viewport. Dedicated scenarios verified drawer and dialog focus containment, Escape and focus return, native scrolling, and a real 1120px desktop report. The private evidence directory contains route captures at 390px and 1440px. Public pages use document captures. Numbered dashboard images cover successive sections of the main scroll container. The résumé collection and editor are distinct captured states of the same route. Additional evidence includes the 320px five-requirement report, 390×640 dialogs, actual submitted PDF, queued and scored receipts, manual retry, and the drawer/disclosure midpoint and settled frames. `motion.json` stores computed values for both user motion preferences.

Local evidence and original checkpoint live in `/Users/abdullah/CareerOS-local-review/visual-1_qt7gh7`. The initial archive checksum is `d839e8fc0285c449a30b8852fc6a5e15d267ca29c8efeadb0136aedbe7dbf810`. It verified again during the final resume. The supplied 13 boards and 13-page audit were inspected in V1.

## Release dependencies carried from the owner’s handover

The previous hosted inventory recorded the batch scoring-read RPC and migration `20261202000000` as missing. That migration also protects withdrawn stages and revokes direct deletion. Confirm hosted compensation migration `20261203000000` separately. Hosted `pg_cron`, `pg_net`, worker credentials, minute schedule and a real scheduled completion still require an authorized release check. The fixture verifies dispatch and persistence locally and simulates the extension calls. Hosted settings, data and migrations were outside this run. Physical devices and screen readers were outside the Chromium checks.

## Local review files

- The original checkpoint and its checksum are `initial-files.tar.gz` and `sha256.txt`. The finished overlay of changed source files is `final-files.tar.gz`, with `final-files.sha256` and `session-changes.txt`. Apply these layers only to a separate checkout at the recorded HEAD if reconstruction is needed.
- `review-wide.jpg`, `review-phone.jpg`, `review-final-states.jpg` and `review-motion.jpg` summarize the comparison. The full-resolution route images are in `evidence`.
- `evidence/short-resume-picker.jpg`, `evidence/short-password.jpg`, `evidence/resume-actions-320.jpg` and `evidence/evidence-320.jpg` document the constrained layouts. `evidence/Submission v1.pdf` is the actual synthetic submitted document. `review-submitted-pdf.jpg` is its render.
- `evidence/zero-picker.jpg`, `zero-pending.jpg` and `application-match-receipt.png` show the zero case. `positive-pending.jpg` and `application-receipt-positive.png` show the nonzero case. The drawer and evidence disclosure each have `-mid.jpg` and `-settled.jpg` frames. Computed timings include 120 ms controls, 140 ms route entry, 150 ms menu, 180 ms dialog/disclosure/save, 220 ms drawer and 260 ms score reveal. Reduced motion makes these immediate.
