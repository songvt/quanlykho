-- Allow server API fallback via SUPABASE_ANON_KEY when SUPABASE_SERVICE_ROLE_KEY is not set on Vercel
grant select, insert, update, delete on table public.bulk_serial_entries to anon, authenticated, service_role;

drop policy if exists "Allow API access to bulk_serial_entries" on public.bulk_serial_entries;
create policy "Allow API access to bulk_serial_entries"
on public.bulk_serial_entries
for all
to anon, authenticated
using (true)
with check (true);
