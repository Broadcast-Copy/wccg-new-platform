-- 123_rate_card_spot_prices
-- The deal builder's spot prices were placeholders from 077. These are the
-- station rate card's (2024-2025): one price per spot, whatever its length.
-- Quotes already made keep their own prices (sales_deal_items stores them).
-- A price staff have changed since 077 is left alone.

update public.sales_products
  set name = 'Radio Spot - Any Time', unit_price = 25,
      description = 'Run of schedule: any day, 6 AM to midnight. Station picks placement.'
  where name = ':30 Radio Spot - Run of Schedule' and unit_price = 40;

update public.sales_products
  set name = 'Radio Spot - Morning Drive', unit_price = 60,
      description = 'Monday to Friday, 6 to 10 AM.'
  where name = ':30 Radio Spot - Drive Time' and unit_price = 75;

update public.sales_products
  set name = 'Weekly Spot Package (20 any-time spots)', unit_price = 500,
      description = 'Twenty any-time spots across one week, at the card price of $25 each.'
  where name = 'Weekly Spot Package (20x :30)' and unit_price = 600;

update public.sales_products set is_active = false
  where name = ':60 Radio Spot - Drive Time' and unit_price = 120;

insert into public.sales_products (category, name, description, unit, unit_price)
select 'ad_spot', v.name, v.description, 'spot', v.price
from (values
  ('Radio Spot - Midday', 'Monday to Friday, 10 AM to 3 PM.', 50),
  ('Radio Spot - Afternoon Drive', 'Monday to Friday, 3 to 7 PM.', 40),
  ('Radio Spot - Evening', 'Monday to Friday, 7 PM to midnight.', 30),
  ('Radio Spot - Overnight', 'Midnight to 6 AM.', 15)
) as v(name, description, price)
where not exists (select 1 from public.sales_products p where p.name = v.name);
