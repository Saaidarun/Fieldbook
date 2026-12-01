begin;

create table public.fieldbook_records (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (id ~ '^[-a-zA-Z0-9]{1,100}$'),
  record jsonb not null check (
    jsonb_typeof(record) = 'object' and record ? 'id' and
    coalesce(record ->> 'id' = id, false)
  ),
  revision uuid not null default gen_random_uuid(),
  primary key (user_id, id)
);

alter table public.fieldbook_records enable row level security;
revoke all on public.fieldbook_records from public, anon, authenticated;
grant select, delete on public.fieldbook_records to authenticated;
grant insert (user_id, id, record), update (record) on public.fieldbook_records to authenticated;

create policy "Users manage their own farm records"
  on public.fieldbook_records for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create function public.fieldbook_set_revision()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.revision := gen_random_uuid();
  return new;
end;
$$;

create trigger fieldbook_set_revision
before update on public.fieldbook_records
for each row execute function public.fieldbook_set_revision();

commit;
