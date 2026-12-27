-- Row Level Security and grants. Nothing is reachable unless a policy below allows it.
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
grant usage on schema public to anon, authenticated, service_role;
grant usage on all sequences in schema public to service_role;

-- ---------- Public menu and site content ----------
do $$ declare r record; begin
  for r in select * from (values
    ('locations','is_active'), ('operating_hours','true'), ('location_closures','true'), ('categories','is_active'), ('products','is_active'),
    ('product_images','true'), ('option_groups','true'), ('options','true'), ('product_option_groups','true'), ('product_locations','true'),
    ('delivery_zones','is_active'), ('settings','is_public'), ('banners','is_active'), ('testimonials','is_active')) v(t, cond) loop
    execute format('grant select on public.%I to anon, authenticated', r.t);
    execute format('create policy "public read" on public.%I for select to anon, authenticated using (%s)', r.t, r.cond);
  end loop;
end $$;
-- ---------- Staff management, by permission ----------
do $$ declare r record; begin
  -- Shared by every location
  for r in select * from (values
    ('categories','menu.manage'), ('products','menu.manage'), ('product_images','menu.manage'), ('option_groups','menu.manage'), ('options','menu.manage'),
    ('product_option_groups','menu.manage'), ('settings','settings.manage'), ('banners','settings.manage'), ('testimonials','settings.manage'), ('locations','settings.manage')) v(t, perm) loop
    execute format('grant insert, update, delete on public.%I to authenticated', r.t);
    execute format('create policy "staff manage" on public.%I for all to authenticated using (public.has_global_perm(%L)) with check (public.has_global_perm(%L))', r.t, r.perm, r.perm);
  end loop;
  -- Belonging to one location
  for r in select * from (values
    ('operating_hours','delivery.manage'), ('location_closures','delivery.manage'), ('delivery_zones','delivery.manage'), ('product_locations','availability.manage')) v(t, perm) loop
    execute format('grant insert, update, delete on public.%I to authenticated', r.t);
    execute format('create policy "staff manage" on public.%I for all to authenticated using (public.has_perm(%L, location_id)) with check (public.has_perm(%L, location_id))', r.t, r.perm, r.perm);
  end loop;
end $$;
grant select, insert, update, delete on public.location_alerts to authenticated;
create policy "staff manage" on public.location_alerts for all to authenticated using (public.has_perm('delivery.manage', location_id)) with check (public.has_perm('delivery.manage', location_id));
-- Location managers may change delivery and collection switches for their own location only.
create policy "location staff update" on public.locations for update to authenticated using (public.has_perm('delivery.manage', id)) with check (public.has_perm('delivery.manage', id));
create policy "staff read" on public.locations for select to authenticated using (public.has_perm('orders.view', id));
create policy "staff read" on public.products for select to authenticated using (public.has_perm('orders.view'));
create policy "staff read" on public.categories for select to authenticated using (public.has_perm('orders.view'));

grant select, insert, update, delete on public.promotions to authenticated;
create policy "staff manage" on public.promotions for all to authenticated
  using (public.has_global_perm('promotions.manage') or (location_id is not null and public.has_perm('promotions.manage', location_id)))
  with check (public.has_global_perm('promotions.manage') or (location_id is not null and public.has_perm('promotions.manage', location_id)));
grant select on public.promotion_redemptions to authenticated;
create policy "staff read" on public.promotion_redemptions for select to authenticated using (public.has_perm('promotions.manage'));

grant select, insert, update, delete on public.drivers to authenticated;
create policy "staff read" on public.drivers for select to authenticated using (public.has_perm('orders.view', location_id));
create policy "staff manage" on public.drivers for all to authenticated
  using (public.has_global_perm('delivery.manage') or (location_id is not null and public.has_perm('delivery.manage', location_id)))
  with check (public.has_global_perm('delivery.manage') or (location_id is not null and public.has_perm('delivery.manage', location_id)));

-- ---------- Customers: own rows only ----------
grant select, insert, update on public.profiles to authenticated;
create policy "own profile" on public.profiles for all to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
grant select, insert, update, delete on public.customer_addresses to authenticated;
create policy "own addresses" on public.customer_addresses for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, delete on public.favourites to authenticated;
create policy "own favourites" on public.favourites for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------- Orders: read only. Every change goes through an audited function ----------
grant select on public.orders, public.order_items, public.order_item_options, public.order_events, public.order_notes, public.payments, public.notifications to authenticated;
create policy "own or staff" on public.orders for select to authenticated using (user_id = (select auth.uid()) or public.has_perm('orders.view', location_id));
create policy "via order" on public.order_items for select to authenticated using (exists (select 1 from public.orders o where o.id = order_id));
create policy "via order" on public.order_item_options for select to authenticated using (exists (select 1 from public.order_items i where i.id = order_item_id));
do $$ declare t text; begin
  foreach t in array array['order_events','order_notes','payments','notifications'] loop
    execute format('create policy "staff read" on public.%I for select to authenticated using (exists (select 1 from public.orders o where o.id = order_id and public.has_perm(''orders.view'', o.location_id)))', t);
  end loop;
