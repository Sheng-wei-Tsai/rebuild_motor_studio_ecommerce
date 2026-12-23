begin;
alter table public.material_parts enable row level security;
alter table public.material_fitments enable row level security;
alter table public.material_movements enable row level security;

revoke all privileges on table public.material_parts, public.material_fitments, public.material_movements
  from public, anon, authenticated;
grant all privileges on table public.material_parts, public.material_fitments, public.material_movements
  to service_role;
commit;
