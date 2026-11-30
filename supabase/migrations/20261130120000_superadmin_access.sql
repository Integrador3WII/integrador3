begin;

alter table public.profiles
  add column is_superadmin boolean not null default false,
  add constraint profiles_superadmin_requires_active_admin
    check (not is_superadmin or (role = 'admin' and is_active));

create or replace function private.protect_profile_security_fields()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
begin
  -- Database maintenance and the trusted user management function operate server-side.
  if actor is null then return new; end if;

  if new.is_superadmin is distinct from old.is_superadmin
    or (old.is_superadmin and new.id is distinct from old.id) then
    raise exception 'Solo se puede asignar superadministración desde la base de datos' using errcode = '42501';
  end if;
  if old.is_superadmin and old.id <> actor then
    raise exception 'La cuenta de superadministración está protegida' using errcode = '42501';
  end if;

  if not (select private.is_admin()) then
    if new.role is distinct from old.role or new.is_active is distinct from old.is_active then
      raise exception 'No puedes cambiar tu rol ni tu estado de activación' using errcode = '42501';
    end if;
  elsif ((old.role = 'admin' and old.id <> actor) or (old.role <> 'admin' and new.role = 'admin'))
    and not exists (select 1 from public.profiles where id = actor and is_superadmin) then
    raise exception 'Se requiere superadministración para gestionar otras cuentas administradoras' using errcode = '42501';
  end if;

  return new;
end;
$$;

notify pgrst, 'reload schema';
commit;
