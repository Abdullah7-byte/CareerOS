-- Opt-in only, outside migrations. Run as the trusted scheduler owner.
-- Prerequisites: pg_cron, pg_net, Vault, and the two named Vault secrets.
-- The gateway token authorizes only the bounded scoring dispatcher.
begin;
do $check$
declare
    endpoint text;
    worker_secret text;
begin
    select decrypted_secret into strict endpoint from vault.decrypted_secrets where name='careeros_scoring_endpoint';
    select decrypted_secret into strict worker_secret from vault.decrypted_secrets where name='careeros_scoring_token';
    if endpoint is null or worker_secret is null or endpoint !~ '^https://[a-zA-Z0-9.-]+/api/internal/scoring/retry$'
        or length(worker_secret) < 32 then raise exception 'Invalid scoring scheduler configuration'; end if;
    -- pg_net buffers plaintext headers until transmission. A project with
    -- untrusted readers of those headers must use the external fallback.
    if exists (select from pg_roles r where (r.rolcanlogin or r.rolname in ('anon','authenticated'))
        and not r.rolsuper and r.rolname not in (current_user,'supabase_admin')
        and has_schema_privilege(r.oid,'net','usage')
        and (has_column_privilege(r.oid,'net.http_request_queue','headers','select')
           or has_column_privilege(r.oid,'net.http_request_queue','url','update'))) then
        raise exception 'Review pg_net header visibility before enabling scoring cron';
    end if;
    if exists (select from pg_roles r where r.rolname in ('anon','authenticated') and
        has_schema_privilege(r.oid,'vault','usage') and
        has_column_privilege(r.oid,'vault.decrypted_secrets','decrypted_secret','select')) then
        raise exception 'Vault secrets readable by application roles';
    end if;
end;
$check$;
select cron.schedule('careeros-score-recovery','* * * * *',$job$
    select net.http_post(
        url := (select decrypted_secret from vault.decrypted_secrets where name='careeros_scoring_endpoint'),
        headers := jsonb_build_object('Authorization','Bearer ' ||
            (select decrypted_secret from vault.decrypted_secrets where name='careeros_scoring_token'),
            'Content-Type','application/json'),
        body := '{}'::jsonb, timeout_milliseconds := 25000
    )
    where (select count(*) from careeros_private.scoring_jobs where state='processing' and lease_until>now())<2
      and exists (select from careeros_private.scoring_jobs j
        where (j.state='processing' and j.lease_until<=now()) or
            (j.state in ('pending','retry_wait') and j.available_at<=now() and j.attempts<5 and
                not exists (select from careeros_private.scoring_usage u where u.profile_id=j.profile_id
                    and u.started_at>now()-interval '24 hours' offset 19 limit 1)));
$job$);
commit;
