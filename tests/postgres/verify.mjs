import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  cluster,
  authFixture,
  versions,
  august,
  november,
  migrate,
  historical,
  sqlFile,
} from "./runtime.mjs";

const { pg, connect } = await cluster();
async function database(name) {
  await pg.createDatabase(name);
  const db = await connect(name);
  await db.query(authFixture);
  return db;
}
const query = async (db, stmt, args = []) => (await db.query(stmt, args)).rows;
const one = async (...args) => (await query(...args))[0];
async function identity(db, role, id = "") {
  await db.query("reset role");
  assert.ok(["authenticated", "service_role", "anon", "postgres"].includes(role));
  await db.query("set role " + role);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
}
async function person(db, role) {
  const id = randomUUID();
  await db.query("insert into auth.users values ($1,$2)", [id, { role }]);
  return id;
}
async function fixture(db) {
  const candidate = await person(db, "candidate");
  const owner = await person(db, "employer");
  const stranger = await person(db, "employer");
  const resume = (
    await one(db, "insert into resumes(profile_id,title) values($1,'Submitted portfolio') returning id", [
      candidate,
    ])
  ).id;
  await db.query("insert into resume_skills(resume_id,skill) values($1,'PostgreSQL')", [resume]);
  const job = await makeJob(db, owner);
  return { candidate, owner, stranger, resume, job };
}
async function makeJob(db, owner) {
  return (
    await one(
      db,
      "insert into jobs(profile_id,title,company,description) values ($1,'Engineer','Lab','Required: PostgreSQL') returning id",
      [owner]
    )
  ).id;
}
async function submit(db, f) {
  await identity(db, "authenticated", f.candidate);
  return (await one(db, "select id from submit_scoring_application($1,$2)", [f.job, f.resume])).id;
}
const read = (db, id) => query(db, "select * from read_application_scoring($1)", [id]);
const claim = (db, id = null) => query(db, "select * from claim_scoring_job($1)", [id]);
const finish = async (db, c, outcome = "scored") =>
  (
    await one(db, "select finish_scoring_job($1,$2,$3,$4,$5,$6) ok", [
      c.application_id,
      c.claim_token,
      outcome,
      outcome === "scored" ? 25 : null,
      outcome === "scored" ? { status: "scored", score: 25 } : null,
      outcome === "retryable" ? "timeout" : null,
    ])
  ).ok;
const tickDue = (db, id) =>
  db.query(
    "update careeros_private.scoring_jobs set available_at=now()-interval '1 second' where application_id=$1",
    [id]
  );