end $$;
grant insert (order_id, body) on public.order_notes to authenticated;
create policy "staff add" on public.order_notes for insert to authenticated with check (exists (select 1 from public.orders o where o.id = order_id and public.has_perm('orders.manage', o.location_id)));

-- ---------- Staff and roles ----------
grant select on public.staff, public.roles, public.permissions, public.role_permissions to authenticated;
grant insert, update, delete on public.staff to authenticated;
create policy "read" on public.staff for select to authenticated using (user_id = (select auth.uid()) or public.has_global_perm('staff.manage'));
-- Nobody can edit their own staff row, so a staff member cannot promote or lock out themselves.
create policy "manage others" on public.staff for insert to authenticated with check (public.has_global_perm('staff.manage') and user_id <> (select auth.uid()));
create policy "update others" on public.staff for update to authenticated using (public.has_global_perm('staff.manage') and user_id <> (select auth.uid())) with check (public.has_global_perm('staff.manage') and user_id <> (select auth.uid()));
create policy "remove others" on public.staff for delete to authenticated using (public.has_global_perm('staff.manage') and user_id <> (select auth.uid()));
create policy "staff read" on public.roles for select to authenticated using (public.has_perm('orders.view'));
create policy "staff read" on public.permissions for select to authenticated using (public.has_perm('orders.view'));
create policy "staff read" on public.role_permissions for select to authenticated using (public.has_perm('orders.view'));
grant select on public.audit_log to authenticated;
create policy "owner read" on public.audit_log for select to authenticated using (public.has_global_perm('staff.manage'));
-- payment_events and rate_limits have no policies: server key only.

-- ---------- Function access ----------
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
grant execute on function public.has_perm(text, uuid), public.has_global_perm(text), public.effective_price(public.products), public.service_state(uuid, text), public.storefront(text) to anon, authenticated;
grant execute on function public.my_staff_profile(), public.next_statuses(public.orders), public.order_json(public.orders), public.my_orders(),
  public.admin_orders(text, text, uuid, int, int), public.admin_order(uuid), public.sales_report(date, date, uuid, boolean), public.dashboard_stats(uuid, boolean),
  public.staff_set_status(uuid, text, text), public.staff_set_payment(uuid, text), public.staff_assign_driver(uuid, uuid) to authenticated;
-- quote_cart, place_order, start_payment, apply_payment_event, track_order, notifications and rate limits: server key only.
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

-- ---------- Product image storage ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-media', 'product-media', true, 5242880, array['image/jpeg','image/png','image/webp','image/avif'])
on conflict (id) do nothing;
create policy "menu staff upload" on storage.objects for insert to authenticated with check (bucket_id = 'product-media' and public.has_global_perm('menu.manage'));
create policy "menu staff update" on storage.objects for update to authenticated using (bucket_id = 'product-media' and public.has_global_perm('menu.manage'));
create policy "menu staff delete" on storage.objects for delete to authenticated using (bucket_id = 'product-media' and public.has_global_perm('menu.manage'));
create policy "menu staff list" on storage.objects for select to authenticated using (bucket_id = 'product-media' and public.has_global_perm('menu.manage'));

-- ---------- Roles (structure, not sample data) ----------
insert into public.permissions (key, description) values
 ('orders.view','See orders'), ('orders.manage','Accept orders, update status, assign delivery, add notes'), ('payments.manage','Mark cash and EFT as paid, record refunds'),
 ('availability.manage','Mark products sold out'), ('menu.manage','Edit products, categories and extras'), ('promotions.manage','Manage promotions'),
 ('delivery.manage','Manage zones, hours and delivery people'), ('reports.view','See sales and reports'), ('settings.manage','Edit locations, payment options and site content'), ('staff.manage','Add staff and change roles');
insert into public.roles (key, name, description) values
 ('owner','Owner','Everything, including staff'), ('manager','Manager','Everything except staff and site settings'), ('front','Front of house','Orders, payments and sold-out items'), ('kitchen','Kitchen','Orders and sold-out items');
insert into public.role_permissions select 'owner', key from public.permissions;
insert into public.role_permissions select 'manager', key from public.permissions where key not in ('staff.manage','settings.manage');
insert into public.role_permissions values ('front','orders.view'),('front','orders.manage'),('front','payments.manage'),('front','availability.manage'),('kitchen','orders.view'),('kitchen','orders.manage'),('kitchen','availability.manage');
