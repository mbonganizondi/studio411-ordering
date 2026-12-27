-- Business rules live here so every client gets the same prices, checks and audit trail.
-- "security definer" functions run with elevated rights; each one either checks the caller's
-- permission itself or is executable by the server key only (see grants in 0003).

-- ---------- Helpers ----------
create function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger t_touch before update on public.locations for each row execute function public.touch_updated_at();
create trigger t_touch before update on public.categories for each row execute function public.touch_updated_at();
create trigger t_touch before update on public.products for each row execute function public.touch_updated_at();
create trigger t_touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger t_touch before update on public.orders for each row execute function public.touch_updated_at();
create trigger t_touch before update on public.payments for each row execute function public.touch_updated_at();
create trigger t_touch before update on public.settings for each row execute function public.touch_updated_at();

create function public.has_perm(p_perm text, p_location uuid default null) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.staff s
    join public.role_permissions rp on rp.role_key = s.role_key
    where s.user_id = auth.uid() and s.is_active and rp.permission_key = p_perm
      and (s.location_id is null or p_location is null or s.location_id = p_location))
$$;

-- For things shared by all locations (products, staff, settings): single-location staff do not qualify.
create function public.has_global_perm(p_perm text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.staff s
    join public.role_permissions rp on rp.role_key = s.role_key
    where s.user_id = auth.uid() and s.is_active and s.location_id is null and rp.permission_key = p_perm)
$$;

create function public.my_staff_profile() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('user_id', s.user_id, 'name', s.display_name, 'role', s.role_key, 'role_name', r.name,
    'location_id', s.location_id,
    'permissions', (select coalesce(jsonb_agg(rp.permission_key), '[]') from public.role_permissions rp where rp.role_key = s.role_key))
  from public.staff s join public.roles r on r.key = s.role_key
  where s.user_id = auth.uid() and s.is_active
$$;

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, phone, email)
  values (new.id, left(new.raw_user_meta_data->>'full_name', 120), left(new.raw_user_meta_data->>'phone', 20), new.email)
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create function public.write_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare o jsonb; n jsonb;
begin
  if tg_op <> 'INSERT' then o := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then n := to_jsonb(new); end if;
  if o is not distinct from n then return null; end if;
  insert into public.audit_log (table_name, record_id, action, actor_id, before, after)
  values (tg_table_name, coalesce(n->>'id', o->>'id', n->>'key', o->>'key', n->>'user_id', o->>'user_id', n->>'product_id', o->>'product_id'),
          tg_op, auth.uid(), o, n);
  return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['locations','location_alerts','operating_hours','location_closures','categories','products','option_groups','options',
    'product_locations','delivery_zones','promotions','staff','drivers','settings','banners','testimonials'] loop
    execute format('create trigger t_audit after insert or update or delete on public.%I for each row execute function public.write_audit()', t);
  end loop;
end $$;

