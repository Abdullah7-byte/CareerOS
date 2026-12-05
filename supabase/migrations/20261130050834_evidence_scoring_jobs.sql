-- Scoring data is deliberately outside the Data API's exposed public schema.
create schema if not exists careeros_private;
revoke all on schema careeros_private from public, anon, authenticated, service_role;

create table careeros_private.scoring_jobs (
    application_id uuid primary key references public.applications on delete cascade,
    profile_id uuid not null references public.profiles on delete cascade,
    resume_snapshot jsonb,
    job_snapshot jsonb,
    state text not null default 'pending' check (state in
        ('pending','processing','retry_wait','failed','scored','insufficient','legacy')),
    attempts integer not null default 0 check (attempts between 0 and 5),
    available_at timestamptz not null default now(),
    claim_token uuid,
    lease_until timestamptz,
    report jsonb,
    error_code text,
    check ((state = 'processing') = (claim_token is not null)),
    check ((state = 'processing') = (lease_until is not null))
);
-- Due-time scan and two-slot occupancy check.
create index scoring_jobs_due on careeros_private.scoring_jobs (available_at, application_id)
    where state in ('pending','retry_wait');
create index scoring_jobs_processing on careeros_private.scoring_jobs (lease_until)
    where state = 'processing';
create table careeros_private.scoring_events (
    application_id uuid not null references careeros_private.scoring_jobs on delete cascade,
    attempt integer not null,
    event_type text not null,
    error_code text,
    created_at timestamptz not null default clock_timestamp(),
    primary key (application_id, attempt, event_type)
);
-- Reservations survive job/application deletion and expire after the rolling window.
create table careeros_private.scoring_usage (
    profile_id uuid not null references public.profiles on delete cascade,
    started_at timestamptz not null default clock_timestamp()
);
-- Claim transactions prune expired reservations across all profiles.
create index scoring_usage_expiry on careeros_private.scoring_usage (started_at);
create index scoring_usage_window on careeros_private.scoring_usage (profile_id, started_at);
revoke all on all tables in schema careeros_private from public, anon, authenticated, service_role;
alter table careeros_private.scoring_jobs enable row level security;
alter table careeros_private.scoring_events enable row level security;
alter table careeros_private.scoring_usage enable row level security;

-- Existing November databases retain the original inputs/results/event history.
-- Only unfinished work with genuine snapshots is adopted. Never infer a snapshot
-- from the current resume. Superseded workers must be stopped for rollout.
do $$
begin
    if to_regprocedure('public.claim_application_scoring(uuid)') is not null then
        revoke all on function public.claim_application_scoring(uuid) from public, anon, authenticated, service_role;
        revoke update on public.applications from service_role;
        revoke update (match_score,resume_snapshot,job_snapshot,score_status,score_breakdown,
            score_rubric_version,score_model_version,score_attempts,score_next_retry_at,
            score_started_at,score_completed_at,score_last_error_code) on public.applications from service_role;
        -- Protect archived snapshots even after ON DELETE SET NULL detaches a resume.
        revoke select on public.applications from public, anon, authenticated;
        grant select (id,profile_id,job_id,resume_id,match_score,status,applied_at,created_at,updated_at)
            on public.applications to authenticated;
        insert into careeros_private.scoring_jobs
            (application_id, profile_id, resume_snapshot, job_snapshot, state, attempts, available_at, error_code)
        select id, profile_id, resume_snapshot, job_snapshot,
            case
                when match_score is not null or score_status in ('scored','legacy') then 'legacy'
                when score_status = 'insufficient' then 'insufficient'
                when resume_snapshot is null or job_snapshot is null or score_attempts >= 5 then 'failed'
                when score_status = 'failed' and score_next_retry_at is null and
                     score_last_error_code is distinct from 'usage_limit' then 'failed'
                else 'retry_wait'
            end, least(5, score_attempts),
            coalesce(score_next_retry_at, score_started_at + interval '10 minutes', now()),
            case when score_attempts >= 5 then 'attempts_exhausted' else score_last_error_code end
        from public.applications;
        insert into careeros_private.scoring_usage(profile_id, started_at)
        select profile_id,created_at from public.application_scoring_events
        where event_type = 'attempt_started' and created_at > now() - interval '24 hours';
    end if;
end;
$$;