try {
  const duplicate = august.find((name) => name.includes("create_remaining_tables"));
  const earlier = await database("unrepaired");
  try {
    const initial = await sqlFile(august[0]);
    await earlier.query(initial);
    const original = historical("a87e7fe", duplicate);
    assert.equal(
      (await sqlFile(august[0]))
        .slice((await sqlFile(august[0])).indexOf("create table public.resumes"))
        .trim(),
      original.trim()
    );
    assert.equal(
      (await sqlFile(duplicate)).replaceAll("create table if not exists", "create table").trim(),
      original.trim()
    );
    await assert.rejects(earlier.query(original), { code: "42P07" });
    // Reconstruct the alternative installation in which the remaining tables
    // had yet to be created. Compare real catalogs, including FK delete actions.
    const split = await database("split_tables");
    try {
      await split.query(initial.slice(0, initial.indexOf("create table public.resumes")));
      await split.query(await sqlFile(duplicate));
      const columns =
        "select table_name,column_name,udt_name,is_nullable,column_default from information_schema.columns where table_schema='public' order by table_name,ordinal_position";
      const constraints =
        "select c.relname, k.conname, pg_get_constraintdef(k.oid) from pg_constraint k join pg_class c on c.oid=k.conrelid where c.relnamespace='public'::regnamespace order by 1,2";
      for (const statement of [columns, constraints])
        assert.deepEqual(await query(earlier, statement), await query(split, statement));
    } finally {
      await split.end();
    }
  } finally {
    await earlier.end();
  }
  console.log("PASS original duplicate fails; guarded statements match original schema");

  for (const mode of ["fresh", "august", "november"]) {
    const db = await database(mode);
    try {
      if (mode === "fresh") {
        await migrate(db, versions);
      } else {
        await migrate(
          db,
          august.filter((name) => name !== duplicate)
        );
        const f = await fixture(db);
        const h = (
          await one(
            db,
            "insert into applications(job_id,profile_id,resume_id,status,match_score) values($1,$2,$3,'interviewing',19.2) returning id",
            [f.job, f.candidate, f.resume]
          )
        ).id;
        let queue;
        if (mode === "november") {
          await db.query(historical("6eb8162", november));
          const job = await makeJob(db, f.owner);
          queue = (
            await one(
              db,
              `insert into applications(job_id,profile_id,resume_id,score_attempts,score_status,resume_snapshot,job_snapshot)
                        values($1,$2,$3,2,'failed',$4,$5) returning id`,
              [
                job,
                f.candidate,
                f.resume,
                {
                  title: "Frozen",
                  skills: [{ skill: "React" }],
                  education: [],
                  projects: [],
                  experience: [],
                },
                { description: "Required: React" },
              ]
            )
          ).id;
          await db.query("update applications set score_next_retry_at=now() where id=$1", [queue]);
          await db.query(
            "insert into application_scoring_events(application_id,profile_id,attempt,event_type) values($1,$2,2,'attempt_started')",
            [queue, f.candidate]
          );
        }
        await migrate(
          db,
          versions.filter((name) => !august.includes(name) && !(mode === "november" && name === november))
        );
        await identity(db, "authenticated", f.candidate);
        assert.equal((await read(db, h))[0].scoring_state, "legacy");
        await identity(db, "authenticated", f.owner);
        const [linked] = await query(db, "select * from submitted_resume_titles($1)", [f.job]);
        assert.equal(linked.recorded, false);
        assert.equal(linked.title, "Submitted portfolio");
        await identity(db, "authenticated", f.candidate);
        const old = await one(db, "select status,match_score from applications where id=$1", [h]);
        assert.equal(Number(old.match_score), 19.2);
        assert.equal(old.status, mode === "november" ? "interview" : "interviewing");
        if (queue) {
          assert.equal((await read(db, queue))[0].resume_snapshot.title, "Frozen");
          await assert.rejects(db.query("select resume_snapshot from applications"), { code: "42501" });
          await identity(db, "service_role");
          await assert.rejects(db.query("select * from claim_application_scoring(null)"), { code: "42501" });
          assert.equal((await claim(db, queue))[0].attempt, 3);
        }
        // The previous and new submission contracts can both leave legacy rows in place.
        await identity(db, "postgres");
        const candidateJob = await makeJob(db, f.owner);
        const id = await submit(db, { ...f, job: candidateJob });
        const [submission] = await read(db, id);
        assert.equal(submission.scoring_state, "pending");
        assert.equal(submission.resume_snapshot.customSection, undefined);
      }
      console.log("PASS " + mode + " migration path");
    } finally {
      await db.end();
    }
  }

  // Exercise our opt-in SQL and permissions on real PostgreSQL. Stand-ins capture
  // the extension calls without scheduling work or making an outbound HTTP request.
  const scheduler = await database("scheduler");
  try {
    await migrate(scheduler, versions);
    const ops = await readFile(new URL("../../supabase/ops/scoring-cron.sql", import.meta.url), "utf8");
    await scheduler.query(`
      create schema net; create schema vault; create schema cron;
      create table net.http_request_queue(url text, headers jsonb);
      create table vault.decrypted_secrets(name text primary key, decrypted_secret text);
      create table cron.jobs(name text, schedule text, command text);
      create function cron.schedule(text,text,text) returns void language sql as
        'insert into cron.jobs values ($1,$2,$3)';
      create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds integer)
        returns void language sql as 'insert into net.http_request_queue values ($1,$2)';
      insert into vault.decrypted_secrets values
        ('careeros_scoring_endpoint','https://scheduler.example/api/internal/scoring/retry'),
        ('careeros_scoring_token',repeat('synthetic',6));
      grant usage on schema net to authenticated;
      grant select(headers) on net.http_request_queue to authenticated;`);
    await assert.rejects(scheduler.query(ops), /header visibility/);
    await scheduler.query("rollback");
    await scheduler.query("revoke select(headers) on net.http_request_queue from authenticated");
    await scheduler.query(ops);
    const job = await one(scheduler, "select * from cron.jobs");
    assert.equal(job.schedule, "* * * * *");
    assert.ok(!job.command.includes("synthetic"));
    assert.equal((await query(scheduler, job.command)).length, 0);
    const f = await fixture(scheduler);
    const id = await submit(scheduler, f);
    await identity(scheduler, "postgres");
    assert.equal((await query(scheduler, job.command)).length, 1);
    const request = await one(scheduler, "select * from net.http_request_queue");
    assert.equal(request.url, "https://scheduler.example/api/internal/scoring/retry");
    assert.equal(request.headers.Authorization, "Bearer " + "synthetic".repeat(6));
    await claim(scheduler, id);
    assert.equal((await query(scheduler, job.command)).length, 0);
    console.log(
      "PASS scheduler SQL preflight, minute expression, secret lookup and due-work predicate (extension calls simulated)"
    );
  } finally {
    await scheduler.end();
  }

  const sessions = await Promise.all(Array.from({ length: 6 }, () => connect("fresh")));
  const [admin, candidate, employer, stranger, w1, w2] = sessions;
  try {
    const f = await fixture(admin);
    // Rejecting a queue insert must roll back the public application as well.
    await admin.query(
      "alter table careeros_private.scoring_jobs add constraint test_refuse_queue check (false)"
    );
    await assert.rejects(submit(candidate, f), { code: "23514" });
    assert.equal((await one(admin, "select count(*)::int n from applications")).n, 0);
    await admin.query("alter table careeros_private.scoring_jobs drop constraint test_refuse_queue");
    const section = { heading: "Recognition", body: "First award\nSecond award" };
    const oldPayload = { title: "Submitted portfolio", skills: [{ skill: "PostgreSQL" }] };
    const save = (payload) => candidate.query("select save_candidate_resume($1,$2)", [f.resume, payload]);
    await save({ ...oldPayload, customSection: section });
    // A client using the previous save contract must preserve the section.
    await save(oldPayload);
    const id = await submit(candidate, f);
    await assert.rejects(submit(candidate, f), { code: "23505" });
    const otherCandidate = await person(admin, "candidate");
    await identity(stranger, "authenticated", otherCandidate);
    await assert.rejects(
      stranger.query("select * from submit_scoring_application($1,$2)", [f.job, f.resume]),
      { code: "P0002" }
    );
    assert.deepEqual(await read(stranger, id), []);
    assert.equal(
      (await query(stranger, "update applications set status='withdrawn' where id=$1 returning id", [id]))
        .length,
      0
    );
    await identity(employer, "authenticated", f.owner);
    await identity(stranger, "authenticated", f.stranger);
    await assert.rejects(employer.query("select submit_scoring_application($1,$2)", [f.job, f.resume]), {
      code: "42501",
    });
    await assert.rejects(candidate.query("select * from claim_scoring_job(null)"), { code: "42501" });
    await assert.rejects(candidate.query("update applications set match_score=0 where id=$1", [id]), {
      code: "42501",
    });
    await assert.rejects(candidate.query("update applications set status='interview' where id=$1", [id]), {
      code: "42501",
    });
    await assert.rejects(candidate.query("delete from applications where id=$1", [id]), {
      code: "42501",
    });
    await assert.rejects(candidate.query("select * from careeros_private.scoring_jobs"), { code: "42501" });
    assert.equal((await read(stranger, id)).length, 0);
    assert.equal(
      (await query(stranger, "update applications set status='reviewing' where id=$1 returning id", [id]))
        .length,
      0
    );
    assert.equal(
      (await query(employer, "update applications set status='reviewing' where id=$1 returning id", [id]))
        .length,
      1
    );
    await save({ ...oldPayload, customSection: { heading: "", body: "" } });
    assert.deepEqual(await one(candidate, "select custom_section_heading,custom_section_body from resumes where id=$1", [f.resume]),
      { custom_section_heading: null, custom_section_body: null });
    await candidate.query("update resumes set title='Edited afterwards' where id=$1", [f.resume]);
    await admin.query("update jobs set description='Edited job' where id=$1", [f.job]);
    for (const session of [candidate, employer]) {
      const [snapshot] = await read(session, id);
      assert.deepEqual(snapshot.resume_snapshot.customSection, section);
      assert.equal(snapshot.resume_snapshot.title, "Submitted portfolio");
      assert.equal(snapshot.resume_snapshot.skills[0].skill, "PostgreSQL");
      assert.equal(snapshot.job_snapshot.description, "Required: PostgreSQL");
    }
    const titles = (session) => query(session, "select * from submitted_resume_titles($1)", [f.job]);
    assert.deepEqual(await titles(employer), [
      { application_id: id, title: "Submitted portfolio", recorded: true },
    ]);
    assert.deepEqual(await titles(candidate), []);
    assert.deepEqual(await titles(stranger), []);
    const states = (session, ids) => query(session, "select * from read_application_scoring_states($1)", [ids]);
    const pending = { application_id: id, scoring_state: "pending", error_code: null, match_score: null };
    assert.deepEqual(await states(candidate, [id, id, randomUUID()]), [pending]);
    assert.deepEqual(await states(employer, [id]), [pending]);
    assert.deepEqual(await states(candidate, Array.from({ length: 50 }, randomUUID).concat(id)), []);
    assert.deepEqual(await states(candidate, null), []);
    assert.deepEqual(await states(stranger, [id]), []);
    await assert.rejects(employer.query("update applications set status='withdrawn' where id=$1", [id]), {
      code: "42501",
    });
    await identity(stranger, "anon");
    await assert.rejects(titles(stranger), { code: "42501" });
    await assert.rejects(read(stranger, id), { code: "42501" });
    await assert.rejects(states(stranger, [id]), { code: "42501" });
    await identity(stranger, "authenticated", f.stranger);
    console.log(
      "PASS authorized immutable snapshots, duplicate protection, cross-user and worker boundaries"
    );
    await Promise.all([w1, w2].map((db) => identity(db, "service_role")));
    const claims = (await Promise.all([claim(w1, id), claim(w2, id)])).flat();
    assert.equal(claims.length, 1);
    let [c] = claims;
    assert.equal(await finish(w1, c, "retryable"), true);
    assert.deepEqual(await claim(w2, id), []);
    await tickDue(admin, id);
    [c] = await claim(w2, id);
    assert.equal(c.attempt, 2);
    await admin.query(
      "update careeros_private.scoring_jobs set lease_until=now()-interval '1 hour' where application_id=$1",
      [id]
    );
    assert.equal(await finish(w2, c), false, "expired, even before reassignment");
    const [current] = await claim(w1, id);
    assert.equal(current.attempt, 3);
    assert.equal(await finish(w2, c), false, "expired token after reassignment");

    await assert.rejects(
      w1.query("select finish_scoring_job($1,$2,'scored',25,$3,null)", [
        id,
        current.claim_token,
        { status: "scored", score: 0 },
      ]),
      { code: "22023" }
    );

    // Inject a hard audit constraint failure. Both writes must roll back.
    await admin.query(
      "alter table careeros_private.scoring_events add constraint test_reject_commit check(event_type<>'scored')"
    );
    await assert.rejects(finish(w1, current), { code: "23514" });
    assert.equal((await read(candidate, id))[0].scoring_state, "processing");
    assert.equal(
      (await one(admin, "select match_score from applications where id=$1", [id])).match_score,
      null
    );
    await admin.query("alter table careeros_private.scoring_events drop constraint test_reject_commit");
    assert.equal(await finish(w1, current), true);
    assert.equal(await finish(w2, current), false);
    assert.equal((await read(candidate, id))[0].report.score, 25);
    const events = await query(
      admin,
      "select event_type from careeros_private.scoring_events where application_id=$1 order by attempt,created_at",
      [id]
    );
    assert.deepEqual(
      events.map((e) => e.event_type),
      ["started", "retry_wait", "started", "retry_wait", "started", "scored"]
    );
    console.log(
      "PASS simultaneous claims, provider retry, expired/superseded tokens, commit/audit rollback and replay"
    );

    const next = await submit(candidate, { ...f, job: await makeJob(admin, f.owner) });
    for (let attempt = 1; attempt <= 5; attempt++) {
      const [lease] = await claim(w1, next);
      assert.equal(lease.attempt, attempt);
      if (attempt < 5) {
        await finish(w1, lease, "retryable");
        const row = await one(
          admin,
          "select round(extract(epoch from available_at-clock_timestamp()))::int delay from careeros_private.scoring_jobs where application_id=$1",
          [next]
        );
        assert.equal(row.delay, [60, 300, 1800, 7200][attempt - 1]);
        await tickDue(admin, next);
      } else {
        await admin.query(
          "update careeros_private.scoring_jobs set lease_until=now()-interval '1 second' where application_id=$1",
          [next]
        );
      }
    }
    assert.deepEqual(await claim(w2, next), []);
    assert.equal((await read(candidate, next))[0].scoring_state, "failed");
    console.log("PASS all four retry delays and terminal fifth lease expiry");

    const emptyJob = await makeJob(admin, f.owner);
    await admin.query("update jobs set description='' where id=$1", [emptyJob]);
    const empty = await submit(candidate, { ...f, job: emptyJob });
    const [emptyClaim] = await claim(w1, empty);
    await w1.query("select finish_scoring_job($1,$2,'insufficient',null,$3,null)", [
      empty,
      emptyClaim.claim_token,
      { status: "insufficient", score: null },
    ]);
    assert.equal((await read(candidate, empty))[0].scoring_state, "insufficient");
    assert.deepEqual(await claim(w2, empty), []);
    const terminal = await submit(candidate, { ...f, job: await makeJob(admin, f.owner) });
    const [terminalClaim] = await claim(w1, terminal);
    await w1.query("select finish_scoring_job($1,$2,'terminal',null,null,'invalid_snapshot')", [
      terminal,
      terminalClaim.claim_token,
    ]);
    assert.equal((await read(candidate, terminal))[0].scoring_state, "failed");
    // Internal error codes like invalid_snapshot are masked from read_application_scoring_states;
    // safe user-facing explanation codes like unsupported_description are surfaced.
    assert.deepEqual(await states(candidate, [terminal]), [{ application_id: terminal, scoring_state: "failed", error_code: null, match_score: null }]);
    assert.deepEqual(await claim(w2, terminal), []);
    const unsupported = await submit(candidate, { ...f, job: await makeJob(admin, f.owner) });
    const [unsupportedClaim] = await claim(w1, unsupported);
    await w1.query("select finish_scoring_job($1,$2,'terminal',null,null,'unsupported_description')", [
      unsupported,
      unsupportedClaim.claim_token,
    ]);
    assert.deepEqual(await states(candidate, [unsupported]), [{ application_id: unsupported, scoring_state: "failed", error_code: "unsupported_description", match_score: null }]);
    // Verify withdrawn RLS protection: candidate withdraws, employer cannot reactivate directly in SQL.
    assert.equal(
      (await query(candidate, "update applications set status='withdrawn' where id=$1 returning id", [unsupported])).length,
      1
    );
    assert.equal(
      (await query(employer, "update applications set status='reviewing' where id=$1 returning id", [unsupported])).length,
      0
    );
    assert.equal((await one(admin, "select status from applications where id=$1", [unsupported])).status, "withdrawn");
    const concurrent = await submit(candidate, { ...f, job: await makeJob(admin, f.owner) });
    await candidate.query("begin");
    await candidate.query("update applications set status='withdrawn' where id=$1", [concurrent]);
    const employerUpdate = query(employer, "update applications set status='reviewing' where id=$1 returning id", [concurrent]);
    await candidate.query("commit");
    assert.deepEqual(await employerUpdate, []);
    assert.equal((await one(admin, "select status from applications where id=$1", [concurrent])).status, "withdrawn");
    const [zeroClaim] = await claim(w1, concurrent);
    await w1.query("select finish_scoring_job($1,$2,'scored',0,$3,null)", [
      concurrent, zeroClaim.claim_token, { status: "scored", score: 0 },
    ]);
    const [zero] = await states(candidate, [concurrent]);
    assert.equal(zero.scoring_state, "scored");
    assert.notEqual(zero.match_score, null);
    assert.equal(Number(zero.match_score), 0);
    console.log("PASS insufficient job detail, terminal failure, scoring-state masking, and withdrawn RLS protections");

    const queue = [];
    for (let i = 0; i < 3; i++)
      queue.push(await submit(candidate, { ...f, job: await makeJob(admin, f.owner) }));
    const two = (await Promise.all([claim(w1, queue[0]), claim(w2, queue[1])])).flat();
    assert.equal(two.length, 2);
    assert.deepEqual(await claim(w1, queue[2]), []);
    await Promise.all(two.map((c, i) => finish(i ? w1 : w2, c)));
    await admin.query("delete from careeros_private.scoring_usage");
    await admin.query(
      "insert into careeros_private.scoring_usage select $1,now() from generate_series(1,19)",
      [f.candidate]
    );
    const fourth = await submit(candidate, { ...f, job: await makeJob(admin, f.owner) });
    const limited = (await Promise.all([claim(w1, queue[2]), claim(w2, fourth)])).flat();
    assert.equal(limited.length, 1);
    const remaining = limited[0].application_id === fourth ? queue[2] : fourth;
    await finish(w1, limited[0]);
    await admin.query("delete from applications where id=$1", [limited[0].application_id]);
    assert.deepEqual(await claim(w1, remaining), []);
    const other = await fixture(admin);
    const eligible = await submit(candidate, other);
    assert.equal((await claim(w2))[0].application_id, eligible);
    await admin.query(
      "update careeros_private.scoring_usage set started_at=now()-interval '25 hours' where profile_id=$1",
      [f.candidate]
    );
    assert.equal((await claim(w1, remaining))[0].application_id, remaining);
    console.log(
      "PASS global concurrency, rolling quota across concurrent jobs and deletion, fair dispatch and quota expiry"
    );
    await admin.query("delete from resumes where id=$1", [f.resume]);
    const [detached] = await read(employer, id);
    assert.equal(detached.resume_snapshot, null);
    assert.equal(detached.report, null);
    assert.deepEqual(await titles(employer), []);
    console.log("PASS employer evidence access follows attachment removal");
  } finally {
    await Promise.all(sessions.map((c) => c.end()));
  }
} finally {
  await pg.stop();
}
