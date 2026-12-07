-- Table for Bulk Serial Entry ("Nhập serial hàng loạt") in Warehouse Inbound/Outbound module
create table if not exists public.bulk_serial_entries (
    id uuid primary key default gen_random_uuid(),
    entry_time timestamptz not null default now(),
    product_id text not null check (btrim(product_id) <> ''),
    item_code text,
    product_name text not null check (btrim(product_name) <> ''),
    serial_code text not null check (btrim(serial_code) <> ''),
    quantity integer not null default 1 check (quantity = 1),
    unit_price numeric(15, 2) not null default 0 check (unit_price >= 0),
    district text not null check (btrim(district) <> ''),
    item_status text not null check (btrim(item_status) <> ''),
    created_by text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists idx_bulk_serial_entries_entry_time
    on public.bulk_serial_entries (entry_time desc);

create index if not exists idx_bulk_serial_entries_serial_code
    on public.bulk_serial_entries (serial_code);

create index if not exists idx_bulk_serial_entries_district
    on public.bulk_serial_entries (district);

create index if not exists idx_bulk_serial_entries_item_status
    on public.bulk_serial_entries (item_status);

-- Keep direct client access locked down; server API handles auth & writes via service_role.
alter table public.bulk_serial_entries enable row level security;

revoke all on table public.bulk_serial_entries from anon, authenticated;
grant all on table public.bulk_serial_entries to service_role;
