-- Batch read-only scoring state lookup for list views and bounded client polling.
-- Exposes only safe state metadata to the owning candidate or job owner.
create or replace function public.read_application_scoring_states(p_application_ids uuid[])
returns table(application_id uuid, scoring_state text, error_code text, match_score numeric)
language sql stable security definer set search_path = '' as $$
    select
        a.id as application_id,
        coalesce(s.state, 'legacy') as scoring_state,
        case
            when s.error_code in ('unsupported_description', 'input_too_large') then s.error_code
            else null
        end as error_code,
        a.match_score
    from public.applications a
    left join careeros_private.scoring_jobs s on s.application_id = a.id
    where (select auth.uid()) is not null
      and a.id = any((coalesce(p_application_ids, '{}'::uuid[]))[1:50])
      and (
          a.profile_id = (select auth.uid())
          or exists (
              select 1
              from public.jobs j
              join public.profiles p on p.id = j.profile_id
              where j.id = a.job_id
                and j.profile_id = (select auth.uid())
                and p.role = 'employer'
          )
      );
$$;

revoke all on function public.read_application_scoring_states(uuid[]) from public, anon, authenticated, service_role;
grant execute on function public.read_application_scoring_states(uuid[]) to authenticated;

-- Enforce at the RLS layer that withdrawn applications cannot be reactivated
-- or altered by employers, employers cannot set status to withdrawn, and
-- legacy permissive policies cannot bypass these checks.
drop policy if exists "Job owners can update applications for their jobs" on public.applications;
drop policy if exists "Employers can update applications for their own jobs" on public.applications;
drop policy if exists "Users can delete their own applications" on public.applications;
revoke update, delete on table public.applications from public, anon, authenticated;
grant update (status) on table public.applications to authenticated;

create policy "Employers can update applications for their own jobs"
on public.applications
for update
to authenticated
using (
    status <> 'withdrawn'
    and public.is_job_owner(job_id)
    and exists (
        select 1
        from public.profiles
        where profiles.id = (select auth.uid())
          and profiles.role = 'employer'
    )
)
with check (
    status in ('applied', 'reviewing', 'interview', 'offer', 'rejected', 'hired')
    and public.is_job_owner(job_id)
    and exists (
        select 1
        from public.profiles
        where profiles.id = (select auth.uid())
          and profiles.role = 'employer'
    )
);
