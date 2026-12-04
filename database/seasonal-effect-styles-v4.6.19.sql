-- Additive V4.6.19 upgrade. Existing schedule rows keep their IDs and settings.
-- Do not delete or recreate the live schedules table.
begin;
alter table public.showroom_effect_schedules
  add column if not exists style text not null default 'elegant';
alter table public.showroom_effect_schedules
  drop constraint if exists showroom_effect_schedules_style_check;
alter table public.showroom_effect_schedules
  add constraint showroom_effect_schedules_style_check
  check (style in ('subtle','elegant','festive'));
alter table public.showroom_effect_schedules
  drop constraint if exists showroom_effect_schedules_effect_check;
alter table public.showroom_effect_schedules
  add constraint showroom_effect_schedules_effect_check
  check (effect in ('snow','gold','petals','fireworks','lanterns','none'));
grant insert(style), update(style)
  on public.showroom_effect_schedules to authenticated;
-- Existing Admin/Super Admin RLS policies and revision trigger remain in force.
commit;
