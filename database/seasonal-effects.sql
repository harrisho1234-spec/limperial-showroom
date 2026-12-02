-- Additive, isolated shared settings. Existing products, orders and campaigns are untouched.
begin;
create table if not exists public.showroom_effect_settings (
  id text primary key default 'default' check (id = 'default'),
  enabled boolean not null default true,
  effect text not null default 'snow' check (effect in ('snow','gold','petals','none')),
  duration integer not null default 8 check (duration in (0,5,8,15)),
  automatic boolean not null default true,
  revision integer not null default 1,
  updated_at timestamptz not null default now()
);
insert into public.showroom_effect_settings (id) values ('default') on conflict (id) do nothing;
alter table public.showroom_effect_settings enable row level security;
revoke all on public.showroom_effect_settings from public, anon, authenticated;
grant select on public.showroom_effect_settings to anon, authenticated;
grant update (enabled,effect,duration,automatic) on public.showroom_effect_settings to authenticated;
create policy effects_read on public.showroom_effect_settings for select to anon, authenticated using (id='default');
create policy effects_admin_update on public.showroom_effect_settings for update to authenticated
using ((select public.current_app_role()) in ('admin','super_admin'))
with check ((select public.current_app_role()) in ('admin','super_admin'));
create function public.touch_showroom_effect_settings() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := clock_timestamp();
  return new;
end $$;
revoke all on function public.touch_showroom_effect_settings() from public,anon,authenticated;
create trigger showroom_effect_settings_revision before update on public.showroom_effect_settings
for each row execute function public.touch_showroom_effect_settings();
commit;
