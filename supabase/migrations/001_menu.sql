-- Shared public menu. All mutations go through an administrator-only, versioned RPC.
create table public.menu_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.menu_admins enable row level security;
revoke all on public.menu_admins from anon, authenticated;
grant select on public.menu_admins to authenticated;
create policy "Administrators can see their own membership" on public.menu_admins
  for select to authenticated using (user_id = (select auth.uid()));

create function public.is_menu_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.menu_admins where user_id = (select auth.uid()));
$$;
revoke all on function public.is_menu_admin() from public;
grant execute on function public.is_menu_admin() to authenticated;

create function public.validate_menu_document(doc jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare d jsonb; p jsonb; item jsonb; dish jsonb; ids text[] := '{}'; pids text[] := '{}'; refs text[]; total numeric; n numeric;
begin
  if doc is null or jsonb_typeof(doc) <> 'object' or not (doc ?& array['dishes','promotions'])
     or jsonb_typeof(doc->'dishes') <> 'array' or jsonb_typeof(doc->'promotions') <> 'array'
     or octet_length(doc::text) > 1000000 then raise exception 'INVALID_CATALOG'; end if;
  if jsonb_array_length(doc->'dishes') > 500 or jsonb_array_length(doc->'promotions') > 100 then raise exception 'CATALOG_TOO_LARGE'; end if;
  for d in select value from jsonb_array_elements(doc->'dishes') loop
    if jsonb_typeof(d) <> 'object' or not (d ?& array['id','name','description','category','image','price','available_on']) then raise exception 'INVALID_DISH'; end if;
    if jsonb_typeof(d->'id') <> 'string' or length(d->>'id') not between 1 and 80 or (d->>'id') = any(ids)
       or jsonb_typeof(d->'name') <> 'string' or length(btrim(d->>'name')) not between 1 and 100
       or jsonb_typeof(d->'category') <> 'string' or length(btrim(d->>'category')) not between 1 and 60
       or jsonb_typeof(d->'description') <> 'string' or length(d->>'description') > 1500
       or jsonb_typeof(d->'image') <> 'string' or length(d->>'image') > 2000 then raise exception 'INVALID_DISH_FIELDS'; end if;
    ids := array_append(ids,d->>'id');
    if d->>'image' <> '' and d->>'image' !~ '^https://[^[:space:]]+$' and d->>'image' !~ '^assets/dishes/plat-[0-9]+\.(webp|png|jpe?g)$' then raise exception 'INVALID_IMAGE_URL'; end if;
    if d->'price' <> 'null'::jsonb then
      if jsonb_typeof(d->'price') <> 'number' or d->>'price' !~ '^[0-9]+$' then raise exception 'INVALID_PRICE'; end if;
      n := (d->>'price')::numeric;
      if n < 1 or n > 999999999 then raise exception 'INVALID_PRICE'; end if;
    end if;
    if d->'available_on' <> 'null'::jsonb then
      if jsonb_typeof(d->'available_on') <> 'string' or d->>'available_on' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'INVALID_AVAILABILITY'; end if;
      perform (d->>'available_on')::date;
    end if;
  end loop;
  for p in select value from jsonb_array_elements(doc->'promotions') loop
    if jsonb_typeof(p) <> 'object' or not (p ?& array['id','name','type','price','active','items']) then raise exception 'INVALID_PROMOTION'; end if;
    if jsonb_typeof(p->'id') <> 'string' or length(p->>'id') not between 1 and 80 or p->>'id' = any(pids)
       or jsonb_typeof(p->'name') <> 'string' or length(btrim(p->>'name')) not between 1 and 100
       or p->>'type' not in ('duo','bundle') or jsonb_typeof(p->'active') <> 'boolean'
       or jsonb_typeof(p->'items') <> 'array' or jsonb_typeof(p->'price') <> 'number' or p->>'price' !~ '^[0-9]+$' then raise exception 'INVALID_PROMOTION_FIELDS'; end if;
    pids := array_append(pids,p->>'id'); refs := '{}'; total := 0;
    if jsonb_array_length(p->'items') not between 1 and 30 then raise exception 'INVALID_PACK_SIZE'; end if;
    for item in select value from jsonb_array_elements(p->'items') loop
      if jsonb_typeof(item) <> 'object' or not (item ?& array['dish_id','quantity']) or jsonb_typeof(item->'dish_id') <> 'string'
         or jsonb_typeof(item->'quantity') <> 'number' or item->>'quantity' !~ '^[0-9]+$' then raise exception 'INVALID_PACK_ITEM'; end if;
      if not (item->>'dish_id' = any(ids)) or item->>'dish_id' = any(refs) or (item->>'quantity')::numeric not between 1 and 20 then raise exception 'INVALID_PACK_REFERENCE'; end if;
      refs := array_append(refs,item->>'dish_id');
      select value into dish from jsonb_array_elements(doc->'dishes') where value->>'id' = item->>'dish_id';
      if dish->'price' = 'null'::jsonb then raise exception 'PACK_DISH_NEEDS_PRICE'; end if;
      total := total + (dish->>'price')::numeric * (item->>'quantity')::numeric;
    end loop;
    if p->>'type' = 'duo' and (jsonb_array_length(p->'items') <> 1 or (p->'items'->0->>'quantity')::numeric <> 2) then raise exception 'DUO_REQUIRES_TWO'; end if;
    if p->>'type' = 'bundle' and jsonb_array_length(p->'items') < 2 then raise exception 'PACK_REQUIRES_TWO_DISHES'; end if;
    if (p->>'price')::numeric <= 0 or (p->>'price')::numeric >= total then raise exception 'OFFER_MUST_SAVE_MONEY'; end if;
  end loop;
  return true;
end;
$$;

create table public.menu_catalog (
  id integer primary key default 1 check (id = 1),
  document jsonb not null default '{"dishes":[],"promotions":[]}'::jsonb check (public.validate_menu_document(document)),
  version integer not null default 0,
  updated_at timestamptz not null default now()
);
insert into public.menu_catalog(id) values (1);
alter table public.menu_catalog enable row level security;
revoke all on public.menu_catalog from anon, authenticated;
grant select on public.menu_catalog to anon, authenticated;
create policy "Menu is publicly readable" on public.menu_catalog for select to anon, authenticated using (true);

create function public.save_menu_catalog(new_document jsonb, expected_version integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  if not public.is_menu_admin() then raise exception 'NOT_ADMIN' using errcode = '42501'; end if;
  perform public.validate_menu_document(new_document);
  update public.menu_catalog set document = new_document, version = version + 1, updated_at = now()
    where id = 1 and version = expected_version
    returning jsonb_build_object('document',document,'version',version) into result;
  if result is null then raise exception 'CATALOG_CONFLICT' using errcode = '40001'; end if;
  return result;
end;
$$;
revoke all on function public.save_menu_catalog(jsonb,integer) from public;
grant execute on function public.save_menu_catalog(jsonb,integer) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('menu-photos','menu-photos',true,2097152,array['image/jpeg','image/png','image/webp']);
create policy "Menu admins upload photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'menu-photos' and (select public.is_menu_admin()));
create policy "Menu admins read photo metadata" on storage.objects for select to authenticated
  using (bucket_id = 'menu-photos' and (select public.is_menu_admin()));
create policy "Menu admins remove uploaded photos" on storage.objects for delete to authenticated
  using (bucket_id = 'menu-photos' and (select public.is_menu_admin()));
