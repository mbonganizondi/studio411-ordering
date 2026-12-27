-- Studio411 ordering platform: tables, constraints, indexes.
-- All money is stored as integer cents (ZAR).

create extension if not exists pgcrypto with schema extensions;

-- ---------- Locations ----------
create table public.locations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  address text,
  suburb text,
  postal_code text,
  phone text,
  whatsapp text,
  email text,
  is_active boolean not null default false,  -- can customers order from here?
  delivery_enabled boolean not null default false,
  collection_enabled boolean not null default true,
  delivery_paused_reason text,
  is_sample boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Internal mailbox for new-order alerts, kept apart so it is never publicly readable.
create table public.location_alerts (
  location_id uuid primary key references public.locations on delete cascade,
  order_email text
);

create table public.operating_hours (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations on delete cascade,
  service text not null check (service in ('delivery','collection')),
  weekday int not null check (weekday between 0 and 6),  -- 0 = Sunday
  opens time not null,
  closes time not null,
  check (closes > opens),
  unique (location_id, service, weekday)
);

create table public.location_closures (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations on delete cascade,
  closed_on date not null,
  reason text,
  unique (location_id, closed_on)
);

-- ---------- Menu ----------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  description text,
  is_active boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories on delete restrict,
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null check (length(name) between 1 and 120),
  description text,
  price_cents int not null check (price_cents >= 0),
  special_price_cents int check (special_price_cents >= 0),
  special_starts_at timestamptz,
  special_ends_at timestamptz,
  ingredients text,
  allergens text[] not null default '{}',
  dietary text[] not null default '{}',
  portion_size text,
  prep_minutes int check (prep_minutes >= 0),
  is_active boolean not null default true,
  is_featured boolean not null default false,
  is_popular boolean not null default false,
  is_sample boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (special_price_cents is null or special_price_cents < price_cents)
);
create index on public.products (category_id, sort);

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products on delete cascade,
  url text not null,
  alt text,
  is_placeholder boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.product_images (product_id, sort);

-- Reusable customisation groups ("Add protein", "Milk", "Size")
create table public.option_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  min_select int not null default 0 check (min_select >= 0),
  max_select int not null default 1 check (max_select >= 1),
  is_sample boolean not null default false,
  sort int not null default 0,
  check (max_select >= min_select)
);
create table public.options (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.option_groups on delete cascade,
  name text not null,
  price_cents int not null default 0 check (price_cents >= 0),
  is_available boolean not null default true,
  sort int not null default 0
);
create index on public.options (group_id, sort);
create table public.product_option_groups (
  product_id uuid not null references public.products on delete cascade,
  group_id uuid not null references public.option_groups on delete cascade,
  sort int not null default 0,
  primary key (product_id, group_id)
);
create index on public.product_option_groups (group_id);

-- A product is sold at a location only if it has a row here.
create table public.product_locations (
  product_id uuid not null references public.products on delete cascade,
  location_id uuid not null references public.locations on delete cascade,
  is_available boolean not null default true,
  is_sold_out boolean not null default false,
  primary key (product_id, location_id)
);
create index on public.product_locations (location_id);

-- ---------- People ----------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text,
  phone text,
  email text,
  marketing_opt_in boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  label text not null default 'Home',
  street text not null,
  suburb text not null,
  postal_code text not null check (postal_code ~ '^[0-9]{4}$'),
  instructions text,
  created_at timestamptz not null default now()
);
create index on public.customer_addresses (user_id);

create table public.favourites (
  user_id uuid not null references auth.users on delete cascade,
  product_id uuid not null references public.products on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);
create index on public.favourites (product_id);

