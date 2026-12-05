# CareerOS recovery handover

## Baseline and checkpoint

- Branch `feature/evidence-lab`, HEAD `a87e7fe5c804a407df65b59e553ab9be95e8a96e`. The worktree had 60 modified tracked files and 33 untracked files, with no staged changes or repository `AGENTS.md`.
- Private checkpoint at `/Users/abdullah/.codex/careeros-recovery.7DtNgC3e`. Verified all 202 tracked and non-ignored untracked files byte-for-byte and by mode, plus the Git index and porcelain status. Ignored environment files and Supabase link metadata were outside the archive.
- Existing work includes atomic submission, private snapshots and a durable queue, fenced scoring and retry accounting, a versioned evidence evaluator, the public synthetic Engineering Lab, password recovery, application status normalization, and shared UI primitives. The checkpoint preserves the inherited changes. Attribution beyond the reported session history is uncertain for uncommitted files.
- Baseline `npm run lint`, `npm test` (8 tests), `npm run evaluate` (35/35 development and 14/15 held-out labels), and `npm run test:db` passed. TypeScript and the isolated browser production build failed on the unsupported `compact` prop in the employer résumé page. Removing that prop restored the production build.

## Scoring findings

- The isolated browser test established that submission committed during a simulated provider outage and entered retry wait. Its next assertion expected “another attempt,” but the app displays “another scheduled attempt.” The timeout preceded retry invocation, so it was a stale assertion and did not establish an application failure.
- Read-only checks confirmed that the linked project's history contains `20261122000000` and `20261130050834`. `20261202000000` and its batch scoring-read RPC are absent. The hosted project also lacks `pg_cron` and `pg_net`. Its five recorded jobs comprised four terminal `unsupported_description` failures and one scored job. Hosted data and infrastructure were queried only for configuration and aggregate state.
- One live Groq smoke test ran the production analyzer against a synthetic PostgreSQL requirement and synthetic résumé. The configured `openai/gpt-oss-120b` returned one accepted citation and a validated 25/25. The browser outage and retry fixture uses a simulated Groq response.

## P0 checkpoint

- The inherited browser flow, with only the build error and stale assertion corrected in a separate copy, reached a visible score after retry on a fully migrated local database. It later reported a 404 console resource error during a historical résumé preview. This comparison isolates the missing hosted migration and scheduler from the inherited local polling behavior.
- The revised status RPC returns score and state from one query. The status API returns a temporary error on a failed batch read, preventing clients from interpreting unavailable state as a terminal score. The polling effect uses a stable ID key, aborts on teardown, pauses in hidden tabs and refreshes outside state updaters.
- TypeScript, lint and the database suite passed after the scoring changes. The isolated browser suite passed submission during outage, retry, an authorized score of 25/25 through the API, the open evidence page updating to 100%, legacy labels, résumé immutability, PDF download and recovery email reuse rejection.

## Workflow and accessibility repairs

- Job create and edit now invalidate the management list from the server action and perform one navigation after a successful write. The old form fired a refresh while navigating. An isolated run captured the submit event and stayed on the create route. Updated runs verified the stored record, return to Manage Jobs, edit persistence, and confirmed deletion of a synthetic job. Dashboard and job counts treat submitted, reviewing, interview and offer stages as active. Total and withdrawn counts remain separate.
- Login and registration parse return paths and constrain them to the same-origin dashboard. Registration, recovery and password changes use the same 8–72 character browser limits. Recovery and account changes also enforce those limits server-side. The local Auth configuration has an eight-character minimum. Hosted Auth policy remains a separate setting.
- Replaced nested links and buttons in employer screens with single links. The mobile drawer uses the shared focus behavior and reduced-motion rules, the workspace has a skip link and one main landmark, and the employer loading state has an accessible status announcement. Increased contrast on the landing hero. Résumé create, rename and delete now use the shared dialog, with labeled inputs, restored focus, and inline create/rename errors.
- The HTML résumé preview uses bundled Lato fonts and natural document height with responsive padding. PDF export continues through the existing renderer. Job Board and recent openings keep one Match Evidence link per row and use the actual job availability language.

## Audit inventory