create function public.submit_scoring_application(p_job_id uuid, p_resume_id uuid)
returns table(id uuid, profile_id uuid, job_id uuid, resume_id uuid, status text, match_score numeric,
    applied_at timestamptz, created_at timestamptz, updated_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
    actor uuid := auth.uid();
    application uuid;
    resume_doc jsonb;
    job_doc jsonb;
begin
    if actor is null or not exists (select from public.profiles p where p.id = actor and p.role = 'candidate') then
        raise insufficient_privilege using message = 'candidate required';
    end if;
    -- One statement snapshot for the parent rows and every resume section.
    select jsonb_strip_nulls(jsonb_build_object(
        'title', r.title, 'summary', r.summary, 'candidateName', owner.full_name,
        'skills', coalesce((select jsonb_agg(jsonb_build_object('skill', s.skill) order by s.id)
            from public.resume_skills s where s.resume_id=r.id), '[]'),
        'experience', coalesce((select jsonb_agg(jsonb_build_object(
            'company',e.company,'position',e.position,'location',e.location,'startDate',e.start_date,
            'endDate',e.end_date,'isCurrent',e.is_current,'description',e.description) order by e.created_at,e.id)
            from public.resume_experiences e where e.resume_id=r.id), '[]'),
        'education', coalesce((select jsonb_agg(jsonb_build_object(
            'institution',d.institution,'degree',d.degree,'fieldOfStudy',d.field_of_study,
            'grade',d.grade,'startDate',d.start_date,'endDate',d.end_date) order by d.created_at,d.id)
            from public.resume_education d where d.resume_id=r.id), '[]'),
        'projects', coalesce((select jsonb_agg(jsonb_build_object(
            'title',p.title,'description',p.description,'technologies',p.technologies,
            'githubUrl',p.github_url,'liveUrl',p.live_url) order by p.created_at,p.id)
            from public.resume_projects p where p.resume_id=r.id), '[]')
    )), jsonb_build_object('title',j.title,'company',j.company,'description',coalesce(j.description,''))
    into resume_doc, job_doc
    from public.resumes r join public.profiles owner on owner.id=r.profile_id cross join public.jobs j
    where r.id = p_resume_id and r.profile_id = actor and j.id = p_job_id;
    if not found then
        raise exception using errcode = 'P0002', message = 'job or selected resume unavailable';
    end if;
    insert into public.applications(profile_id,job_id,resume_id,status)
    values (actor,p_job_id,p_resume_id,'applied') returning applications.id into application;
    insert into careeros_private.scoring_jobs(application_id,profile_id,resume_snapshot,job_snapshot)
    values (application,actor,resume_doc,job_doc);
    return query select a.id,a.profile_id,a.job_id,a.resume_id,a.status,a.match_score,a.applied_at,a.created_at,a.updated_at
        from public.applications a where a.id=application;
end;
$$;

create function careeros_private.retry_delay(attempt integer)
returns interval language sql immutable strict set search_path = '' as $$
    select (array[interval '1 minute',interval '5 minutes',interval '30 minutes',interval '2 hours'])[attempt];
$$;

create function public.claim_scoring_job(p_application_id uuid default null)
returns table(application_id uuid, claim_token uuid, attempt integer, resume_snapshot jsonb, job_snapshot jsonb)
language plpgsql security definer set search_path = '' as $$
declare
    picked careeros_private.scoring_jobs%rowtype;
    tick timestamptz;
begin
    -- Serializes only the short reservation transaction across all dispatchers.
    -- No connection or lock follows a claim into the provider call.
    perform pg_advisory_xact_lock(761922, 1);
    tick := clock_timestamp();
    with expired as (
        update careeros_private.scoring_jobs j
        set state = case when attempts = 5 then 'failed' else 'retry_wait' end,
            available_at = coalesce(lease_until + careeros_private.retry_delay(attempts), tick),
            error_code = 'lease_expired', claim_token = null, lease_until = null
        where j.state = 'processing' and j.lease_until <= tick
        returning j.application_id, j.attempts, j.state
    )
    insert into careeros_private.scoring_events(application_id,attempt,event_type,error_code)
    select e.application_id,e.attempts,e.state,'lease_expired' from expired e;

    if (select count(*) from careeros_private.scoring_jobs where state = 'processing') >= 2 then return; end if;
    delete from careeros_private.scoring_usage where started_at <= tick - interval '24 hours';
    select j.* into picked from careeros_private.scoring_jobs j
    where j.state in ('pending','retry_wait') and j.available_at <= tick and j.attempts < 5
      and (p_application_id is null or j.application_id = p_application_id)
      and not exists (select 1 from careeros_private.scoring_usage u
                      where u.profile_id = j.profile_id and u.started_at > tick - interval '24 hours'
                      offset 19 limit 1)
    order by j.available_at,j.application_id for update of j skip locked limit 1;
    if not found then return; end if;

    update careeros_private.scoring_jobs j set state='processing', attempts=j.attempts+1,
        claim_token=gen_random_uuid(), lease_until=tick+interval '10 minutes', error_code=null
    where j.application_id=picked.application_id returning j.* into picked;
    insert into careeros_private.scoring_usage values (picked.profile_id,tick);
    insert into careeros_private.scoring_events(application_id,attempt,event_type)
    values (picked.application_id,picked.attempts,'started');
    return query select picked.application_id,picked.claim_token,picked.attempts,picked.resume_snapshot,picked.job_snapshot;
end;
$$;

create function public.finish_scoring_job(p_application_id uuid,p_claim_token uuid,p_outcome text,
    p_score numeric,p_report jsonb,p_error_code text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
    held careeros_private.scoring_jobs%rowtype;
    next_state text;
begin
    select * into held from careeros_private.scoring_jobs j where j.application_id=p_application_id for update;
    if not found or held.state <> 'processing' or held.claim_token is distinct from p_claim_token
        or held.lease_until <= clock_timestamp() then return false; end if;
    if p_outcome is null or p_outcome not in ('scored','insufficient','retryable','terminal')
       or (p_outcome='scored') <> (p_score is not null)
       or (p_score is not null and not (p_score between 0 and 25))
       or (p_outcome in ('scored','insufficient')) <> (p_report is not null)
       or (p_outcome in ('retryable','terminal')) <> (p_error_code is not null)
       or (p_report is not null and (jsonb_typeof(p_report) is distinct from 'object'
           or (p_report->>'status') is distinct from p_outcome
           or (p_report->'score') is distinct from coalesce(to_jsonb(p_score),'null'::jsonb)))
       or p_error_code not in ('invalid_snapshot','provider_unavailable','timeout','invalid_response',
                               'extraction_incomplete','unsupported_description','input_too_large','configuration') then
        raise exception 'invalid scoring outcome' using errcode = '22023';
    end if;
    next_state := case when p_outcome='retryable' and held.attempts<5 then 'retry_wait'
                       when p_outcome in ('retryable','terminal') then 'failed' else p_outcome end;
    update careeros_private.scoring_jobs set state=next_state, claim_token=null, lease_until=null,
        available_at=clock_timestamp()+coalesce(careeros_private.retry_delay(held.attempts),interval '0'),
        report=p_report,error_code=p_error_code where application_id=p_application_id;
    if p_outcome='scored' then
        update public.applications set match_score=p_score where id=p_application_id;
    end if;
    insert into careeros_private.scoring_events(application_id,attempt,event_type,error_code)
    values (p_application_id,held.attempts,next_state,p_error_code);
    return true;
end;
$$;

-- Employer lists need only the title, never entire applicant snapshots.
create function public.submitted_resume_titles(p_job_id uuid)
returns table(application_id uuid, title text, recorded boolean)
language sql stable security definer set search_path = '' as $titles$
    select a.id, case when s.resume_snapshot is not null then s.resume_snapshot->>'title'
        when coalesce(s.state,'legacy')='legacy' then r.title end, s.resume_snapshot is not null
    from public.applications a
    join public.jobs j on j.id=a.job_id
    join public.profiles p on p.id=j.profile_id
    join public.resumes r on r.id=a.resume_id and r.profile_id=a.profile_id
    left join careeros_private.scoring_jobs s on s.application_id=a.id
    where j.id=p_job_id and j.profile_id=auth.uid() and p.role='employer';
$titles$;

create function public.read_application_scoring(p_application_id uuid)
returns table(scoring_state text,report jsonb,resume_snapshot jsonb,job_snapshot jsonb)
language sql stable security definer set search_path = '' as $$
    select coalesce(s.state,'legacy'),
        case when a.profile_id=auth.uid() or a.resume_id is not null then s.report end,
        case when a.profile_id=auth.uid() or a.resume_id is not null then s.resume_snapshot end,
        s.job_snapshot
    from public.applications a left join careeros_private.scoring_jobs s on s.application_id=a.id
    where a.id=p_application_id and (a.profile_id=auth.uid() or exists (
        select from public.jobs j join public.profiles p on p.id=j.profile_id
        where j.id=a.job_id and j.profile_id=auth.uid() and p.role='employer'));
$$;

revoke all on function public.submitted_resume_titles(uuid), public.submit_scoring_application(uuid,uuid), public.read_application_scoring(uuid),
    public.claim_scoring_job(uuid), public.finish_scoring_job(uuid,uuid,text,numeric,jsonb,text)
    from public, anon, authenticated, service_role;
grant execute on function public.submitted_resume_titles(uuid), public.submit_scoring_application(uuid,uuid), public.read_application_scoring(uuid) to authenticated;
grant execute on function public.claim_scoring_job(uuid), public.finish_scoring_job(uuid,uuid,text,numeric,jsonb,text) to service_role;