create function public.hit_rate_limit(p_bucket text, p_max int, p_window_seconds int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare h int;
begin
  insert into public.rate_limits as r (bucket, hits, resets_at) values (p_bucket, 1, now() + make_interval(secs => p_window_seconds))
  on conflict (bucket) do update set
    hits = case when r.resets_at < now() then 1 else r.hits + 1 end,
    resets_at = case when r.resets_at < now() then excluded.resets_at else r.resets_at end
  returning hits into h;
  return h <= p_max;
end $$;

create function public.effective_price(p public.products) returns int language sql stable set search_path = '' as $$
  select case when p.special_price_cents is not null
      and (p.special_starts_at is null or p.special_starts_at <= now())
      and (p.special_ends_at is null or p.special_ends_at > now())
    then p.special_price_cents else p.price_cents end
$$;

-- ---------- Opening hours (Johannesburg time) ----------
create function public.service_state(p_location uuid, p_service text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  l public.locations; h public.operating_hours; t timestamp := now() at time zone 'Africa/Johannesburg';
  d date; i int; nxt timestamp; en boolean;
begin
  select * into l from public.locations where id = p_location;
  if l.id is null or not l.is_active then return jsonb_build_object('enabled', false, 'open', false, 'reason', 'This location is not taking online orders.'); end if;
  en := case p_service when 'delivery' then l.delivery_enabled else l.collection_enabled end;
  if not en then
    return jsonb_build_object('enabled', false, 'open', false, 'reason',
      case p_service when 'delivery' then coalesce(nullif(l.delivery_paused_reason,''), 'Delivery is not available right now.') else 'Collection is not available right now.' end);
  end if;
  for i in 0..13 loop
    d := t::date + i;
    continue when exists (select 1 from public.location_closures c where c.location_id = p_location and c.closed_on = d);
    select * into h from public.operating_hours where location_id = p_location and service = p_service and weekday = extract(dow from d);
    continue when h.id is null;
    if i = 0 and t::time >= h.opens and t::time < h.closes then
      return jsonb_build_object('enabled', true, 'open', true, 'closes', to_char(h.closes, 'HH24:MI'));
    end if;
    if i > 0 or t::time < h.opens then nxt := d + h.opens; exit; end if;
  end loop;
  return jsonb_build_object('enabled', true, 'open', false, 'next_open', to_char(nxt, 'YYYY-MM-DD"T"HH24:MI'),
    'reason', case when nxt is null then 'Ordering is closed.' when nxt::date = t::date then 'Opens today at ' || to_char(nxt, 'HH24:MI')
      when nxt::date = t::date + 1 then 'Opens tomorrow at ' || to_char(nxt, 'HH24:MI') else 'Opens ' || trim(to_char(nxt, 'Day')) || ' at ' || to_char(nxt, 'HH24:MI') end);
end $$;

-- ---------- Public catalogue (runs as the visitor, so RLS applies) ----------
create function public.storefront(p_location text default null) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare loc public.locations;
begin
  select * into loc from public.locations l where l.is_active and (p_location is null or l.slug = p_location) order by l.sort limit 1;
  if loc.id is null then select * into loc from public.locations l where l.is_active order by l.sort limit 1; end if;
  return jsonb_build_object(
    'location', case when loc.id is null then null else to_jsonb(loc) || jsonb_build_object(
      'delivery', public.service_state(loc.id, 'delivery'), 'collection', public.service_state(loc.id, 'collection'),
      'hours', (select coalesce(jsonb_agg(jsonb_build_object('service', service, 'weekday', weekday, 'opens', to_char(opens,'HH24:MI'), 'closes', to_char(closes,'HH24:MI')) order by service, weekday), '[]') from public.operating_hours where location_id = loc.id)) end,
    'locations', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'slug', slug, 'name', name, 'address', address, 'suburb', suburb) order by sort), '[]') from public.locations where is_active),
    'zones', (select coalesce(jsonb_agg(to_jsonb(z) order by z.sort, z.name), '[]') from public.delivery_zones z where z.location_id = loc.id and z.is_active),
    'categories', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'slug', c.slug, 'name', c.name, 'description', c.description) order by c.sort), '[]') from public.categories c where c.is_active),
    'products', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'slug', p.slug, 'name', p.name, 'description', p.description, 'category_id', p.category_id,
        'price_cents', p.price_cents, 'effective_cents', public.effective_price(p), 'special_ends_at', p.special_ends_at,
        'ingredients', p.ingredients, 'allergens', p.allergens, 'dietary', p.dietary, 'portion_size', p.portion_size,
        'prep_minutes', p.prep_minutes, 'is_featured', p.is_featured, 'is_popular', p.is_popular, 'is_sample', p.is_sample,
        'sold_out', pl.is_sold_out,
        'images', (select coalesce(jsonb_agg(jsonb_build_object('url', i.url, 'alt', i.alt, 'is_placeholder', i.is_placeholder) order by i.sort), '[]') from public.product_images i where i.product_id = p.id),
        'groups', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'min', g.min_select, 'max', g.max_select,
            'options', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'price_cents', o.price_cents, 'available', o.is_available) order by o.sort), '[]') from public.options o where o.group_id = g.id)) order by pg.sort), '[]')
          from public.product_option_groups pg join public.option_groups g on g.id = pg.group_id where pg.product_id = p.id)
      ) order by c.sort, p.sort, p.name), '[]')
      from public.products p join public.categories c on c.id = p.category_id and c.is_active
      join public.product_locations pl on pl.product_id = p.id and pl.location_id = loc.id and pl.is_available
      where p.is_active),
    'settings', (select coalesce(jsonb_object_agg(key, value), '{}') from public.settings where is_public),
    'banners', (select coalesce(jsonb_agg(to_jsonb(b) order by b.sort), '[]') from public.banners b where b.is_active and (b.starts_at is null or b.starts_at <= now()) and (b.ends_at is null or b.ends_at > now())),
    'testimonials', (select coalesce(jsonb_agg(to_jsonb(t) order by t.sort), '[]') from public.testimonials t where t.is_active));
end $$;