| Area | Routes and exercised behavior |
| --- | --- |
| Public | `/` landing CTA and contrast, `/engineering-lab` synthetic zero and positive cases, withheld evidence, keyboard disclosure and no database or provider requests, unknown path handling |
| Authentication | `/login`, `/register`, `/auth/confirm`, `/reset-password`, `/api/account/password`, confirmation and recovery email, used links, wrong password, autofill, role redirects, sign-out and session-protected routes |
| Candidate | `/dashboard/candidate`, `/jobs`, `/applications`, `/applications/[id]/evidence`, `/resume`, `/settings` within the candidate workspace. Submission from dashboard and job board, score and saved evidence, withdrawal and reapplication, edited profile, résumé and skill persistence, and documented zero |
| Employer | `/dashboard/employer`, `/jobs`, `/jobs/new`, `/jobs/[id]/edit`, `/candidates`, `/candidates/[id]`, `/candidates/[id]/resume`, `/settings` within the employer workspace. Owned job management, applicant state, withdrawn selector, immutable and historical résumé preview, PDF download, profile edit and cross-account denial |
| Scoring and data | `/api/applications/scoring-status`, `/api/internal/scoring/retry`, atomic submission/claim/finalization, dedicated private queue, empty and unsupported inputs, stale workers, authorization, concurrent withdrawal, batch bounds and matched versus missing values |

## Final verification

| Command | Observed result |
| --- | --- |
| `npm run lint`, `npx --no-install next typegen`, `npx --no-install tsc --noEmit`, `git diff --check` | Passed |
| `npm run build` with synthetic build configuration | Passed |
| `npm test` | 8 passed, including provider timeout, malformed results, invalid evidence and predefined requirement cases |
| `npm run evaluate` | 35/35 development labels, 14/15 held-out labels, 50 identical replays and 13/13 omitted compound requirements rejected |
| `npm run test:db` | Passed fresh, August and archived November migrations, privileges, atomicity, stale claims, concurrent withdrawal and zero-score reads. Scheduler extension calls simulated |
| `npm run test:browser` | Passed with local PostgreSQL, Supabase Auth, PostgREST and a simulated model. Verified 20 screen states at 320, 390, 768, 1024, 1440 and 1920 CSS pixels. No detected horizontal overflow, violations in the enabled axe rules at 390 px, or unexpected console errors |
| Browser scoring fixture with `CAREEROS_TEST_LIVE_GROQ_KEY` | The first simulated outage left the real local application queued for retry. The authenticated dispatcher sent the synthetic recovery request to live Groq, validated its PostgreSQL citation, persisted 25/25 and refreshed the open page to 100%. The dispatcher was called manually |

The accessibility audit also exercised keyboard focus containment and restoration, Escape, reduced motion, disclosure controls and menu behavior. Hardware touch, assistive-technology sessions, browser zoom and strict WCAG conformance remain unverified. The browser scoring work kept the evaluator and both historical fixture splits intact.

## Files changed during recovery

Compared byte-for-byte with the private starting checkpoint.

```text
docs/CAREEROS_HANDOVER.md
docs/engineering-lab.md
package-lock.json
package.json
src/app/action/jobs.ts
src/app/api/applications/scoring-status/route.ts
src/app/components/Hero.tsx
src/app/dashboard/candidate/applications/[id]/evidence/page.tsx
src/app/dashboard/candidate/applications/[id]/evidence/refresh-evidence.tsx
src/app/dashboard/candidate/applications/page.tsx
src/app/dashboard/candidate/jobs/page.tsx
src/app/dashboard/candidate/page.tsx
src/app/dashboard/candidate/resume/ResumeCollection.tsx
src/app/dashboard/candidate/resume/components/ResumeForm.tsx
src/app/dashboard/candidate/resume/components/ResumePreview.tsx
src/app/dashboard/employer/candidates/[id]/page.tsx
src/app/dashboard/employer/candidates/[id]/resume/page.tsx
src/app/dashboard/employer/candidates/page.tsx
src/app/dashboard/employer/jobs/page.tsx
src/app/dashboard/employer/loading.tsx
src/app/dashboard/employer/page.tsx
src/app/globals.css
src/app/login/login-form.tsx
src/app/register/page.tsx
src/app/reset-password/actions.ts
src/app/reset-password/form.tsx
src/components/dashboard/account-settings.tsx
src/components/dashboard/app-shell.tsx
src/components/dashboard/candidate/application-tracker.tsx
src/components/dashboard/candidate/candidate-hero.tsx
src/components/dashboard/candidate/job-board.tsx
src/components/dashboard/candidate/job-recommendations.tsx
src/components/dashboard/candidate/telemetry-list.tsx
src/components/dashboard/employer/candidate-review.tsx
src/components/dashboard/employer/dashboard-overview.tsx
src/components/dashboard/employer/job-form.tsx
src/components/dashboard/employer/job-management.tsx
src/components/dashboard/header.tsx
src/components/dashboard/scoring-status.tsx
src/components/dashboard/sidebar.tsx
src/lib/auth/password-policy.ts
src/lib/auth/portal-route.ts
src/lib/database.types.ts
src/lib/scoring/read-submission.ts
src/lib/supabase/admin.ts
src/lib/validations/profile.ts
supabase/config.toml
supabase/migrations/20261202000000_harden_scoring_reads_and_withdrawn_rls.sql
tests/postgres/browser.mjs
tests/postgres/verify.mjs
```

