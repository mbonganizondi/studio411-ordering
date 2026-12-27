-- Studio411's own content, taken from its public Instagram pages (@studio411eat_out and @studio411cafe) in December 2026.
-- Run once, after seed.sql. It replaces the generic samples.
-- Prices were published by Studio411 unless is_sample is true. Those are placeholders and show as "Demo price".
delete from public.products where is_sample;
delete from public.option_groups where is_sample;

update public.settings set value = '{"name":"Studio411","tagline":"Giving you your Sunday back.","intro":"Full Sunday meals for the whole family, plus breakfast, lunch and coffee from the 411 Café in Florida North.","about":"Studio 411 Eat_Out has cooked for film crews, companies and private functions since 2017. Taste our reputation.","instagram":"https://www.instagram.com/studio411eat_out/","facebook":"https://www.facebook.com/Studio411EatOut/","hero_image":"/brand/sunday-trays.webp","catering_image":"/brand/catering.webp"}' where key = 'brand';
update public.settings set value = '{"online":true,"cash_on_collection":true,"manual_eft":false}' where key = 'payment_methods';
update public.locations set name = 'Studio411 Florida North', whatsapp = '0820411571', email = 'info@studio411eatout.co.za' where slug = 'florida';
-- Demo hours: open every day so the shop can be shown at any time. Real hours still need confirming.
update public.operating_hours set opens = '07:00', closes = '21:00';
insert into public.operating_hours (location_id, service, weekday, opens, closes) select id, s, 0, '07:00', '21:00' from public.locations, unnest(array['delivery','collection']) s where slug = 'florida' on conflict do nothing;
update public.delivery_zones set name = 'Florida and nearby', free_over_cents = null where name = 'Sample zone A';
update public.delivery_zones set name = 'Greater Roodepoort', free_over_cents = null where name = 'Sample zone B';
update public.promotions set name = '10% off your first order' where code = 'INSTA10';
insert into public.banners (title, body, link_url, link_label, is_sample) values ('Sunday meals are back in 2027', 'The kitchen is taking a short festive break in December. Order by Friday for delivery on Sunday.', '/menu#sunday-meals', 'See the Sunday meals', true);

update public.categories set is_active = false;
insert into public.categories (id, slug, name, description, is_active, sort) values
 ('21000000-0000-4000-8000-000000000001','sunday-meals','Sunday meals','A full home-style Sunday meal, delivered to your door. Order by Friday.', true, 0),
 ('21000000-0000-4000-8000-000000000002','cafe-breakfast','Café breakfast','From the 411 Café kitchen.', true, 1),
 ('21000000-0000-4000-8000-000000000003','cafe-lunch','Café lunch','Made to order.', true, 2),
 ('21000000-0000-4000-8000-000000000004','coffee-and-bakes','Coffee and bakes','Bold espresso and something sweet.', true, 3),
 ('21000000-0000-4000-8000-000000000005','sunday-monthly','A month of Sundays','Pay once for four Sundays. The menu changes every week.', true, 4);

