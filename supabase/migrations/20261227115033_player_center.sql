-- Supabase Postgres. The only REST surface is shanhe(jsonb).
-- All credentials and objects below are private. No service key ships with the game.
create extension if not exists pgcrypto with schema extensions;
create schema shanhe_private;
revoke all on schema shanhe_private from public, anon, authenticated;
create table shanhe_private.owner (
  singleton boolean primary key default true check (singleton),
  verifier bytea not null check (octet_length(verifier)=32)
);
create table shanhe_private.players (
  id uuid primary key default gen_random_uuid(),
  name text unique not null check (name collate "C" ~ '^[a-z0-9_㐀-䶿一-鿿-]{2,24}$'),
  nickname text not null check (length(nickname) between 1 and 16),
  avatar text not null default '' check (octet_length(avatar)<=96000),
  verifier text not null,
  enabled boolean not null default true,
  initial boolean not null default false,
  created_at timestamptz not null default now()
);
create table shanhe_private.progress (
  player uuid primary key references shanhe_private.players(id) on delete cascade,
  revision bigint not null default 0,
  saves text not null default '' check (octet_length(saves)<=4000000),
  saved_at timestamptz
);
create table shanhe_private.sessions (
  digest bytea primary key,
  player uuid not null references shanhe_private.players(id) on delete cascade,
  expires timestamptz not null default now() + interval '24 hours'
);
create index on shanhe_private.sessions(player);
create index on shanhe_private.sessions(expires);
create table shanhe_private.limits (
  bucket bytea primary key,
  until_at timestamptz not null,
  hits int not null
);
create index on shanhe_private.limits(until_at);
alter table shanhe_private.owner enable row level security;
alter table shanhe_private.players enable row level security;
alter table shanhe_private.progress enable row level security;
alter table shanhe_private.sessions enable row level security;
alter table shanhe_private.limits enable row level security;
revoke all on all tables in schema shanhe_private from public, anon, authenticated;

-- Counters commit even on invalid credentials. Never store raw IPs or attempted names.
create function shanhe_private.allowed(k text, n int, span interval)
returns boolean language sql volatile set search_path='' as $$
  insert into shanhe_private.limits as l values(extensions.digest(k,'sha256'),now()+span,1)
  on conflict (bucket) do update set
    hits=case when l.until_at<=now() then 1 else l.hits+1 end,
    until_at=case when l.until_at<=now() then now()+span else l.until_at end
  returning hits<=n;
$$;

