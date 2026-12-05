-- Additive migration: old campaigns remain shared, with unchanged items/dates/prices.
-- Existing management permissions, background validation and RLS remain intact.
begin;
alter table public.showroom_promotion_campaigns
  add column if not exists company text not null default 'ALL'
  constraint showroom_campaign_company_check check (company in ('ALL','LPL','LPH'));

create or replace function public.validate_showroom_item_discounts()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare item jsonb;
begin
  if jsonb_typeof(new.items) = 'array' then
    for item in select value from jsonb_array_elements(new.items) loop
      if item ? 'discount_percent' and item->'discount_percent' <> 'null'::jsonb then
        if jsonb_typeof(item->'discount_percent') <> 'number' then
          raise exception 'Item discount must be a number';
        end if;
        if (item->>'discount_percent')::numeric < 0 or (item->>'discount_percent')::numeric > 100 then
          raise exception 'Item discount must be between 0 and 100';
        end if;
      end if;
    end loop;
  end if;
  return new;
end $$;
revoke all on function public.validate_showroom_item_discounts() from public, anon, authenticated;
drop trigger if exists validate_showroom_item_discounts on public.showroom_promotion_campaigns;
create trigger validate_showroom_item_discounts before insert or update of items
on public.showroom_promotion_campaigns for each row execute function public.validate_showroom_item_discounts();
commit;
