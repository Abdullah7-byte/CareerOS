alter table public.jobs
    add column compensation text
    check (compensation is null or (length(btrim(compensation)) > 0 and length(compensation) <= 100));