-- One narrow entry point for username/password clients without an email address.
-- Owner operations require a separate high-entropy credential, never a player name.
create function shanhe_private.dispatch(input jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  act text := input->>'action';
  op text := input->>'operation';
  login text := coalesce(input->>'name','');
  pw text := coalesce(input->>'password','');
  nick text := btrim(coalesce(input->>'nickname',''));
  photo text := coalesce(input->>'avatar','');
  headers jsonb := nullif(current_setting('request.headers',true),'')::jsonb;
  ip text := left(coalesce(headers->>'cf-connecting-ip',split_part(headers->>'x-forwarded-for',',',1),'local'),80);
  digest_key bytea := extensions.digest(input->>'token','sha256');
  bearer text;
  p shanhe_private.players%rowtype;
  s shanhe_private.progress%rowtype;
  invalid constant jsonb := '{"error":"invalid"}';
  limited constant jsonb := '{"error":"limited"}';
  ok constant jsonb := '{"ok":true}';
begin
  if act is null or (act <> 'sync' and octet_length(input::text)>110000) then return invalid; end if;
  if act='admin' then
    if not exists (select from shanhe_private.owner where verifier=extensions.digest(input->>'admin','sha256'))
    then return invalid; end if;
    if op='list' then
      return jsonb_build_object('accounts',coalesce((
        select jsonb_agg(jsonb_build_object('id',id,'name',name,'enabled',enabled,'initial',initial) order by created_at)
        from shanhe_private.players
      ),'[]'::jsonb));
    end if;
    if op is distinct from 'add' then
      select * into p from shanhe_private.players where name=login and id::text=input->>'id' for update;
      if not found then return '{"error":"changed"}'; end if;
      if op='delete' and login<>'主公' then
        delete from shanhe_private.players where id=p.id;
      elsif op in ('enable','disable') then
        update shanhe_private.players set enabled=(op='enable') where id=p.id;
      elsif op='reset' and length(pw)>=10 and octet_length(pw)<=72 then
        update shanhe_private.players set initial=false,
          verifier=extensions.crypt(pw,extensions.gen_salt('bf',11)) where id=p.id;
      else return invalid;
      end if;
      delete from shanhe_private.sessions where player=p.id;
      return ok;
    end if;
  end if;
  if act in ('register','login','admin') then
    if login collate "C" !~ '^[a-z0-9_㐀-䶿一-鿿-]{2,24}$' or length(pw)<10
       or octet_length(pw)>72 or btrim(pw)='' then return invalid; end if;
    if act<>'admin' then
      if not shanhe_private.allowed('access:'||ip,60,'5 minutes') then return limited; end if;
      if act='register' then
        if login='主公' then return '{"error":"taken"}'; end if;
        if not shanhe_private.allowed('signup:'||ip,8,'1 hour') then return limited; end if;
      elsif not shanhe_private.allowed('login:'||login,15,'5 minutes') then return limited;
      end if;
    end if;
    delete from shanhe_private.limits where until_at<=now();
    delete from shanhe_private.sessions where expires<=now();
    if act='login' then
      select * into p from shanhe_private.players where name=login and enabled for update;
      if not found or p.verifier<>extensions.crypt(pw,p.verifier) then return invalid; end if;
      delete from shanhe_private.limits where bucket=extensions.digest('login:'||login,'sha256');
    else
      insert into shanhe_private.players(name,nickname,verifier,initial)
        values(login,login,extensions.crypt(pw,extensions.gen_salt('bf',11)),login='主公')
        on conflict(name) do nothing returning * into p;
      if not found then return '{"error":"taken"}'; end if;
      insert into shanhe_private.progress(player) values(p.id);
      if act='admin' then return jsonb_build_object('id',p.id); end if;
    end if;
    bearer:=encode(extensions.gen_random_bytes(32),'hex');
    insert into shanhe_private.sessions(digest,player) values(extensions.digest(bearer,'sha256'),p.id);
    select * into s from shanhe_private.progress where player=p.id;
  else
    -- Serialize session checks with disabling, password changes and save commits.
    select u.* into p from shanhe_private.players u join shanhe_private.sessions t on t.player=u.id
      where t.digest=digest_key and t.expires>now() and u.enabled for update of u;
    if not found or not exists (select from shanhe_private.sessions where digest=digest_key and player=p.id)
      then return '{"error":"expired"}'; end if;
    case act
      when 'logout' then
        delete from shanhe_private.sessions where digest=digest_key;
        return ok;
      when 'password' then
        if not shanhe_private.allowed('password:'||p.id,8,'5 minutes') then return limited; end if;
        if length(pw)<10 or btrim(pw)='' or octet_length(pw)>72 then return '{"error":"password"}'; end if;
        if coalesce(octet_length(input->>'current'),0) not between 10 and 72 or
            extensions.crypt(input->>'current',p.verifier) is distinct from p.verifier then return invalid; end if;
        if pw=input->>'current' then return '{"error":"same"}'; end if;
        update shanhe_private.players set verifier=extensions.crypt(pw,extensions.gen_salt('bf',11)),initial=false where id=p.id;
        delete from shanhe_private.sessions where player=p.id and digest<>digest_key;
        return ok;
      when 'profile' then
        if length(nick) not between 1 and 16 or nick ~ '[[:cntrl:]]' or nick ~ U&'[\200B-\200F\2028-\202E\2066-\2069]' then return '{"error":"nickname"}'; end if;
        if octet_length(photo)>96000 or (photo<>'' and photo !~ '^data:image/jpeg;base64,/9j/[A-Za-z0-9+/]+=*$')
          then return '{"error":"avatar"}'; end if;
        update shanhe_private.players set nickname=nick,avatar=photo where id=p.id returning * into p;
      when 'sync' then
        if octet_length(input->>'saves')>4000000 or (input->>'saves') is null or
          (input->>'saves') !~ '^[A-Za-z0-9+/]*={0,2}$' then return '{"error":"size"}'; end if;
        update shanhe_private.progress set revision=revision+1,saves=input->>'saves',saved_at=now()
          where player=p.id and revision::text=input->>'revision' returning * into s;
        if not found then return '{"error":"conflict"}'; end if;
        return jsonb_build_object('revision',s.revision);
      when 'pull' then
        select * into s from shanhe_private.progress where player=p.id;
        return jsonb_build_object('revision',s.revision,'saves',s.saves);
      else return invalid;
    end case;
  end if;
  return jsonb_strip_nulls(jsonb_build_object(
    'player',jsonb_build_object('id',p.id,'name',p.name,'nickname',p.nickname,'avatar',p.avatar),
    'token',bearer,'revision',s.revision,'saves',s.saves));
end;
$$;
revoke all on all functions in schema shanhe_private from public, anon, authenticated;
grant usage on schema shanhe_private to anon;
grant execute on function shanhe_private.dispatch(jsonb) to anon;
create function public.shanhe(input jsonb) returns jsonb
language sql volatile security invoker set search_path='' as $$
  select shanhe_private.dispatch(input);
$$;
revoke all on function public.shanhe(jsonb) from public, authenticated;
grant execute on function public.shanhe(jsonb) to anon;
