-- Starting content. Everything flagged is_sample is a PLACEHOLDER, not Studio411's real menu,
-- prices, hours or delivery area. The dashboard lists what still needs replacing before launch.
insert into public.settings (key, value, is_public) values
 ('brand', '{"name":"Studio411","tagline":"Healthy food, ready when you are.","about":"Studio 411 Eat_Out has cooked for film crews, companies and private functions since 2017.","instagram":"","facebook":""}', true),
 ('payment_methods', '{"online":true,"cash_on_collection":false,"manual_eft":false}', true),
 ('eft_details', '{"text":""}', false),
 ('confirmations', '{"hours":false,"zones":false,"contact":false}', false);

insert into public.locations (id, slug, name, address, suburb, postal_code, is_active, delivery_enabled, collection_enabled, sort) values
 ('10000000-0000-4000-8000-000000000001','florida','Studio411 Florida','31 Beacon Road, Building 4','Florida North','1709', true, true, true, 0),
 ('10000000-0000-4000-8000-000000000002','diepkloof','Studio411 Diepkloof', null,'Diepkloof','1862', false, false, false, 1);

insert into public.operating_hours (location_id, service, weekday, opens, closes)
 select '10000000-0000-4000-8000-000000000001', s, d, case when s = 'delivery' then time '09:00' else time '08:00' end, case when d = 6 then time '14:00' when s = 'delivery' then time '16:00' else time '17:00' end
 from unnest(array['delivery','collection']) s, generate_series(1,6) d;

insert into public.delivery_zones (location_id, name, suburbs, fee_cents, min_order_cents, free_over_cents, eta_min, eta_max, is_sample, sort) values
 ('10000000-0000-4000-8000-000000000001','Sample zone A','{Florida,"Florida North","Florida Park","Florida Hills"}',2500,8000,40000,25,45,true,0),
 ('10000000-0000-4000-8000-000000000001','Sample zone B','{Roodepoort,Discovery,Horizon,Constantia Kloof}',4500,15000,60000,40,65,true,1);

insert into public.categories (id, slug, name, description, is_active, sort) values
 ('20000000-0000-4000-8000-000000000001','ready-to-eat','Ready-to-eat meals','Cooked, portioned and packed to eat now or heat later.', true, 0),
 ('20000000-0000-4000-8000-000000000002','smoothies','Smoothies','Blended to order.', true, 1),
 ('20000000-0000-4000-8000-000000000003','coffee','Espresso and coffee','Pulled fresh for every order.', true, 2),
 ('20000000-0000-4000-8000-000000000004','breakfast','Breakfast', null, false, 3),
 ('20000000-0000-4000-8000-000000000005','salads','Salads', null, false, 4),
 ('20000000-0000-4000-8000-000000000006','sandwiches-wraps','Sandwiches and wraps', null, false, 5),
 ('20000000-0000-4000-8000-000000000007','lunch','Lunch', null, false, 6),
 ('20000000-0000-4000-8000-000000000008','snacks-desserts','Snacks and desserts', null, false, 7);

insert into public.option_groups (id, name, min_select, max_select, is_sample, sort) values
 ('30000000-0000-4000-8000-000000000001','Extra protein',0,2,true,0),
 ('30000000-0000-4000-8000-000000000002','Toppings',0,4,true,1),
 ('30000000-0000-4000-8000-000000000003','Add a side',0,2,true,2),
 ('30000000-0000-4000-8000-000000000004','Milk',1,1,true,0),
 ('30000000-0000-4000-8000-000000000005','Cup size',1,1,true,1),
 ('30000000-0000-4000-8000-000000000006','Smoothie boost',0,2,true,0);
insert into public.options (group_id, name, price_cents, sort) values
 ('30000000-0000-4000-8000-000000000001','Grilled chicken',2500,0),('30000000-0000-4000-8000-000000000001','Boiled egg',1000,1),('30000000-0000-4000-8000-000000000001','Chickpeas',1200,2),
 ('30000000-0000-4000-8000-000000000002','Avocado',1800,0),('30000000-0000-4000-8000-000000000002','Feta',1200,1),('30000000-0000-4000-8000-000000000002','Toasted seeds',800,2),('30000000-0000-4000-8000-000000000002','Chilli oil',500,3),
 ('30000000-0000-4000-8000-000000000003','Side salad',2200,0),('30000000-0000-4000-8000-000000000003','Roast vegetables',2500,1),
 ('30000000-0000-4000-8000-000000000004','Full cream',0,0),('30000000-0000-4000-8000-000000000004','Low fat',0,1),('30000000-0000-4000-8000-000000000004','Oat',900,2),
 ('30000000-0000-4000-8000-000000000005','Regular',0,0),('30000000-0000-4000-8000-000000000005','Large',700,1),
 ('30000000-0000-4000-8000-000000000006','Protein powder',1800,0),('30000000-0000-4000-8000-000000000006','Peanut butter',1000,1);

