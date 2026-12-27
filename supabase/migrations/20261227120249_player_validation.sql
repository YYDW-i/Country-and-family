-- A login may be 24 characters long, a nickname at most 16. Keep the full
-- login for authentication and use only the first 16 characters for display.
create function shanhe_private.initial_name() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  new.nickname := left(new.name,16);
  return new;
end;
$$;
revoke all on function shanhe_private.initial_name() from public, anon, authenticated;
create trigger player_default_nickname before insert on shanhe_private.players
for each row execute function shanhe_private.initial_name();

-- Apply an overall transport limit before dispatch, including for clients
-- that add arbitrary fields to an otherwise valid sync request.
create or replace function public.shanhe(input jsonb) returns jsonb
language sql volatile security invoker set search_path='' as $$
  select case when jsonb_typeof(input)='object' and octet_length(input::text)<=4001000
    then shanhe_private.dispatch(input)
    else '{"error":"size"}'::jsonb end;
$$;