create table public.roles (
  key text primary key,
  name text not null,
  description text
);
create table public.permissions (
  key text primary key,
  description text not null
);
create table public.role_permissions (
  role_key text not null references public.roles on delete cascade,
  permission_key text not null references public.permissions on delete cascade,
  primary key (role_key, permission_key)
);
create table public.staff (
  user_id uuid primary key references auth.users on delete cascade,
  role_key text not null references public.roles,
  location_id uuid references public.locations on delete restrict,  -- null = every location
  display_name text not null,
  email text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.drivers (
  id uuid primary key default gen_random_uuid(),
  location_id uuid references public.locations on delete cascade,
  name text not null,
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- Delivery ----------
create table public.delivery_zones (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations on delete cascade,
  name text not null,
  suburbs text[] not null default '{}',
  fee_cents int not null check (fee_cents >= 0),
  min_order_cents int not null default 0 check (min_order_cents >= 0),
  free_over_cents int check (free_over_cents > 0),
  eta_min int not null default 30 check (eta_min > 0),
  eta_max int not null default 60,
  is_active boolean not null default true,
  is_sample boolean not null default false,
  sort int not null default 0,
  check (eta_max >= eta_min)
);
create index on public.delivery_zones (location_id, sort);

-- ---------- Promotions ----------
create table public.promotions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text unique check (code = upper(code) and code ~ '^[A-Z0-9_-]{3,24}$'), -- null = applied automatically
  kind text not null check (kind in ('percent','fixed','free_delivery')),
  value int not null default 0 check (value >= 0),  -- percent (1-100) or cents
  max_discount_cents int check (max_discount_cents > 0),
  min_spend_cents int not null default 0 check (min_spend_cents >= 0),
  starts_at timestamptz,
  ends_at timestamptz,
  max_redemptions int check (max_redemptions > 0),
  max_per_customer int check (max_per_customer > 0),
  location_id uuid references public.locations on delete cascade,
  is_active boolean not null default true,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  check (kind <> 'percent' or value between 1 and 100),
  check (kind <> 'fixed' or value > 0),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);

-- ---------- Orders ----------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  access_token uuid not null default gen_random_uuid(),
  idempotency_key uuid not null unique,
  location_id uuid not null references public.locations on delete restrict,
  user_id uuid references auth.users on delete set null,
  status text not null default 'received' check (status in
    ('received','payment_confirmed','accepted','preparing','ready','out_for_delivery','delivered','cancelled')),
  payment_method text not null check (payment_method in ('online','cash_on_collection','manual_eft')),
  payment_status text not null default 'pending' check (payment_status in ('pending','paid','failed','refund_due','refunded')),
  fulfilment text not null check (fulfilment in ('delivery','collection')),
  customer_name text not null,
  customer_phone text not null,
  customer_email text not null,
  street text, suburb text, postal_code text, delivery_instructions text,
  zone_id uuid references public.delivery_zones on delete set null,
  zone_name text,
  eta_min int, eta_max int,
  subtotal_cents int not null check (subtotal_cents >= 0),
  discount_cents int not null default 0 check (discount_cents >= 0),
  delivery_fee_cents int not null default 0 check (delivery_fee_cents >= 0),
  total_cents int not null check (total_cents >= 0),
  promo_code text,
  is_test boolean not null default false,   -- paid through the test gateway
  driver_id uuid references public.drivers on delete set null,
  cancel_reason text,
  placed_at timestamptz not null default now(),
  paid_at timestamptz,
  accepted_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  check (total_cents = subtotal_cents - discount_cents + delivery_fee_cents),
  check (fulfilment = 'collection' or (street is not null and suburb is not null and postal_code is not null))
);
create index on public.orders (location_id, status, placed_at desc);
create index on public.orders (user_id, placed_at desc);
create index on public.orders (paid_at) where payment_status = 'paid';
create index on public.orders (lower(customer_email));

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders on delete cascade,
  product_id uuid references public.products on delete set null,
  product_name text not null,
  category_name text,
  quantity int not null check (quantity between 1 and 50),
  unit_price_cents int not null check (unit_price_cents >= 0),  -- base price, extras excluded
  extras_cents int not null default 0 check (extras_cents >= 0),
  line_total_cents int not null,
  note text,
  sort int not null default 0,
  check (line_total_cents = quantity * (unit_price_cents + extras_cents))
);
create index on public.order_items (order_id);
create index on public.order_items (product_id);

create table public.order_item_options (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references public.order_items on delete cascade,
  option_id uuid references public.options on delete set null,
  group_name text not null,
  option_name text not null,
  price_cents int not null default 0
);
create index on public.order_item_options (order_item_id);

-- Every status, payment and assignment change. Append only.
create table public.order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders on delete cascade,
  kind text not null,
  from_status text,
  to_status text,
  detail text,
  actor_id uuid,
  actor_name text not null default 'System',
  created_at timestamptz not null default now()
);
create index on public.order_events (order_id, id);

create table public.order_notes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders on delete cascade,
  author_id uuid not null default auth.uid(),
  author_name text not null default 'Staff',
  body text not null check (length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index on public.order_notes (order_id);

create table public.promotion_redemptions (
  id uuid primary key default gen_random_uuid(),
  promotion_id uuid not null references public.promotions on delete cascade,
  order_id uuid not null unique references public.orders on delete cascade,
  customer_email text not null,
  discount_cents int not null,
  created_at timestamptz not null default now()
);
create index on public.promotion_redemptions (promotion_id, customer_email);

-- ---------- Payments ----------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders on delete cascade,
  provider text not null,
  mode text not null check (mode in ('test','live')),
  amount_cents int not null check (amount_cents > 0),
  status text not null default 'pending' check (status in ('pending','succeeded','failed','cancelled')),
  provider_reference text,
  failure_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.payments (order_id, created_at desc);
create index on public.payments (provider, provider_reference);

-- One row per gateway message. The unique key makes replays harmless.
create table public.payment_events (
  id bigint generated always as identity primary key,
  provider text not null,
  event_id text not null,
  payment_id uuid references public.payments on delete cascade,
  outcome text not null,
  result text not null,
  payload jsonb,
  created_at timestamptz not null default now(),
  unique (provider, event_id)
);

-- ---------- Notifications (outbox) ----------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders on delete cascade,
  channel text not null default 'email' check (channel in ('email','whatsapp','sms')),
  audience text not null check (audience in ('customer','studio')),
  template text not null,
  recipient text not null,
  status text not null default 'queued' check (status in ('queued','sending','sent','failed')),
  attempts int not null default 0,
  last_error text,
  next_attempt_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  unique (order_id, channel, audience, template)
);
create index on public.notifications (next_attempt_at) where status in ('queued','sending');

-- ---------- Site content, settings, audit ----------
create table public.settings (
  key text primary key,
  value jsonb not null,
  is_public boolean not null default false,
  updated_at timestamptz not null default now()
);
create table public.banners (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text,
  link_url text check (link_url is null or link_url ~ '^(/|https://)'),
  link_label text,
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default true,
  is_sample boolean not null default false,
  sort int not null default 0
);
create table public.testimonials (
  id uuid primary key default gen_random_uuid(),
  author text not null,
  quote text not null,
  source text,
  is_active boolean not null default true,
  sort int not null default 0
);
create table public.audit_log (
  id bigint generated always as identity primary key,
  table_name text not null,
  record_id text,
  action text not null,
  actor_id uuid,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
create index on public.audit_log (created_at desc);

create table public.rate_limits (
  bucket text primary key,
  hits int not null,
  resets_at timestamptz not null
);
