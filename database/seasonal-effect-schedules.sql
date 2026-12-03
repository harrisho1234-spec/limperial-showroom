-- Additive V4.6.12 migration; V4.6.11 settings remain unchanged.
begin;
create table public.showroom_effect_schedules (
  id uuid primary key default gen_random_uuid(),
  effect text not null check (effect in ('snow','gold','petals','none')),
  start_date date not null check (start_date between date '2000-01-01' and date '9999-12-31'),
  end_date date not null check (end_date between start_date and date '9999-12-31'),
  duration integer not null default 8 check (duration in (0,5,8,15)),
  audience text not null default 'all' check (audience in ('all','management')),
  enabled boolean not null default true,
  priority integer not null default 0 check (priority between 0 and 100),
  revision integer not null default 1,
  updated_at timestamptz not null default now()
);
alter table public.showroom_effect_schedules enable row level security;
revoke all on public.showroom_effect_schedules from public, anon, authenticated;
grant select on public.showroom_effect_schedules to anon, authenticated;
grant insert (effect,start_date,end_date,duration,audience,enabled,priority),
      update (effect,start_date,end_date,duration,audience,enabled,priority), delete
on public.showroom_effect_schedules to authenticated;
create policy effect_schedules_read on public.showroom_effect_schedules for select to anon,authenticated using (true);
create policy effect_schedules_insert on public.showroom_effect_schedules for insert to authenticated
with check ((select public.current_app_role()) in ('admin','super_admin'));
create policy effect_schedules_update on public.showroom_effect_schedules for update to authenticated
using ((select public.current_app_role()) in ('admin','super_admin'))
with check ((select public.current_app_role()) in ('admin','super_admin'));
create policy effect_schedules_delete on public.showroom_effect_schedules for delete to authenticated
using ((select public.current_app_role()) in ('admin','super_admin'));
create trigger showroom_effect_schedules_revision before update on public.showroom_effect_schedules
for each row execute function public.touch_showroom_effect_settings();
insert into public.showroom_effect_schedules(effect,start_date,end_date,duration,audience,enabled)
values ('snow','2026-12-01','2027-01-05',8,'all',true);
commit;