insert into public.products (id, category_id, slug, name, description, price_cents, special_price_cents, ingredients, allergens, dietary, portion_size, prep_minutes, is_featured, is_popular, is_sample, sort)
select ('40000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, ('20000000-0000-4000-8000-00000000000' || c)::uuid, slug, name, d, price, sp, ing, al::text[], di::text[], por, prep, f, pop, true, n
from (values
 (1,1,'sample-chicken-grain-bowl','Chicken grain bowl','Sample item. Grilled chicken over grains with greens, tomato and avocado.',9500,null::int,'Chicken breast, brown rice, spinach, tomato, avocado, lemon dressing','{}','{high-protein,gluten-free}','450 g',20,true,true),
 (2,1,'sample-beef-stew-samp','Beef stew and samp','Sample item. Slow-cooked beef with samp and beans.',11000,null,'Beef, samp, sugar beans, carrot, onion, beef stock','{celery}','{high-protein}','500 g',20,true,true),
 (3,1,'sample-roast-veg-chickpea','Roast vegetable and chickpea bowl','Sample item. Sweet potato, beetroot and chickpeas on greens.',8500,6900,'Sweet potato, beetroot, chickpeas, spinach, pumpkin seeds, tahini','{sesame}','{vegan,gluten-free}','420 g',15,true,false),
 (4,1,'sample-grilled-hake','Grilled hake and greens','Sample item. Hake with lemon, new potatoes and green beans.',12500,null,'Hake, baby potatoes, green beans, lemon, olive oil','{fish}','{high-protein,gluten-free}','430 g',25,false,true),
 (5,1,'sample-egg-avo-bowl','Egg and avocado bowl','Sample item. Soft eggs, avocado, cucumber and tomato.',7800,null,'Eggs, avocado, cucumber, tomato, spinach, toasted seeds','{egg,sesame}','{vegetarian,gluten-free}','350 g',12,false,false),
 (6,1,'sample-chicken-pap-chakalaka','Chicken, pap and chakalaka','Sample item. Grilled chicken with pap and chakalaka.',9900,null,'Chicken thigh, maize meal, beans, carrot, pepper, tomato','{}','{high-protein}','550 g',20,false,true),
 (7,2,'sample-green-smoothie','Green smoothie','Sample item. Spinach, apple, banana and ginger.',5500,null,'Spinach, apple, banana, ginger, water','{}','{vegan,gluten-free}','400 ml',6,true,true),
 (8,2,'sample-berry-smoothie','Berry smoothie','Sample item. Mixed berries, banana and yoghurt.',5900,null,'Mixed berries, banana, yoghurt, honey','{milk}','{vegetarian,gluten-free}','400 ml',6,false,true),
 (9,2,'sample-mango-smoothie','Mango smoothie','Sample item. Mango, orange and carrot.',5700,null,'Mango, orange, carrot, water','{}','{vegan,gluten-free}','400 ml',6,false,false),
 (10,3,'sample-cappuccino','Cappuccino','Sample item. Double espresso with textured milk.',3200,null,'Espresso, milk','{milk}','{vegetarian}','250 ml',5,false,true),
 (11,3,'sample-flat-white','Flat white','Sample item. Double espresso, less foam.',3400,null,'Espresso, milk','{milk}','{vegetarian}','200 ml',5,false,false),
 (12,3,'sample-espresso','Espresso','Sample item. A single shot.',2200,null,'Espresso','{}','{vegan}','30 ml',3,false,false)
) v(n,c,slug,name,d,price,sp,ing,al,di,por,prep,f,pop);

insert into public.product_images (product_id, url, alt, is_placeholder)
 select id, '/food/' || replace(slug, 'sample-', '') || '.webp', 'Illustration of ' || lower(name), true from public.products;
insert into public.product_locations (product_id, location_id, is_sold_out) select id, '10000000-0000-4000-8000-000000000001', slug = 'sample-mango-smoothie' from public.products;
insert into public.product_option_groups (product_id, group_id, sort)
 select p.id, g.id, g.sort from public.products p join public.option_groups g on
  (p.category_id::text like '%1' and g.id::text ~ '[123]$') or (p.category_id::text like '%2' and g.id::text like '%6') or (p.slug in ('sample-cappuccino','sample-flat-white') and g.id::text ~ '[45]$');

insert into public.promotions (name, code, kind, value, min_spend_cents, max_per_customer, is_sample) values
 ('Sample: 10% off a first order','INSTA10','percent',10,10000,1,true);
insert into public.testimonials (author, quote, source) values ('Success Buhle Ngobeni', 'You guys are the best, really impressed with your service', 'Studio 411 Eat_Out website');