insert into public.products (id, category_id, slug, name, description, price_cents, ingredients, allergens, dietary, portion_size, prep_minutes, is_featured, is_popular, is_sample, sort)
select ('41000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, ('21000000-0000-4000-8000-00000000000' || c)::uuid, slug, name, d, price, ing, '{}', di::text[], por, prep, f, pop, samp, n
from (values
 (1,1,'sunday-home-style','Home Style','One protein, one starch, a hot vegetable and a salad. You choose the dishes.',30000,'With honey-glazed carrots and green beans','{}','For 2, 4 or 6',null::int,true,true,false),
 (2,1,'sunday-chefs-choice','Chef''s Choice','Both proteins, one starch, a hot vegetable and a salad.',40000,'Grilled fish with lemon butter and BBQ short rib, with honey-glazed carrots and green beans','{}','For 2, 4 or 6',null,true,true,false),
 (3,1,'sunday-executive','Executive','The full table: both proteins, both starches, a hot vegetable and both salads.',60000,'Grilled fish with lemon butter, BBQ short rib, roasted baby potatoes, savoury rice, honey-glazed carrots and green beans, chickpea and avo salad, broccoli salad','{}','For 2, 4 or 6',null,false,false,false),
 (4,2,'english-breakfast-pancakes','English breakfast with pancakes','Bacon, sausage, eggs, beans, tomato and mushroom, served with pancakes.',9000,'Bacon, sausage, eggs, beans in tomato relish, tomato, mushroom, pancakes','{}',null,20,true,true,false),
 (5,2,'open-sandwich-hollandaise','Open sandwich','Rocket, tomato, eggs, bacon and cheese on sourdough, topped with hollandaise.',7500,'Sourdough, rocket, tomato, eggs, bacon, cheese, hollandaise','{}',null,15,false,true,false),
 (6,3,'rump-steak-mash','Rump steak with mash','Rump steak served with mash and roasted vegetables.',12600,'Rump steak, mash, roasted vegetables','{}',null,25,true,true,false),
 (7,3,'korean-wings-chips','Korean wings with chips','Sticky, sesame-topped wings with a pile of chips.',11000,'Chicken wings, Korean-style sauce, sesame, chips','{}',null,20,false,true,true),
 (8,3,'vegan-bowl','Vegan bowl','Glazed, sesame-topped bites with fresh cucumber. Plant-based and filling.',9500,'Plant-based. Ask us for the full list','{vegan}',null,15,false,false,true),
 (9,4,'cappuccino','Cappuccino','Espresso with textured milk.',3500,'Espresso, milk','{vegetarian}',null,5,false,true,true),
 (10,4,'cappuccino-biscuits','Cappuccino and biscuits','A coffee break: one cappuccino with our chocolate-drizzled biscuits.',5000,'Espresso, milk, biscuits','{vegetarian}',null,5,false,false,true),
 (11,5,'sunday-home-style-month','Home Style, four Sundays','One protein, one starch, a hot vegetable and a salad, every Sunday for a month.',100000,null,'{}','For 2, 4 or 6',null,false,false,false),
 (12,5,'sunday-chefs-choice-month','Chef''s Choice, four Sundays','Two proteins, one starch, a hot vegetable and a salad, every Sunday for a month.',132000,null,'{}','For 2, 4 or 6',null,false,false,false),
 (13,5,'sunday-executive-month','Executive, four Sundays','Two proteins, two starches, a hot vegetable and two salads, every Sunday for a month.',200000,null,'{}','For 2, 4 or 6',null,false,false,false)
) v(n,c,slug,name,d,price,ing,di,por,prep,f,pop,samp);

insert into public.product_images (product_id, url, alt)
select ('41000000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, '/brand/' || img || '.webp', alt from (values
 (1,'oxtail','Trays of slow-cooked stew'), (2,'butter-chicken','Trays of creamy curry with fresh herbs'), (3,'sunday-spread','A Sunday spread of stews, rice, greens and salads'), (4,'breakfast','English breakfast with pancakes, bacon, sausage, eggs and beans'),
 (5,'open-sandwich','Open sandwich covered in hollandaise'), (6,'steak-mash','Rump steak with piped mash and roasted vegetables'), (7,'korean-wings','Sticky Korean wings with chips'), (8,'vegan-bowl','Vegan bowl with glazed bites and cucumber'), (9,'latte','Cappuccino in a tall glass'), (10,'cappuccino','Cappuccino in a Studio411 cup beside a biscuit jar'),
 (11,'sunday-spread','A Sunday spread of stews, rice, greens and salads'), (12,'greek-salad','Greek salads with olives, feta and croutons'), (13,'butter-chicken','Trays of creamy curry with fresh herbs')) v(n,img,alt);
insert into public.product_locations (product_id, location_id) select p.id, l.id from public.products p, public.locations l where l.slug = 'florida' on conflict do nothing;

insert into public.option_groups (id, name, min_select, max_select, sort) values
 ('31000000-0000-4000-8000-000000000001','Family size',1,1,0), ('31000000-0000-4000-8000-000000000002','Family size',1,1,0), ('31000000-0000-4000-8000-000000000003','Family size',1,1,0),
 ('31000000-0000-4000-8000-000000000004','Protein',1,1,1), ('31000000-0000-4000-8000-000000000005','Starch',1,1,2), ('31000000-0000-4000-8000-000000000006','Salad',1,1,3), ('31000000-0000-4000-8000-000000000007','Add dessert: vanilla panna cotta and seasonal compote',0,1,4),
 ('31000000-0000-4000-8000-000000000011','Family size',1,1,0), ('31000000-0000-4000-8000-000000000012','Family size',1,1,0), ('31000000-0000-4000-8000-000000000013','Family size',1,1,0), ('31000000-0000-4000-8000-000000000014','Add dessert every Sunday',0,1,1);
insert into public.options (group_id, name, price_cents, sort) select ('31000000-0000-4000-8000-0000000000' || g)::uuid, name, price, s from (values
 ('01','For 2',0,0),('01','For 4',30000,1),('01','For 6',60000,2), ('02','For 2',0,0),('02','For 4',40000,1),('02','For 6',80000,2), ('03','For 2',0,0),('03','For 4',60000,1),('03','For 6',120000,2),
 ('04','BBQ short rib',0,0),('04','Grilled fish with lemon butter',0,1), ('05','Roasted baby potatoes',0,0),('05','Savoury rice',0,1), ('06','Chickpea and avo salad',0,0),('06','Broccoli salad',0,1),
 ('07','Dessert for 2',12000,0),('07','Dessert for 4',24000,1),('07','Dessert for 6',36000,2),
 ('11','For 2',0,0),('11','For 4',100000,1),('11','For 6',200000,2), ('12','For 2',0,0),('12','For 4',132000,1),('12','For 6',264000,2), ('13','For 2',0,0),('13','For 4',200000,1),('13','For 6',400000,2),
 ('14','Dessert for 2',48000,0),('14','Dessert for 4',96000,1),('14','Dessert for 6',144000,2)) v(g,name,price,s);
insert into public.product_option_groups (product_id, group_id, sort) select ('41000000-0000-4000-8000-0000000000' || p)::uuid, ('31000000-0000-4000-8000-0000000000' || g)::uuid, s from (values
 ('01','01',0),('01','04',1),('01','05',2),('01','06',3),('01','07',4), ('02','02',0),('02','05',2),('02','06',3),('02','07',4), ('03','03',0),('03','07',4),
 ('11','11',0),('11','14',1),('12','12',0),('12','14',1),('13','13',0),('13','14',1)) v(p,g,s);