-- ---------- Pricing: the only place totals are calculated ----------
create function public.quote_cart(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  loc public.locations; svc jsonb; z public.delivery_zones; pr public.promotions; best public.promotions;
  item jsonb; prod public.products; pl public.product_locations; cat public.categories; g record; oid text; opt record;
  idx int := 0; qty int; base int; extras int; opts jsonb; ids text[]; n int; matched int;
  lines jsonb := '[]'; errs jsonb := '[]'; subtotal int := 0; fee int := 0; full_fee int := 0; disc int := 0; d int; best_d int := -1;
  ful text := p->>'fulfilment'; sub text := nullif(trim(p->>'suburb'), ''); v_code text := upper(nullif(trim(p->>'promo_code'), ''));
  mail text := lower(nullif(trim(p->>'email'), '')); promo jsonb; promo_err text; used int;
begin
  if ful is null or ful not in ('delivery','collection') then raise exception 'invalid fulfilment' using errcode = '22023'; end if;
  if jsonb_typeof(p->'items') is distinct from 'array' or jsonb_array_length(p->'items') > 60 then raise exception 'invalid items' using errcode = '22023'; end if;
  select * into loc from public.locations where id = (p->>'location_id')::uuid;
  if loc.id is null then raise exception 'unknown location' using errcode = '22023'; end if;

  svc := public.service_state(loc.id, ful);
  if not (svc->>'open')::boolean then
    errs := errs || jsonb_build_object('code', case when (svc->>'enabled')::boolean then 'closed' else 'service_disabled' end, 'message', svc->>'reason');
  end if;
  if jsonb_array_length(p->'items') = 0 then errs := errs || jsonb_build_object('code', 'empty', 'message', 'Your cart is empty.'); end if;

  for item in select * from jsonb_array_elements(p->'items') loop
    prod := null; pl := null; cat := null; opts := '[]'; extras := 0; matched := 0;
    qty := (item->>'quantity')::int;
    if qty is null or qty < 1 or qty > 50 then raise exception 'invalid quantity' using errcode = '22023'; end if;
    select * into prod from public.products where id = (item->>'product_id')::uuid;
    select * into pl from public.product_locations where product_id = prod.id and location_id = loc.id;
    select * into cat from public.categories where id = prod.category_id;
    if prod.id is null or not prod.is_active or not coalesce(cat.is_active, false) or not coalesce(pl.is_available, false) or pl.is_sold_out then
      errs := errs || jsonb_build_object('code', 'unavailable', 'index', idx, 'message', coalesce(prod.name, 'An item') || case when coalesce(pl.is_sold_out,false) then ' is sold out.' else ' is no longer available.' end);
    end if;
    select coalesce(array_agg(distinct x), '{}') into ids from jsonb_array_elements_text(coalesce(item->'option_ids', '[]')) x;
    if prod.id is not null then
      for g in select og.* from public.product_option_groups pog join public.option_groups og on og.id = pog.group_id where pog.product_id = prod.id order by pog.sort loop
        n := 0;
        for opt in select o.* from public.options o where o.group_id = g.id and o.id::text = any(ids) order by o.sort loop
          n := n + 1; matched := matched + 1; extras := extras + opt.price_cents;
          opts := opts || jsonb_build_object('option_id', opt.id, 'group', g.name, 'name', opt.name, 'price_cents', opt.price_cents);
          if not opt.is_available then errs := errs || jsonb_build_object('code', 'option_unavailable', 'index', idx, 'message', opt.name || ' is not available for ' || prod.name || '.'); end if;
        end loop;
        if n < g.min_select then errs := errs || jsonb_build_object('code', 'option_required', 'index', idx, 'message', 'Choose ' || g.name || ' for ' || prod.name || '.'); end if;
        if n > g.max_select then errs := errs || jsonb_build_object('code', 'option_limit', 'index', idx, 'message', 'Too many choices in ' || g.name || ' for ' || prod.name || '.'); end if;
      end loop;
    end if;
    if matched <> cardinality(ids) then errs := errs || jsonb_build_object('code', 'option_unavailable', 'index', idx, 'message', 'An extra on ' || coalesce(prod.name,'an item') || ' has changed. Please edit it.'); end if;
    base := coalesce(public.effective_price(prod), 0);
    lines := lines || jsonb_build_object('product_id', prod.id, 'name', coalesce(prod.name, 'Unavailable item'), 'category', cat.name, 'quantity', qty, 'unit_price_cents', base,
      'extras_cents', extras, 'line_total_cents', qty * (base + extras), 'options', opts, 'note', left(nullif(trim(item->>'note'), ''), 200));
    subtotal := subtotal + qty * (base + extras);
    idx := idx + 1;
  end loop;

  if ful = 'delivery' then
    if sub is null then errs := errs || jsonb_build_object('code', 'suburb_required', 'message', 'Choose your suburb to see the delivery fee.');
    else
      select * into z from public.delivery_zones dz where dz.location_id = loc.id and dz.is_active
        and exists (select 1 from unnest(dz.suburbs) s where lower(trim(s)) = lower(sub)) order by dz.sort, dz.fee_cents limit 1;
      if z.id is null then errs := errs || jsonb_build_object('code', 'outside_area', 'message', 'We don''t deliver to ' || left(sub, 60) || ' yet. You can still choose collection.');
      else
        full_fee := z.fee_cents;
        fee := case when z.free_over_cents is not null and subtotal >= z.free_over_cents then 0 else z.fee_cents end;
        if subtotal < z.min_order_cents then
          errs := errs || jsonb_build_object('code', 'below_minimum', 'message', 'The minimum order for ' || z.name || ' is R' || to_char(z.min_order_cents/100.0, 'FM999990.00') || '. Add R' || to_char((z.min_order_cents - subtotal)/100.0, 'FM999990.00') || ' more.');
        end if;
      end if;
    end if;
  end if;

  -- A typed code wins; otherwise the best automatic promotion applies.
  for pr in select * from public.promotions q where q.is_active and (case when v_code is null then q.code is null else q.code = v_code end) loop
    used := 0; promo_err := null;
    if pr.starts_at > now() then promo_err := 'This code is not active yet.';
    elsif pr.ends_at <= now() then promo_err := 'This code has expired.';
    elsif pr.location_id is not null and pr.location_id <> loc.id then promo_err := 'This code is for another location.';
    elsif subtotal < pr.min_spend_cents then promo_err := 'Spend R' || to_char(pr.min_spend_cents/100.0, 'FM999990.00') || ' or more to use this code.';
    elsif pr.kind = 'free_delivery' and ful <> 'delivery' then promo_err := 'This code is for delivery orders.';
    end if;
    if promo_err is null and pr.max_redemptions is not null then
      select count(*) into used from public.promotion_redemptions r join public.orders o on o.id = r.order_id where r.promotion_id = pr.id and o.status <> 'cancelled';
      if used >= pr.max_redemptions then promo_err := 'This code has been fully used.'; end if;
    end if;
    if promo_err is null and pr.max_per_customer is not null and mail is not null then
      select count(*) into used from public.promotion_redemptions r join public.orders o on o.id = r.order_id where r.promotion_id = pr.id and r.customer_email = mail and o.status <> 'cancelled';
      if used >= pr.max_per_customer then promo_err := 'You have already used this code.'; end if;
    end if;
    if promo_err is null then
      d := case pr.kind when 'percent' then round(subtotal * pr.value / 100.0)::int when 'fixed' then least(pr.value, subtotal) else fee end;
      if pr.max_discount_cents is not null then d := least(d, pr.max_discount_cents); end if;
      if d > best_d then best := pr; best_d := d; end if;
    end if;
  end loop;
  if best.id is not null and (best_d > 0 or v_code is not null) then
    disc := greatest(best_d, 0);
    promo := jsonb_build_object('id', best.id, 'name', best.name, 'code', best.code, 'kind', best.kind, 'discount_cents', disc);
    promo_err := null;
  elsif v_code is not null then
    promo_err := coalesce(promo_err, 'We don''t recognise that code.');
    errs := errs || jsonb_build_object('code', 'promo', 'message', promo_err);
  end if;

  return jsonb_build_object('ok', jsonb_array_length(errs) = 0, 'errors', errs, 'lines', lines, 'subtotal_cents', subtotal,
    'discount_cents', disc, 'delivery_fee_cents', fee, 'standard_fee_cents', full_fee, 'total_cents', subtotal - disc + fee,
    'promo', promo, 'service', svc,
    'zone', case when z.id is null then null else jsonb_build_object('id', z.id, 'name', z.name, 'eta_min', z.eta_min, 'eta_max', z.eta_max, 'free_over_cents', z.free_over_cents, 'min_order_cents', z.min_order_cents) end,
    'prep_minutes', (select max(q.prep_minutes) from public.products q where q.id::text in (select x->>'product_id' from jsonb_array_elements(p->'items') x)));
end $$;

-- ---------- Notifications ----------
create function public.queue_notification(p_order uuid, p_template text) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders; studio text;
begin
  select * into o from public.orders where id = p_order;
  if p_template = 'studio_new_order' then
    select coalesce(nullif(trim(a.order_email), ''), nullif(trim(l.email), '')) into studio from public.locations l left join public.location_alerts a on a.location_id = l.id where l.id = o.location_id;
    if studio is null then return; end if;
    insert into public.notifications (order_id, audience, template, recipient) values (o.id, 'studio', p_template, studio) on conflict do nothing;
  else
    insert into public.notifications (order_id, audience, template, recipient) values (o.id, 'customer', p_template, o.customer_email) on conflict do nothing;
  end if;
end $$;

create function public.claim_notifications(p_limit int default 20, p_order uuid default null) returns setof public.notifications
language sql security definer set search_path = '' as $$
  update public.notifications n set status = 'sending', attempts = n.attempts + 1, next_attempt_at = now() + interval '5 minutes'
  where n.id in (select id from public.notifications where status in ('queued','sending') and next_attempt_at <= now()
                 and attempts < 6 and (p_order is null or order_id = p_order) order by created_at limit p_limit for update skip locked)
  returning n.*
$$;
create function public.finish_notification(p_id uuid, p_ok boolean, p_error text default null) returns void
language sql security definer set search_path = '' as $$
  update public.notifications set
    status = case when p_ok then 'sent' when attempts >= 6 then 'failed' else 'queued' end,
    sent_at = case when p_ok then now() end, last_error = left(p_error, 500),
    next_attempt_at = now() + make_interval(mins => (power(2, attempts))::int)
  where id = p_id
$$;

-- ---------- Placing an order ----------
create function public.place_order(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare q jsonb; o public.orders; line jsonb; item_id uuid; ref text; alphabet text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; i int; idx int := 0; meth text := p->>'payment_method'; methods jsonb; v_key uuid := (p->>'idempotency_key')::uuid;
begin
  if v_key is null then raise exception 'missing idempotency key' using errcode = '22023'; end if;
  -- Serialise retries of the same checkout, then return the original order if it exists.
  perform pg_advisory_xact_lock(hashtextextended(v_key::text, 0));
  select * into o from public.orders where idempotency_key = v_key;
  if o.id is not null then
    return jsonb_build_object('ok', true, 'duplicate', true, 'order_id', o.id, 'reference', o.reference, 'token', o.access_token, 'total_cents', o.total_cents, 'payment_method', o.payment_method);
  end if;
  -- Hold the promotion row so its limits cannot be overspent by simultaneous orders.
  perform 1 from public.promotions where is_active and code is not distinct from upper(nullif(trim(p->>'promo_code'), '')) and (max_redemptions is not null or max_per_customer is not null) for update;

  q := public.quote_cart(p);
  select value into methods from public.settings where key = 'payment_methods';
  if meth = 'cash_on_collection' and p->>'fulfilment' <> 'collection' then q := jsonb_set(q, '{ok}', 'false') || jsonb_build_object('errors', (q->'errors') || jsonb_build_object('code','payment','message','Cash is only available for collection.')); end if;
  if not coalesce((methods->>meth)::boolean, false) then q := jsonb_set(q, '{ok}', 'false') || jsonb_build_object('errors', (q->'errors') || jsonb_build_object('code','payment','message','That payment method is not available.')); end if;
  if (q->>'ok')::boolean and p ? 'expected_total_cents' and (p->>'expected_total_cents')::int <> (q->>'total_cents')::int then
    q := jsonb_set(q, '{ok}', 'false') || jsonb_build_object('errors', jsonb_build_array(jsonb_build_object('code','price_changed','message','Prices have changed since you opened checkout. Please check the new total.')));
  end if;
  if not (q->>'ok')::boolean then return jsonb_build_object('ok', false, 'quote', q); end if;

  loop
    ref := 'S411-';
    for i in 1..6 loop ref := ref || substr(alphabet, 1 + (get_byte(extensions.gen_random_bytes(1), 0) % length(alphabet)), 1); end loop;
    exit when not exists (select 1 from public.orders where reference = ref);
  end loop;

  insert into public.orders (reference, idempotency_key, location_id, user_id, payment_method, fulfilment, customer_name, customer_phone, customer_email,
    street, suburb, postal_code, delivery_instructions, zone_id, zone_name, eta_min, eta_max, subtotal_cents, discount_cents, delivery_fee_cents, total_cents, promo_code)
  values (ref, v_key, (p->>'location_id')::uuid, (p->>'user_id')::uuid, meth, p->>'fulfilment', trim(p->>'name'), trim(p->>'phone'), lower(trim(p->>'email')),
    case when p->>'fulfilment' = 'delivery' then p->>'street' end, case when p->>'fulfilment' = 'delivery' then p->>'suburb' end, case when p->>'fulfilment' = 'delivery' then p->>'postal_code' end, nullif(trim(p->>'instructions'), ''),
    (q#>>'{zone,id}')::uuid, q#>>'{zone,name}', coalesce((q#>>'{zone,eta_min}')::int, (q->>'prep_minutes')::int), coalesce((q#>>'{zone,eta_max}')::int, (q->>'prep_minutes')::int),
    (q->>'subtotal_cents')::int, (q->>'discount_cents')::int, (q->>'delivery_fee_cents')::int, (q->>'total_cents')::int, q#>>'{promo,code}')
  returning * into o;

  for line in select * from jsonb_array_elements(q->'lines') loop
    insert into public.order_items (order_id, product_id, product_name, category_name, quantity, unit_price_cents, extras_cents, line_total_cents, note, sort)
    values (o.id, (line->>'product_id')::uuid, line->>'name', line->>'category', (line->>'quantity')::int, (line->>'unit_price_cents')::int, (line->>'extras_cents')::int, (line->>'line_total_cents')::int, line->>'note', idx)
    returning id into item_id;
    insert into public.order_item_options (order_item_id, option_id, group_name, option_name, price_cents)
      select item_id, (x->>'option_id')::uuid, x->>'group', x->>'name', (x->>'price_cents')::int from jsonb_array_elements(line->'options') x;
    idx := idx + 1;
  end loop;
  if q->'promo' <> 'null'::jsonb then
    insert into public.promotion_redemptions (promotion_id, order_id, customer_email, discount_cents) values ((q#>>'{promo,id}')::uuid, o.id, o.customer_email, o.discount_cents);
  end if;
  insert into public.order_events (order_id, kind, to_status, actor_name) values (o.id, 'status', 'received', 'Customer');
  perform public.queue_notification(o.id, 'order_received');
  -- A fully discounted order has nothing to pay.
  if o.total_cents = 0 then
    update public.orders set payment_status = 'paid', paid_at = now(), status = 'payment_confirmed' where id = o.id;
    insert into public.order_events (order_id, kind, from_status, to_status, detail) values (o.id, 'status', 'received', 'payment_confirmed', 'Nothing to pay');
    perform public.queue_notification(o.id, 'studio_new_order');
  elsif meth <> 'online' then perform public.queue_notification(o.id, 'studio_new_order');
  end if;
  return jsonb_build_object('ok', true, 'duplicate', false, 'order_id', o.id, 'reference', o.reference, 'token', o.access_token, 'total_cents', o.total_cents, 'payment_method', meth);
end $$;

-- ---------- Payments ----------
create function public.start_payment(p_order uuid, p_provider text, p_mode text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o public.orders; pay public.payments;
begin
  select * into o from public.orders where id = p_order for update;
  if o.id is null then raise exception 'order not found' using errcode = 'P0002'; end if;
  if o.payment_status not in ('pending','failed') or o.status <> 'received' or o.payment_method <> 'online' then
    return jsonb_build_object('ok', false, 'message', 'This order is not awaiting payment.');
  end if;
  insert into public.payments (order_id, provider, mode, amount_cents) values (o.id, p_provider, p_mode, o.total_cents) returning * into pay;
  update public.orders set is_test = (p_mode = 'test') where id = o.id;
  return jsonb_build_object('ok', true, 'payment_id', pay.id, 'amount_cents', pay.amount_cents);
end $$;

-- Applies one verified gateway message. Safe to call any number of times with the same message.
create function public.apply_payment_event(p_provider text, p_event_id text, p_payment uuid, p_outcome text, p_amount_cents int, p_reference text default null, p_payload jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare pay public.payments; o public.orders; res text;
begin
  if p_outcome not in ('succeeded','failed','cancelled') then raise exception 'invalid outcome' using errcode = '22023'; end if;
  select * into pay from public.payments where id = p_payment and provider = p_provider;
  if pay.id is null then return jsonb_build_object('result', 'unknown_payment'); end if;
  select * into o from public.orders where id = pay.order_id for update;   -- serialises every message for this order
  select * into pay from public.payments where id = p_payment for update;
  if exists (select 1 from public.payment_events where provider = p_provider and event_id = p_event_id) then
    return jsonb_build_object('result', 'duplicate', 'order_id', o.id);
  end if;

  if p_outcome = 'succeeded' and p_amount_cents is distinct from pay.amount_cents then
    res := 'amount_mismatch';
    insert into public.order_events (order_id, kind, detail) values (o.id, 'payment', format('Payment of R%s did not match the expected R%s. Check the gateway.', to_char(coalesce(p_amount_cents,0)/100.0,'FM999990.00'), to_char(pay.amount_cents/100.0,'FM999990.00')));
  elsif p_outcome = 'succeeded' then
    if pay.status = 'succeeded' then res := 'already_paid';
    else
      update public.payments set status = 'succeeded', provider_reference = coalesce(p_reference, provider_reference), failure_reason = null where id = pay.id;
      if o.status = 'cancelled' or o.payment_status in ('paid','refund_due','refunded') then
        res := 'refund_due';   -- money arrived for an order that is cancelled or already paid
        update public.orders set payment_status = case when o.status = 'cancelled' then 'refund_due' else payment_status end, paid_at = coalesce(paid_at, now()) where id = o.id;
        insert into public.order_events (order_id, kind, detail) values (o.id, 'payment', case when o.status = 'cancelled' then 'Payment arrived after the order was cancelled. Refund the customer.' else 'A second payment arrived for this order. Refund the duplicate.' end);
      else
        res := 'paid';
        update public.orders set payment_status = 'paid', paid_at = now(), status = 'payment_confirmed', is_test = (pay.mode = 'test') where id = o.id;
        insert into public.order_events (order_id, kind, from_status, to_status, detail) values (o.id, 'status', o.status, 'payment_confirmed', 'Confirmed by ' || p_provider);
        perform public.queue_notification(o.id, 'payment_confirmed');
        perform public.queue_notification(o.id, 'studio_new_order');
      end if;
    end if;
  else
    if pay.status <> 'pending' then res := 'ignored';   -- a late failure never overrides a success
    else
      res := p_outcome;
      update public.payments set status = p_outcome, failure_reason = left(p_payload->>'reason', 200) where id = pay.id;
      if o.payment_status = 'pending' then update public.orders set payment_status = 'failed' where id = o.id; end if;
      insert into public.order_events (order_id, kind, detail) values (o.id, 'payment', 'Payment ' || p_outcome || ' at ' || p_provider);
    end if;
  end if;
  insert into public.payment_events (provider, event_id, payment_id, outcome, result, payload) values (p_provider, p_event_id, pay.id, p_outcome, res, p_payload);
  return jsonb_build_object('result', res, 'order_id', o.id);
end $$;

create function public.set_payment_reference(p_payment uuid, p_reference text) returns void language sql security definer set search_path = '' as $$
  update public.payments set provider_reference = p_reference where id = p_payment
$$;

-- Unpaid online orders are cancelled after a while so they never clog the dashboard.
create function public.expire_unpaid_orders(p_minutes int default 60) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  with x as (update public.orders set status = 'cancelled', cancel_reason = 'Payment was not completed in time', completed_at = now()
    where status = 'received' and payment_method = 'online' and payment_status in ('pending','failed') and placed_at < now() - make_interval(mins => p_minutes) returning id),
  e as (insert into public.order_events (order_id, kind, from_status, to_status, detail) select id, 'status', 'received', 'cancelled', 'Payment was not completed in time' from x returning 1)
  select count(*) into n from e;
  delete from public.rate_limits where resets_at < now() - interval '1 day';
  return n;
end $$;

-- ---------- Staff order actions ----------
create function public.next_statuses(o public.orders) returns text[] language sql immutable set search_path = '' as $$
  select case
    when o.status = 'received' and o.payment_method = 'online' then array['cancelled']
    when o.status in ('received','payment_confirmed') then array['accepted','cancelled']
    when o.status = 'accepted' then array['preparing','cancelled']
    when o.status = 'preparing' then case when o.fulfilment = 'delivery' then array['out_for_delivery','cancelled'] else array['ready','cancelled'] end
    when o.status in ('ready','out_for_delivery') then array['delivered','cancelled']
    else '{}'::text[] end
$$;

create function public.staff_set_status(p_order uuid, p_status text, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o public.orders; who text; tpl text;
begin
  select * into o from public.orders where id = p_order for update;
  if o.id is null or not public.has_perm('orders.manage', o.location_id) then raise exception 'You do not have permission to change this order.' using errcode = '42501'; end if;
  if o.status = p_status then return jsonb_build_object('ok', true, 'unchanged', true); end if;
  if not (p_status = any(public.next_statuses(o))) then raise exception 'This order is now "%". Refresh to see its latest status.', replace(o.status, '_', ' ') using errcode = 'P0001'; end if;
  if p_status = 'cancelled' and nullif(trim(p_reason), '') is null then raise exception 'Give a reason for cancelling.' using errcode = 'P0001'; end if;
  select display_name into who from public.staff where user_id = auth.uid();
  update public.orders set status = p_status,
    accepted_at = case when p_status = 'accepted' then now() else accepted_at end,
    completed_at = case when p_status in ('delivered','cancelled') then now() else completed_at end,
    cancel_reason = case when p_status = 'cancelled' then left(trim(p_reason), 300) else cancel_reason end,
    -- Cash and EFT orders count as paid once handed over; paid orders that are cancelled need a refund.
    payment_status = case when p_status = 'delivered' and payment_status <> 'paid' then 'paid' when p_status = 'cancelled' and payment_status = 'paid' and total_cents > 0 then 'refund_due' else payment_status end,
    paid_at = case when p_status = 'delivered' and paid_at is null then now() else paid_at end
  where id = o.id;
  insert into public.order_events (order_id, kind, from_status, to_status, detail, actor_id, actor_name) values (o.id, 'status', o.status, p_status, nullif(trim(p_reason), ''), auth.uid(), coalesce(who, 'Staff'));
  tpl := case p_status when 'accepted' then 'order_accepted' when 'ready' then 'order_ready' when 'out_for_delivery' then 'out_for_delivery' when 'delivered' then 'order_completed' when 'cancelled' then 'order_cancelled' end;
  if tpl is not null then perform public.queue_notification(o.id, tpl); end if;
  return jsonb_build_object('ok', true);
end $$;

create function public.staff_set_payment(p_order uuid, p_status text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o public.orders; who text;
begin
  select * into o from public.orders where id = p_order for update;
  if o.id is null or not public.has_perm('payments.manage', o.location_id) then raise exception 'You do not have permission to change payments.' using errcode = '42501'; end if;
  if not ((p_status = 'paid' and o.payment_method <> 'online' and o.payment_status in ('pending','failed') and o.status <> 'cancelled') or (p_status = 'refunded' and o.payment_status = 'refund_due')) then
    raise exception 'That payment change is not allowed for this order.' using errcode = 'P0001'; end if;
  select display_name into who from public.staff where user_id = auth.uid();
  update public.orders set payment_status = p_status, paid_at = case when p_status = 'paid' then now() else paid_at end where id = o.id;
  insert into public.order_events (order_id, kind, detail, actor_id, actor_name) values (o.id, 'payment', case p_status when 'paid' then 'Marked as paid' else 'Marked as refunded' end, auth.uid(), coalesce(who, 'Staff'));
  return jsonb_build_object('ok', true);
end $$;

create function public.staff_assign_driver(p_order uuid, p_driver uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o public.orders; who text; dn text;
begin
  select * into o from public.orders where id = p_order for update;
  if o.id is null or not public.has_perm('orders.manage', o.location_id) then raise exception 'You do not have permission to change this order.' using errcode = '42501'; end if;
  if p_driver is not null then
    select name into dn from public.drivers where id = p_driver and is_active and (location_id is null or location_id = o.location_id);
    if dn is null then raise exception 'That delivery person is not available.' using errcode = 'P0001'; end if;
  end if;
  select display_name into who from public.staff where user_id = auth.uid();
  update public.orders set driver_id = p_driver where id = o.id;
  insert into public.order_events (order_id, kind, detail, actor_id, actor_name) values (o.id, 'driver', case when p_driver is null then 'Delivery person removed' else 'Assigned to ' || dn end, auth.uid(), coalesce(who, 'Staff'));
  return jsonb_build_object('ok', true);
end $$;

create function public.stamp_note() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.author_id := auth.uid();
  new.author_name := coalesce((select display_name from public.staff where user_id = auth.uid()), 'Staff');
  return new;
end $$;
create trigger t_stamp before insert on public.order_notes for each row execute function public.stamp_note();

-- ---------- Reading orders ----------
create function public.order_json(o public.orders) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select to_jsonb(o) - 'idempotency_key' - 'access_token' || jsonb_build_object(
    'next', to_jsonb(public.next_statuses(o)),
    'location', (select jsonb_build_object('name', l.name, 'address', l.address, 'suburb', l.suburb, 'phone', l.phone, 'whatsapp', l.whatsapp, 'email', l.email) from public.locations l where l.id = o.location_id),
    'items', (select coalesce(jsonb_agg(to_jsonb(i) || jsonb_build_object('options', (select coalesce(jsonb_agg(jsonb_build_object('option_id', x.option_id, 'group', x.group_name, 'name', x.option_name, 'price_cents', x.price_cents)), '[]') from public.order_item_options x where x.order_item_id = i.id)) order by i.sort), '[]') from public.order_items i where i.order_id = o.id))
$$;

-- Customer tracking. Needs the private link token, or the reference plus matching email/phone.
create function public.track_order(p_reference text, p_token uuid default null, p_contact text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare o public.orders; c text := lower(trim(coalesce(p_contact, ''))); digits text := regexp_replace(coalesce(p_contact, ''), '\D', '', 'g');
begin
  select * into o from public.orders where reference = upper(trim(p_reference));
  if o.id is null then return null; end if;
  if not (o.access_token is not distinct from p_token or (position('@' in c) > 0 and c = o.customer_email)
     or (position('@' in c) = 0 and length(digits) >= 9 and right(digits, 9) = right(regexp_replace(o.customer_phone, '\D', '', 'g'), 9))) then return null; end if;
  return public.order_json(o) - 'user_id' - 'driver_id' - 'zone_id' || jsonb_build_object('token', o.access_token,
    'driver', (select jsonb_build_object('name', split_part(d.name, ' ', 1)) from public.drivers d where d.id = o.driver_id and o.status = 'out_for_delivery'),
    'timeline', (select coalesce(jsonb_agg(jsonb_build_object('status', e.to_status, 'at', e.created_at) order by e.id), '[]') from public.order_events e where e.order_id = o.id and e.kind = 'status'));
end $$;

create function public.my_orders() returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(public.order_json(o) || jsonb_build_object('token', o.access_token) order by o.placed_at desc), '[]') from public.orders o where o.user_id = auth.uid()
$$;

create function public.admin_orders(p_view text default 'live', p_search text default null, p_location uuid default null, p_limit int default 100, p_offset int default 0) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(public.order_json(o) || jsonb_build_object('driver_name', (select name from public.drivers d where d.id = o.driver_id)) order by o.placed_at desc), '[]')
  from (select * from public.orders o where public.has_perm('orders.view', o.location_id)
    and (p_location is null or o.location_id = p_location)
    and case p_view
      when 'live' then o.status not in ('delivered','cancelled') and not (o.status = 'received' and o.payment_method = 'online')
      when 'unpaid' then o.status = 'received' and o.payment_method = 'online'
      when 'refunds' then o.payment_status = 'refund_due'
      else true end
    and (nullif(trim(p_search), '') is null or o.reference ilike '%'||trim(p_search)||'%' or o.customer_name ilike '%'||trim(p_search)||'%' or o.customer_email ilike '%'||trim(p_search)||'%' or o.customer_phone ilike '%'||trim(p_search)||'%')
    order by o.placed_at desc limit least(p_limit, 200) offset p_offset) o
$$;

create function public.admin_order(p_order uuid) returns jsonb language sql stable security invoker set search_path = '' as $$
  select public.order_json(o) || jsonb_build_object(
    'events', (select coalesce(jsonb_agg(to_jsonb(e) order by e.id), '[]') from public.order_events e where e.order_id = o.id),
    'notes', (select coalesce(jsonb_agg(to_jsonb(n) order by n.created_at), '[]') from public.order_notes n where n.order_id = o.id),
    'payments', (select coalesce(jsonb_agg(to_jsonb(y) order by y.created_at), '[]') from public.payments y where y.order_id = o.id),
    'notifications', (select coalesce(jsonb_agg(to_jsonb(m) order by m.created_at), '[]') from public.notifications m where m.order_id = o.id),
    'drivers', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name) order by d.name), '[]') from public.drivers d where d.is_active and (d.location_id is null or d.location_id = o.location_id)))
  from public.orders o where o.id = p_order and public.has_perm('orders.view', o.location_id)
$$;

-- ---------- Reporting (a sale = a paid order that was not cancelled, on the day it was paid) ----------
create function public.sales_report(p_from date, p_to date, p_location uuid default null, p_include_test boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  if not public.has_perm('reports.view', p_location) then raise exception 'You do not have permission to view reports.' using errcode = '42501'; end if;
  if p_to < p_from or p_to - p_from > 1100 then raise exception 'Choose a shorter date range.' using errcode = 'P0001'; end if;
  with s as (
    select o.*, (o.paid_at at time zone 'Africa/Johannesburg')::date as day from public.orders o
    where o.payment_status = 'paid' and o.status <> 'cancelled' and (p_include_test or not o.is_test)
      and public.has_perm('reports.view', o.location_id) and (p_location is null or o.location_id = p_location)
      and o.paid_at >= p_from::timestamp at time zone 'Africa/Johannesburg' and o.paid_at < (p_to + 1)::timestamp at time zone 'Africa/Johannesburg'),
  li as (select i.* from public.order_items i join s on s.id = i.order_id)
  select jsonb_build_object(
    'totals', (select jsonb_build_object('orders', count(*), 'sales_cents', coalesce(sum(total_cents),0), 'average_cents', coalesce(round(avg(total_cents)),0),
       'delivery_fees_cents', coalesce(sum(delivery_fee_cents),0), 'discounts_cents', coalesce(sum(discount_cents),0)) from s),
    'daily', (select coalesce(jsonb_agg(jsonb_build_object('day', g.d::date, 'orders', coalesce(x.n,0), 'sales_cents', coalesce(x.c,0)) order by g.d), '[]')
       from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') g(d) left join (select day, count(*) n, sum(total_cents) c from s group by day) x on x.day = g.d::date),
    'products', (select coalesce(jsonb_agg(y order by y.sales_cents desc), '[]') from (select product_name as name, sum(quantity)::int as quantity, sum(line_total_cents)::int as sales_cents from li group by product_name) y),
    'categories', (select coalesce(jsonb_agg(y order by y.sales_cents desc), '[]') from (select coalesce(category_name, 'Other') as name, sum(quantity)::int as quantity, sum(line_total_cents)::int as sales_cents from li group by 1) y),
    'fulfilment', (select coalesce(jsonb_agg(y order by y.name), '[]') from (select fulfilment as name, count(*)::int as orders, sum(total_cents)::int as sales_cents from s group by fulfilment) y),
    'cancelled', (select count(*) from public.orders o where o.status = 'cancelled' and (p_include_test or not o.is_test) and public.has_perm('reports.view', o.location_id) and (p_location is null or o.location_id = p_location)
       and (o.placed_at at time zone 'Africa/Johannesburg')::date between p_from and p_to))
  into r;
  return r;
end $$;

create function public.dashboard_stats(p_location uuid default null, p_include_test boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare today date := (now() at time zone 'Africa/Johannesburg')::date; r jsonb; money boolean := public.has_perm('reports.view', p_location);
begin
  if not public.has_perm('orders.view', p_location) then raise exception 'You do not have permission to view orders.' using errcode = '42501'; end if;
  select jsonb_build_object(
    'orders_today', count(*) filter (where day = today and not (status = 'received' and payment_method = 'online')),
    'pending', count(*) filter (where status = 'payment_confirmed' or (status = 'received' and payment_method <> 'online')),
    'preparing', count(*) filter (where status in ('accepted','preparing')),
    'on_the_way', count(*) filter (where status in ('ready','out_for_delivery')),
    'completed_today', count(*) filter (where status = 'delivered' and done = today),
    'cancelled_today', count(*) filter (where status = 'cancelled' and done = today),
    'refunds_due', count(*) filter (where payment_status = 'refund_due'))
  into r from (select o.*, (placed_at at time zone 'Africa/Johannesburg')::date as day, (completed_at at time zone 'Africa/Johannesburg')::date as done from public.orders o
    where public.has_perm('orders.view', o.location_id) and (p_location is null or o.location_id = p_location) and (p_include_test or not o.is_test)
      and (o.status not in ('delivered','cancelled') or o.completed_at > now() - interval '2 days' or o.payment_status = 'refund_due' or o.placed_at > now() - interval '2 days')) q;
  if money then r := r || jsonb_build_object('today', public.sales_report(today, today, p_location, p_include_test)->'totals', 'week', public.sales_report(today - 6, today, p_location, p_include_test)); end if;
  return r;
end $$;