## Screenshots and performance

The synthetic screenshots are in the private checkpoint's `artifacts` directory. The mobile résumé captures use the same synthetic application at 390 × 844. The archived app was run with its build error and stale test assertion corrected. The revised HTML preview shows the same frozen source without a page-height blank area.

- [Mobile résumé before](</Users/abdullah/.codex/careeros-recovery.7DtNgC3e/artifacts/before-employer-resume-mobile.png>) and [after](</Users/abdullah/.codex/careeros-recovery.7DtNgC3e/artifacts/employer-resume-mobile.png>)
- [Desktop evidence before](</Users/abdullah/.codex/careeros-recovery.7DtNgC3e/artifacts/before-evidence-scored-desktop.png>) and [after](</Users/abdullah/.codex/careeros-recovery.7DtNgC3e/artifacts/evidence-scored-desktop.png>)
- [Mobile retry](</Users/abdullah/.codex/careeros-recovery.7DtNgC3e/artifacts/evidence-retry-mobile.png>) and [completed evidence](</Users/abdullah/.codex/careeros-recovery.7DtNgC3e/artifacts/evidence-scored-mobile.png>)

The status API uses one indexed batch read for state and score, replacing two independent reads. The candidate dashboard shares one polling loop across recommendations and activity. The browser fixture checks that evidence stops polling after completion, and the preview no longer requests a Google Fonts stylesheet. The evaluator showed 6.5 ms median and 14.4 ms p95 across the synthetic development cases, excluding the provider. Production field Web Vitals were not measured. [Web Vitals measurement guidance](https://web.dev/articles/vitals)

## Release blockers and next operation

The linked hosted database is missing the batch-read migration and both extensions required by the scoring schedule. An explicitly authorized release must apply the pending migration before enabling this app version. Configure the worker credential and a prompt recovery scheduler, then verify an isolated hosted candidate submission reaches a persisted result through **actual scheduled execution**. Inspect `cron.job_run_details` and the HTTP outcome, then check score and evidence persistence. The local browser used an authenticated manual dispatch. The database suite exercised scheduler SQL using extension stand-ins. A daily cron cannot meet prompt retry expectations. [Supabase Cron](https://supabase.com/docs/guides/cron) · [pg_net](https://supabase.com/docs/guides/database/extensions/pg_net) · [Vercel cron limits](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing)

The four existing terminal hosted records were left as recorded. Version 3 covers the synthetic compound engineering-duty fixture and gives a valid zero when none of its five requirements are supported. Vague role-only copy yields insufficient detail. Unsupported conditional or unfamiliar descriptions still abstain. The archived records' exact content and reprocessing outcomes were outside the local fixture audit.

## Interview notes

- The receipt is independent of AI availability because the application, snapshot and pending work commit together. The worker claims a job in a short transaction and contacts the provider after that transaction ends.
- A retry becomes eligible at a stored time. A scheduler has to call the worker for that eligibility to turn into an attempt. The claim token and lease keep a superseded worker from overwriting a newer result.
- The score and scoring state belong to one commit and one polling response. This keeps a completion screen from seeing a terminal state with a score read before the commit.
- Row policies decide which application a user can update. Column grants decide what they can update. The employer can change the status of an owned, non-withdrawn application, with score, ownership, and snapshots protected from client writes.
