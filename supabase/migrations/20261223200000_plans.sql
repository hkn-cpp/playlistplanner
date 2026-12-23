create table public.plans (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (length(id) between 1 and 40),
  -- İstemcinin son değişiklik zamanı (ms). İki cihaz çakışırsa yeni olan kalır.
  u bigint not null,
  data jsonb not null check (octet_length(data::text) < 600000),
  primary key (user_id, id)
);
alter table public.plans enable row level security;
revoke all on public.plans from anon, authenticated;
grant select, insert, update, delete on public.plans to authenticated;
create policy plans_own on public.plans for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create function public.plans_limit() returns trigger language plpgsql set search_path = '' as $$
begin
  if (select count(*) from public.plans p where p.user_id = new.user_id and p.id <> new.id) >= 30 then
    raise exception 'plan_limit' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.plans_limit() from public, anon, authenticated;
create trigger plans_limit before insert on public.plans for each row execute function public.plans_limit();

-- Kayıt işlevinin kötüye kullanımını sınırlar: bir adresten saatte en çok 10 deneme.
create table public.signup_hits (ip_hash text not null, at timestamptz not null default now());
create index on public.signup_hits (ip_hash, at);
alter table public.signup_hits enable row level security;
revoke all on public.signup_hits from anon, authenticated;

create function public.signup_allowed(h text) returns boolean language plpgsql set search_path = '' as $$
begin
  delete from public.signup_hits where at < now() - interval '1 hour';
  insert into public.signup_hits (ip_hash) values (h);
  return (select count(*) from public.signup_hits where ip_hash = h) <= 10;
end $$;
revoke execute on function public.signup_allowed(text) from public, anon, authenticated;
grant execute on function public.signup_allowed(text) to service_role;
grant select, insert, delete on public.signup_hits to service_role;
