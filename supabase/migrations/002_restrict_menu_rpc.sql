-- Keep the privileged implementation outside the Data API schemas.
create schema if not exists menu_private;
revoke all on schema menu_private from public, anon;
grant usage on schema menu_private to authenticated;

alter function public.is_menu_admin() security invoker;
revoke execute on function public.is_menu_admin() from public, anon;

alter function public.save_menu_catalog(jsonb, integer) set schema menu_private;
revoke execute on function menu_private.save_menu_catalog(jsonb, integer) from public, anon;
grant execute on function menu_private.save_menu_catalog(jsonb, integer) to authenticated;

create function public.save_menu_catalog(new_document jsonb, expected_version integer)
returns jsonb language sql security invoker set search_path = '' as $$
  select menu_private.save_menu_catalog(new_document, expected_version);
$$;
revoke execute on function public.save_menu_catalog(jsonb, integer) from public, anon;
grant execute on function public.save_menu_catalog(jsonb, integer) to authenticated;
