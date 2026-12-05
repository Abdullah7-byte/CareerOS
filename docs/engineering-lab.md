# CareerOS Engineering Lab

Open the lab, switch the submitted résumé from documented project work to explicit negation, and expand PostgreSQL. The same requirement drops from supported to negated. Then omit Redis and the evaluator withholds the whole score. All documents and provider responses in the lab are synthetic. [Open the local lab](http://localhost:3000/engineering-lab)

## Walk through one submission

```mermaid
flowchart LR
    A[Apply with a résumé] --> B[Postgres transaction]
    B --> C[Application receipt]
    B --> D[Immutable documents and pending job]
    E[After submission or scheduled retry] --> F[Claim and reserve quota]
    D --> F
    F --> G[Inventory and Groq citations]
    G --> H[Validate coverage and evidence]
    H --> I[Fenced score and audit commit]
    I --> J[Candidate and owning employer]
```

1. The candidate picks a résumé on the job board or dashboard. The submission RPC checks identity and résumé ownership, reads the job and all résumé sections in a single statement, then saves the public application and private queue row in one transaction. Duplicate active applications hit the existing unique constraint. Confirmation can arrive while the provider is still answering.
2. A worker reserves a due application, then releases its database transaction. A deterministic parser inventories explicit job requirements. Groq receives the source requirements and allowlisted professional fields and proposes exact field citations. Zod checks the response shape. The evaluator verifies identifiers, quotations, field paths, context and coverage before any score can be committed.
3. The report stores the rubric, inventory and validator versions, prompt version, model, validated proposal, source offsets and outcomes. The browser suite recomputes a saved report from its documents and proposal after editing the original résumé. The employer’s list, review, résumé preview and PDF use the submitted content when available.
4. The lab uses the production evaluator and evidence component with a fixed proposal in memory. The initial example renders without JavaScript. Changing the scenario takes no network request or database write. [Lab implementation](../src/app/engineering-lab/evidence-lab.tsx) · [Shared evaluator](../src/lib/scoring/job-relevance.ts)

## What earns points

Each required item weighs 2. Preferred items and other stated requirements weigh 1 each. A supported item earns its full weight. Negated, ambiguous and unevidenced items earn zero. Aliases and repeated items count once at their strongest stated priority. The evaluator rounds `25 × supported weight / total weight` to one decimal. The UI converts this to a whole percentage. In the default lab example, PostgreSQL contributes 2 of 6 total weight, giving 8.3/25 or 33%.

The inventory accepts explicit lists, required/preferred qualifiers and simple duties. Inventory version 3 also expands coordinated software duties that share an object, preserving any explicit team collaboration requirement. For these sentences, the worker can enumerate exact resume fields locally and pass them through the same evidence validator. The saved proposal records this path as `direct-duty-citations/1`. It withholds a score for unfamiliar narrative, disjunctions or mixed priorities it cannot account for. A blank description or recognized boilerplate yields `insufficient`. Omitting an inventoried item yields `extraction_incomplete` and schedules another attempt. Invalid quotations, foreign field paths and duplicate proposal IDs invalidate the response. Qualifications, project technology lists and direct personal actions have separate evidence rules. Other people's work and wishes to learn a skill remain ambiguous. Explicit contradictions cannot earn points.

The resulting number describes documentation in one application. This small, English-language rubric can miss real experience, unfamiliar aliases and nuanced professional claims. Each application has its own evidence trail. The system makes no hiring decision. [Rubric and presentation decision](../DECISIONS.md)

## Worker lifecycle

| Condition | Persisted result |
| --- | --- |
| Submission commits | Pending, with zero attempts |
| Oldest eligible job claimed | Processing, random token, ten-minute lease, one quota reservation and one start event |
| Valid evidence or genuinely sparse job | Scored or insufficient, report and final event written in one transaction |
| Provider outage, timeout, malformed response or missing requirement | Retry after 1, 5, 30 or 120 minutes following attempts 1 through 4 |
| Invalid snapshot, unsupported or oversized input, or missing provider configuration | Terminal failure with an internal error code |
| Fifth failed attempt or fifth lease expiry | Terminal failure |
| A superseded or expired worker finishes | Completion refused, with the current result and audit trail preserved |

The reservation transactions share a short advisory lock. Each selects one eligible row with `FOR UPDATE SKIP LOCKED`, caps active leases globally at two and enforces 20 starts per profile in a rolling 24 hours. A quota-blocked profile cannot obstruct another profile's eligible job. Reservations survive application deletion. Expired leases count against the attempt budget. The provider call has an eight-second timeout and the SDK makes no automatic retries. A crashed worker can cause a repeated external call. A valid token and unexpired lease allow one committed result. [Worker](../src/lib/scoring/application-scoring.ts) · [Database functions](../supabase/migrations/20261130050834_evidence_scoring_jobs.sql)

## Measured evaluation

The archived scorer at `a87e7fe` and the new evaluator ran against equivalent synthetic proposals. The baseline used its actual source and a substituted provider response. The classifier comparison asks whether the required skill received credit. Subjective baseline categories were fixed at zero for this comparison. The 35 development and 15 held-out cases have **AI-authored provisional labels**. Both splits and their citation choices are visible to implementers. These results measure validator behavior on this fixture set. [Cases](../tests/evaluation/cases.ts) · [Evaluation runner](../tests/evaluation/run.ts)

| Set and scorer | TP | FP | TN | FN | Precision | Recall | False-positive rate |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Development, baseline | 14 | 16 | 5 | 0 | 46.7% | 100% | 76.2% |
| Development, current | 14 | 0 | 21 | 0 | 100% | 100% | 0% |
| Held-out, baseline | 5 | 6 | 3 | 1 | 45.5% | 83.3% | 66.7% |
| Held-out, current | 5 | 0 | 9 | 1 | 100% | 83.3% | 0% |

The four-way evidence label matched 35/35 development cases and 14/15 held-out cases. The missed case lists Python explicitly, but its simulated extractor provided no citation. All 50 reports replayed identically. An independent set of six compound descriptions contained 13 expected canonical requirements. The evaluator inventoried all 13 and refused all 13 single-item omissions. On one local Apple Silicon run, evaluator latency was 7.71 ms median and 10.19 ms p95 on development cases, and 1.58 ms median and 12.08 ms p95 on held-out cases. The sample is small, initialization affects timing, and these measurements exclude network latency. Paid provider calls were zero. Human review and live-model behavior remain unmeasured.

### Defect case study

With one required skill, the archived scorer deduplicated matches case-sensitively but checked membership case-insensitively. A stubbed response containing React, react and REACT earned three required matches against one requirement. With the old neutral-category defaults and maximum semantic grades, the real code returned **41/25**. It also returned **25/25** for an unrelated résumé when the provider claimed a React match and omitted Redis. The current evaluator normalizes the source inventory, rejects duplicate IDs, checks every inventoried requirement and validates complete source fields before scoring. Both baseline defects and the omission regression are executable in `npm run evaluate`.

## Local verification

Use Node 22.12 or newer, Git history containing `a87e7fe` and `6eb8162`, and the repository root as your working directory. All database and browser fixtures are disposable and use randomly allocated loopback ports. The database suite starts native PostgreSQL 17.12 and supplies the small Auth surface its SQL tests need. The browser suite starts genuine Supabase Auth 2.199.0 and PostgREST 14.15. It builds a separate app copy with generated local credentials and a simulated Groq endpoint. Browser traffic stays on loopback and the résumé preview uses bundled Lato fonts. An optional `CAREEROS_TEST_LIVE_GROQ_KEY` forwards only the synthetic recovery request to Groq. Dependencies, browser binaries and the existing Next.js font build step need download access on a clean machine.

```sh
npm ci
npm ci --prefix tests/postgres
npm run lint
npx next typegen
npx tsc --noEmit
npm test
npm run evaluate
npm run test:db

NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 \
NEXT_PUBLIC_SUPABASE_ANON_KEY=synthetic-build-only \
GROQ_API_KEY=synthetic-build-only npm run build

export CAREEROS_TEST_BIN_DIR="$(bash tests/postgres/browser-tools.sh)"
npm run test:browser
```

The download helper verifies official checksums for macOS ARM64 and Linux x86-64. Other platforms can supply matching native binaries, with Auth’s migrations beside its executable. Puppeteer uses its installed Chrome or `PUPPETEER_EXECUTABLE_PATH`. The browser test reports the paths to its mobile and desktop screenshots.

Supabase CLI 2.111.0 also applied all 31 recorded migration versions to fresh, August and archived-November loopback databases using `supabase migration up`. Database checks exercise all supported migration histories, ownership, duplicate submission, failure during queue insertion, concurrency across independent connections, lease expiry, quota rollover, fairness, invalid finalization and rollback following an injected audit failure. Browser checks cover initial rendering, mobile overflow, keyboard disclosure, omitted-extraction recovery, browser errors, authenticated application routes, confirmation during a blocked provider response, retry authentication, saved-result replay, withdrawal, reapplication, employer review, historical labels and a PDF download after the source résumé was renamed. [Database integration tests](../tests/postgres/verify.mjs) · [Browser test](../tests/postgres/browser.mjs) · [CI gates](../.github/workflows/ci.yml)

## Migration and scheduling

The August migration repeated seven original `CREATE TABLE` statements and failed with PostgreSQL `42P07` on a fresh database. Only those seven declarations gain `IF NOT EXISTS`. The tests compare the statements with the historical definitions and compare catalog columns, defaults, keys and delete actions when the tables already exist or still need creation. The November version marker represents an archived migration some installations applied. Fresh installations skip its old implementation. The forward migration checks for that version’s worker function, preserves old snapshots, scores, status values and events, imports remaining budgets and recent usage, and disables the superseded worker. A historical score stays historical. Where no snapshot exists, the viewer labels the current linked résumé.

For a future authorized release, check the target's recorded versions against these two histories and take a backup. Stop the previous dispatcher and allow in-flight legacy work to finish. Apply the forward migrations, release the matching application and configure its server-only keys. The two public submission entry points depend on the new submission RPC. Rolling back a running installation means disabling the new schedule, draining workers and retaining the evidence tables and audit data. A former November worker would need its grants and state reconciled separately. Reverting application code alone cannot restore that worker safely.

**Primary scheduler.** The opt-in SQL schedules a once-per-minute check with Supabase Cron, submits HTTPS work only when a slot and eligible work exist, and uses `pg_net` plus Vault. Configure `careeros_scoring_endpoint` as the deployed retry URL and `careeros_scoring_token` as the same random secret of at least 32 characters as the server’s `CRON_SECRET`. This token is scoped to the retry route. The SQL stores only secret names in the cron command. Its preflight checks access to Vault and transient plaintext request headers. On a project that fails those checks, use the fallback or arrange a separately reviewed privilege change. Check extension availability and plan limits on the intended project before activation. [Opt-in SQL](../supabase/ops/scoring-cron.sql) · [Supabase Cron](https://supabase.com/docs/guides/cron) · [Supabase Vault scheduling guidance](https://supabase.com/docs/guides/functions/schedule-functions)

**Daily fallback.** On Vercel Hobby, the supported minimum interval is daily, with hourly invocation precision. The following optional `vercel.json` entry calls the same authenticated dispatcher. A run takes at most two jobs, so a backlog can outlast a day. Retry times in the database express eligibility. Actual recovery also depends on future invocations and available quota. [Vercel Cron plan limits](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing)

```json
{ "crons": [{ "path": "/api/internal/scoring/retry", "schedule": "0 4 * * *" }] }
```

After separate activation, verify a synthetic failed application transitions through retry to completion and inspect both `cron.job_run_details` and the dispatcher’s HTTP result. A successful enqueue alone cannot establish end-to-end delivery. To stop the Supabase schedule, the scheduler owner can run `select cron.unschedule('careeros-score-recovery')`. PostgreSQL also executed the opt-in SQL against synthetic extension interfaces. The test rejected readable headers, captured the minute expression, resolved the secret by name and dispatched only eligible work. Actual extension delivery, hosted scheduling, utilization and deployed configuration remain unverified.

## Privacy and access

Scoring tables sit in an unexposed schema, with RLS enabled and table access revoked from application roles. Scoped routines use an empty search path. Only the service role can claim or finish work. An authenticated candidate can read their own submission. The owning employer can read résumé content and evidence while the application retains its résumé attachment. Removing that attachment withdraws employer access to these records. Operational failures log a stage or code. Raw model payloads, résumé text, tokens and identities stay out of those messages.

The provider request includes allowlisted professional fields. The application omits profile identity, contact fields, URLs and organization identifiers from that mapping. Free-text professional fields may still contain personal details supplied by the applicant. Treat production use of third-party processing and stored snapshots according to the application's data handling and retention commitments.

## Files in the local change

| Area | Paths from the repository root |
| --- | --- |
| Submission and scoring | `src/app/action/applications.ts`, `src/app/api/internal/scoring/retry/route.ts`, `src/lib/ai/job-matcher.ts`, `src/lib/scoring/{application-scoring,job-relevance,read-submission}.ts`, `src/lib/database.types.ts`, `src/lib/validations/resume.ts` |
| Candidate evidence and employer review | `src/components/dashboard/application-evidence.tsx`, `src/components/dashboard/candidate/{applications-board,job-board,job-recommendations,match-analysis}.tsx`, `src/app/dashboard/candidate/applications/[id]/evidence/page.tsx`, `src/app/dashboard/employer/candidates/{page.tsx,[id]/page.tsx,[id]/resume/page.tsx}`, `src/components/dashboard/employer/candidate-review.tsx` |
| Public lab | `src/app/engineering-lab/{page,evidence-lab}.tsx` |
| Database and operations | `supabase/migrations/20260807094936_create_remaining_tables.sql`, `supabase/migrations/20261122000000_application_reliability_and_auditability.sql`, `supabase/migrations/20261130050834_evidence_scoring_jobs.sql`, `supabase/ops/scoring-cron.sql` |
| Verification | `tests/scoring.test.ts`, `tests/evaluation/{cases,run}.ts`, `tests/postgres/{runtime,verify,browser}.mjs`, `tests/postgres/browser-tools.sh`, `tests/postgres/{package.json,package-lock.json}`, `.github/workflows/ci.yml`, `.gitignore`, `package.json` |
| Handover | `README.md`, `DECISIONS.md`, `docs/engineering-lab.md` |

## Owner interview and debugging exercise

1. Why did canonicalizing matched strings alone fail to solve both the 41-point score and the missing-Redis case?
2. Which transaction makes the candidate's receipt safe if the server dies before its first scoring call?
3. With 19 starts already recorded, how do two workers avoid spending the twentieth slot twice? What does deleting an application change?
4. If a provider finishes after its lease expires, what prevents a stale write before and after a new claim? Which failure can still duplicate an external request?
5. How can an employer inspect the résumé that was submitted after the candidate edits it, and which condition cuts off that access?

**Exercise.** In the local fixtures, change the documented PostgreSQL project to a statement attributed to a colleague. Predict its outcome, weight and percentage. Run the evaluator and inspect the exact citation in the lab. Then remove only the Redis proposal entry and identify the validation step that changes the result from a numeric score to an extraction error. Keep the held-out labels fixed.
