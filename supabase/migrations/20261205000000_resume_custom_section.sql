-- The optional section belongs to its resume and is frozen at application time.
alter table public.resumes
    add column custom_section_heading text,
    add column custom_section_body text;

create or replace function public.save_candidate_resume(p_resume_id uuid, p_resume jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    if auth.uid() is null then
        raise exception 'not authenticated';
    end if;

    if not exists (
        select 1 from public.resumes where id = p_resume_id and profile_id = auth.uid()
    ) then
        raise exception 'resume not found';
    end if;

    update public.resumes
    set title = coalesce(nullif(trim(p_resume->>'title'), ''), 'Untitled Resume'),
        summary = nullif(p_resume->>'summary', ''),
        custom_section_heading = case when p_resume ? 'customSection'
            then nullif(p_resume #>> '{customSection,heading}', '') else custom_section_heading end,
        custom_section_body = case when p_resume ? 'customSection'
            then nullif(p_resume #>> '{customSection,body}', '') else custom_section_body end,
        updated_at = now()
    where id = p_resume_id and profile_id = auth.uid();

    delete from public.resume_experiences where resume_id = p_resume_id;
    delete from public.resume_education where resume_id = p_resume_id;
    delete from public.resume_skills where resume_id = p_resume_id;
    delete from public.resume_projects where resume_id = p_resume_id;

    insert into public.resume_experiences (resume_id, company, position, location, start_date, end_date, is_current, description)
    select p_resume_id, item.company, item.position, nullif(item.location, ''),
        nullif(item.start_date, ''), nullif(item.end_date, ''), item.is_current = 'true', nullif(item.description, '')
    from jsonb_to_recordset(coalesce(p_resume->'experience', '[]'::jsonb)) as item(
        company text, position text, location text, start_date text, end_date text, is_current text, description text
    );

    insert into public.resume_education (resume_id, institution, degree, field_of_study, start_date, end_date, grade)
    select p_resume_id, item.institution, item.degree, nullif(item.field_of_study, ''),
        nullif(item.start_date, ''), nullif(item.end_date, ''), nullif(item.grade, '')
    from jsonb_to_recordset(coalesce(p_resume->'education', '[]'::jsonb)) as item(
        institution text, degree text, field_of_study text, start_date text, end_date text, grade text
    );

    insert into public.resume_skills (resume_id, skill)
    select p_resume_id, item.skill
    from jsonb_to_recordset(coalesce(p_resume->'skills', '[]'::jsonb)) as item(skill text);

    insert into public.resume_projects (resume_id, title, description, technologies, github_url, live_url)
    select p_resume_id, item.title, nullif(item.description, ''), nullif(item.technologies, ''), nullif(item.github_url, ''), nullif(item.live_url, '')
    from jsonb_to_recordset(coalesce(p_resume->'projects', '[]'::jsonb)) as item(
        title text, description text, technologies text, github_url text, live_url text
    );
end;
$$;

create or replace function public.submit_scoring_application(p_job_id uuid, p_resume_id uuid)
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
        'customSection', case when r.custom_section_body ~ '[^[:space:]]'
            then jsonb_build_object('heading', coalesce(r.custom_section_heading, ''), 'body', r.custom_section_body) end,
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
