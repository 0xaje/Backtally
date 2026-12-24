-- Lets the app's own server ask "who does this sign-in belong to?" before it deletes an account.
-- The database checks the token, so the caller cannot name somebody else.
create function public.my_id() returns text
language sql stable security invoker set search_path = ''
as $$ select (select auth.uid())::text $$;

revoke all on function public.my_id() from public, anon;
grant execute on function public.my_id() to authenticated;
