-- Run in Supabase Dashboard > SQL Editor.
-- Safe to run for new projects or existing CYT Movement registration projects.
-- Existing application records and legacy fields are preserved.

create table if not exists public.membership_applications (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  status text not null default 'pending' check (
    status in ('pending', 'approved', 'rejected', 'suspended')
  ),
  full_name text not null check (char_length(btrim(full_name)) between 1 and 120),
  email text not null check (
    char_length(btrim(email)) between 3 and 254
    and btrim(email) ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$'
  ),
  phone text not null check (char_length(btrim(phone)) between 1 and 40),
  date_of_birth date,
  gender text,
  nationality text,
  whatsapp_number text,
  city text,
  city_community text,
  district text,
  county text,
  address text,
  education_level text,
  participation_areas text[] not null default '{}'::text[],
  emergency_contact_name text,
  emergency_contact_phone text,
  photo_path text,
  occupation text check (occupation is null or char_length(occupation) <= 120),
  school_institution text,
  membership_type text not null,
  application_type text not null default 'regular',
  official_position text,
  official_experience text,
  member_number integer,
  guardian_name text,
  guardian_phone text,
  motivation text check (motivation is null or char_length(motivation) <= 1000),
  privacy_consent boolean not null check (privacy_consent is true)
);

alter table public.membership_applications
  add column if not exists county text,
  add column if not exists address text,
  add column if not exists date_of_birth date,
  add column if not exists gender text,
  add column if not exists nationality text,
  add column if not exists whatsapp_number text,
  add column if not exists district text,
  add column if not exists city_community text,
  add column if not exists school_institution text,
  add column if not exists education_level text,
  add column if not exists participation_areas text[] not null default '{}'::text[],
  add column if not exists emergency_contact_name text,
  add column if not exists emergency_contact_phone text,
  add column if not exists photo_path text,
  add column if not exists approved_at timestamptz,
  add column if not exists application_type text not null default 'regular',
  add column if not exists official_position text,
  add column if not exists official_experience text,
  add column if not exists member_number integer;

create sequence if not exists public.regular_member_number_seq
  as integer start with 10000 minvalue 10000 maxvalue 99999 no cycle;
create sequence if not exists public.executive_member_number_seq
  as integer start with 1000000 minvalue 1000000 maxvalue 9999999 no cycle;

create unique index if not exists membership_applications_member_number_key
  on public.membership_applications (member_number)
  where member_number is not null;

-- Earlier versions stored city/community in a required legacy column.
-- New applications use the more precise address and county columns instead.
alter table public.membership_applications
  alter column city drop not null;

alter table public.membership_applications
  drop constraint if exists membership_applications_membership_type_check,
  drop constraint if exists membership_applications_status_check,
  drop constraint if exists membership_application_status_is_supported,
  drop constraint if exists membership_applications_youth_requires_guardian,
  drop constraint if exists youth_requires_guardian;

alter table public.membership_applications
  add constraint membership_application_status_is_supported check (
    status in ('pending', 'approved', 'rejected', 'suspended')
  ) not valid,
  add constraint membership_type_is_supported check (
    membership_type in (
      'Student member',
      'Volunteer member',
      'Working professional',
      'Supporter or partner',
      -- Retain the former membership options so existing applications remain editable.
      'General Member',
      'Student Member',
      'Volunteer',
      'Youth Member',
      'Executive Member',
      'Honorary Member'
    )
  ) not valid,
  add constraint county_is_liberian check (
    county is null or county in (
      'Bomi',
      'Bong',
      'Gbarpolu',
      'Grand Bassa',
      'Grand Cape Mount',
      'Grand Gedeh',
      'Grand Kru',
      'Lofa',
      'Margibi',
      'Maryland',
      'Montserrado',
      'Nimba',
      'River Cess',
      'River Gee',
      'Sinoe'
    )
  ) not valid,
  add constraint address_is_valid check (
    address is null or char_length(btrim(address)) between 1 and 200
  ) not valid,
  add constraint education_level_is_valid check (
    education_level is null or education_level in (
      'Primary',
      'Junior high school',
      'Senior high school',
      'Vocational or technical',
      'Associate degree',
      'Bachelor''s degree',
      'Master''s degree',
      'Doctorate',
      'Other',
      'Prefer not to say'
    )
  ) not valid,
  add constraint participation_areas_are_valid check (
    cardinality(participation_areas) = 0 or (
      cardinality(participation_areas) between 1 and 9
      and participation_areas <@ array[
      'Youth',
      'School and work',
      'Education and literacy',
      'Empowerment',
      'Mentorship',
      'Skills training',
      'Community outreach',
      'Events and fundraising',
      'Media and advocacy'
      ]::text[]
    )
  ) not valid,
  add constraint emergency_contact_is_valid check (
    (emergency_contact_name is null or char_length(emergency_contact_name) <= 120)
    and (emergency_contact_phone is null or char_length(emergency_contact_phone) <= 40)
  ) not valid,
  add constraint photo_path_is_valid check (
    photo_path is null
    or photo_path ~ '^membership-photos/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.]webp$'
  ) not valid,
  add constraint application_type_is_supported check (
    application_type in ('regular', 'executive')
  ) not valid,
  add constraint application_membership_type_matches check (
    (application_type = 'regular' and membership_type in (
      'Student member', 'Volunteer member', 'Working professional', 'Supporter or partner',
      'General Member', 'Student Member', 'Volunteer', 'Youth Member', 'Executive Member', 'Honorary Member'
    ))
    or (application_type = 'executive' and membership_type = 'Executive Member')
  ) not valid,
  add constraint official_application_fields_are_valid check (
    (application_type = 'regular' and official_position is null and official_experience is null)
    or (application_type = 'executive' and official_position in (
      'President', 'Vice President', 'Secretary', 'Treasurer', 'Board Member', 'Other'
    ))
  ) not valid,
  add constraint official_experience_is_valid check (
    official_experience is null or char_length(official_experience) <= 1000
  ) not valid,
  add constraint member_number_matches_application_type check (
    member_number is null
    or (application_type = 'regular' and membership_type <> 'Executive Member'
      and member_number between 10000 and 99999)
    or ((application_type = 'executive' or membership_type = 'Executive Member')
      and member_number between 1000000 and 9999999)
  ) not valid;

alter table public.membership_applications enable row level security;

create or replace function public.prevent_duplicate_active_application()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  perform pg_advisory_xact_lock(hashtext(lower(btrim(new.email))));

  if exists (
    select 1
    from public.membership_applications
    where lower(btrim(email)) = lower(btrim(new.email))
      and status <> 'rejected'
  ) then
    raise exception 'An active membership application already exists for this email address'
      using errcode = '23505';
  end if;

  return new;
end;
$$;

drop trigger if exists membership_application_duplicate_guard
  on public.membership_applications;
create trigger membership_application_duplicate_guard
  before insert on public.membership_applications
  for each row
  execute function public.prevent_duplicate_active_application();

revoke all on function public.prevent_duplicate_active_application() from public, anon, authenticated;

revoke all on table public.membership_applications from anon, authenticated;
grant insert (
  full_name,
  email,
  phone,
  date_of_birth,
  gender,
  nationality,
  whatsapp_number,
  district,
  city_community,
  county,
  address,
  education_level,
  occupation,
  school_institution,
  membership_type,
  application_type,
  official_position,
  official_experience,
  participation_areas,
  emergency_contact_name,
  emergency_contact_phone,
  photo_path,
  motivation,
  privacy_consent
) on public.membership_applications to anon;

drop policy if exists "Public can submit membership applications"
  on public.membership_applications;
create policy "Public can submit membership applications"
  on public.membership_applications
  for insert
  to anon
  with check (
    status = 'pending'
    and (
      (application_type = 'regular' and membership_type in (
        'Student member',
        'Volunteer member',
        'Working professional',
        'Supporter or partner'
      ) and official_position is null and official_experience is null
        and date_of_birth is null and gender is null and nationality is null
        and whatsapp_number is null and district is null and city_community is null
        and school_institution is null
        and emergency_contact_name is null and emergency_contact_phone is null)
      or (application_type = 'executive'
        and membership_type = 'Executive Member'
        and date_of_birth is not null
        and date_of_birth <= current_date
        and gender in ('Woman', 'Man', 'Non-binary', 'Other', 'Prefer not to say')
        and char_length(btrim(nationality)) between 1 and 80
        and (whatsapp_number is null or char_length(btrim(whatsapp_number)) between 1 and 40)
        and char_length(btrim(district)) between 1 and 120
        and char_length(btrim(city_community)) between 1 and 120
        and (school_institution is null or char_length(school_institution) <= 160)
        and official_position in (
          'President', 'Vice President', 'Secretary', 'Treasurer', 'Board Member', 'Other'
        )
        and (official_experience is null or char_length(official_experience) <= 1000))
    )
    and county in (
      'Bomi',
      'Bong',
      'Gbarpolu',
      'Grand Bassa',
      'Grand Cape Mount',
      'Grand Gedeh',
      'Grand Kru',
      'Lofa',
      'Margibi',
      'Maryland',
      'Montserrado',
      'Nimba',
      'River Cess',
      'River Gee',
      'Sinoe'
    )
    and address is not null
    and char_length(btrim(address)) between 1 and 200
    and education_level in (
      'Primary',
      'Junior high school',
      'Senior high school',
      'Vocational or technical',
      'Associate degree',
      'Bachelor''s degree',
      'Master''s degree',
      'Doctorate',
      'Other',
      'Prefer not to say'
    )
    and cardinality(participation_areas) between 1 and 9
    and participation_areas <@ array[
      'Youth',
      'School and work',
      'Education and literacy',
      'Empowerment',
      'Mentorship',
      'Skills training',
      'Community outreach',
      'Events and fundraising',
      'Media and advocacy'
    ]::text[]
    and photo_path ~ '^membership-photos/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.]webp$'
    and privacy_consent is true
  );

-- Applicants may upload a photo, but the bucket is private: anonymous users
-- cannot read, change, or delete uploaded photos. Restrict size and content.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'cyt-member-photos',
  'cyt-member-photos',
  false,
  5242880,
  array['image/webp']::text[]
)
on conflict (id) do update
set name = excluded.name,
    public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can upload CYT member photos" on storage.objects;
create policy "Public can upload CYT member photos"
  on storage.objects
  for insert
  to anon
  with check (
    bucket_id = 'cyt-member-photos'
    and name ~ '^membership-photos/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.]webp$'
    and metadata ->> 'mimetype' = 'image/webp'
  );

-- Only explicitly provisioned Supabase Auth users can view applications.
-- Add administrators from the Supabase SQL Editor; there is no public signup.
create table if not exists public.cyt_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.cyt_admins enable row level security;
revoke all on table public.cyt_admins from anon, authenticated;
grant select on table public.cyt_admins to authenticated;

drop policy if exists "CYT admins can verify their own access"
  on public.cyt_admins;
create policy "CYT admins can verify their own access"
  on public.cyt_admins
  for select
  to authenticated
  using (user_id = (select auth.uid()));

grant select (
  id,
  created_at,
  approved_at,
  status,
  full_name,
  email,
  phone,
  date_of_birth,
  gender,
  nationality,
  whatsapp_number,
  city,
  city_community,
  district,
  county,
  address,
  education_level,
  participation_areas,
  emergency_contact_name,
  emergency_contact_phone,
  photo_path,
  occupation,
  school_institution,
  membership_type,
  application_type,
  official_position,
  official_experience,
  member_number,
  guardian_name,
  guardian_phone,
  motivation,
  privacy_consent
) on public.membership_applications to authenticated;

drop policy if exists "CYT admins can review membership applications"
  on public.membership_applications;
create policy "CYT admins can review membership applications"
  on public.membership_applications
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.cyt_admins
      where cyt_admins.user_id = (select auth.uid())
    )
  );

drop policy if exists "CYT admins can view private member photos"
  on storage.objects;
create policy "CYT admins can view private member photos"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'cyt-member-photos'
    and exists (
      select 1
      from public.cyt_admins
      where cyt_admins.user_id = (select auth.uid())
    )
  );

drop policy if exists "Members can view their own private photo"
  on storage.objects;
create policy "Members can view their own private photo"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'cyt-member-photos'
    and exists (
      select 1
      from public.membership_applications
      join public.cyt_member_accounts
        on cyt_member_accounts.application_id = membership_applications.id
      where membership_applications.photo_path = storage.objects.name
        and membership_applications.status = 'approved'
        and cyt_member_accounts.user_id = (select auth.uid())
        and cyt_member_accounts.portal_role = case
          when membership_applications.application_type = 'executive' then 'official'
          else 'member'
        end
    )
  );

grant update (status) on public.membership_applications to authenticated;

drop policy if exists "CYT admins can decide membership applications"
  on public.membership_applications;
create policy "CYT admins can decide membership applications"
  on public.membership_applications
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.cyt_admins
      where cyt_admins.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.cyt_admins
      where cyt_admins.user_id = (select auth.uid())
    )
  );

create or replace function public.assign_member_number_on_approval()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if not exists (
    select 1 from public.cyt_admins where user_id = (select auth.uid())
  ) then
    raise exception 'Only an authorized administrator can decide applications';
  end if;

  if old.status = 'pending' and new.status = 'approved' then
    new.approved_at := coalesce(new.approved_at, now());
    if new.application_type = 'executive' or new.membership_type = 'Executive Member' then
      new.member_number := nextval('public.executive_member_number_seq');
    else
      new.member_number := nextval('public.regular_member_number_seq');
    end if;
  elsif old.status = 'pending' and new.status = 'rejected' then
    new.member_number := null;
    new.approved_at := null;
  elsif old.status = 'approved' and new.status = 'suspended' then
    if new.member_number is null then
      raise exception 'An approved member must have a member ID before suspension';
    end if;
  elsif old.status = 'suspended' and new.status = 'approved' then
    if new.member_number is null then
      raise exception 'A suspended member must have a member ID before reinstatement';
    end if;
  else
    raise exception 'Invalid membership status transition';
  end if;

  return new;
end;
$$;

drop trigger if exists membership_application_admin_decision
  on public.membership_applications;
create trigger membership_application_admin_decision
  before update of status on public.membership_applications
  for each row
  execute function public.assign_member_number_on_approval();

revoke all on function public.assign_member_number_on_approval() from public, anon, authenticated;

create table if not exists public.cyt_member_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  application_id uuid not null unique
    references public.membership_applications(id) on delete cascade,
  portal_role text not null check (portal_role in ('member', 'official')),
  created_at timestamptz not null default now()
);

alter table public.cyt_member_accounts enable row level security;
revoke all on table public.cyt_member_accounts from anon, authenticated;
grant select on table public.cyt_member_accounts to authenticated;
grant insert (user_id, application_id) on public.cyt_member_accounts to authenticated;
grant delete on public.cyt_member_accounts to authenticated;

drop policy if exists "Users can read their own CYT portal link"
  on public.cyt_member_accounts;
create policy "Users can read their own CYT portal link"
  on public.cyt_member_accounts
  for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "CYT admins can manage portal links"
  on public.cyt_member_accounts;
create policy "CYT admins can manage portal links"
  on public.cyt_member_accounts
  for all
  to authenticated
  using (
    exists (
      select 1 from public.cyt_admins
      where cyt_admins.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.cyt_admins
      where cyt_admins.user_id = (select auth.uid())
    )
  );

create or replace function public.validate_cyt_member_account_link()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  linked_application_type text;
  linked_application_status text;
  linked_application_email text;
  linked_user_email text;
begin
  select application_type, status, email
    into linked_application_type, linked_application_status, linked_application_email
    from public.membership_applications
    where id = new.application_id;

  select email
    into linked_user_email
    from auth.users
    where id = new.user_id;

  if linked_application_status is distinct from 'approved' then
    raise exception 'Only approved applications can access a member portal';
  end if;

  if lower(btrim(linked_application_email)) is distinct from lower(btrim(linked_user_email)) then
    raise exception 'The account email must match the approved membership email';
  end if;

  new.portal_role := case
    when linked_application_type = 'executive' then 'official'
    else 'member'
  end;
  return new;
end;
$$;

drop trigger if exists cyt_member_account_role_guard on public.cyt_member_accounts;
create trigger cyt_member_account_role_guard
  before insert or update of application_id on public.cyt_member_accounts
  for each row
  execute function public.validate_cyt_member_account_link();

revoke all on function public.validate_cyt_member_account_link() from public, anon, authenticated;

drop policy if exists "Members can read their own approved membership"
  on public.membership_applications;
create policy "Members can read their own approved membership"
  on public.membership_applications
  for select
  to authenticated
  using (
    status = 'approved'
    and exists (
      select 1
      from public.cyt_member_accounts
      where cyt_member_accounts.application_id = membership_applications.id
        and cyt_member_accounts.user_id = (select auth.uid())
        and cyt_member_accounts.portal_role = case
          when membership_applications.application_type = 'executive' then 'official'
          else 'member'
        end
    )
  );

create or replace function public.update_cyt_member_profile(
  p_phone text,
  p_whatsapp_number text,
  p_county text,
  p_district text,
  p_city_community text,
  p_address text,
  p_occupation text,
  p_school_institution text,
  p_emergency_contact_name text default null,
  p_emergency_contact_phone text default null
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  linked_application_id uuid;
  linked_role text;
begin
  select application_id, portal_role
    into linked_application_id, linked_role
    from public.cyt_member_accounts
    where user_id = (select auth.uid());

  if linked_application_id is null then
    raise exception 'No membership portal is linked to this account';
  end if;

  if p_phone is null or char_length(btrim(p_phone)) not between 1 and 40
    or (p_whatsapp_number is not null and char_length(btrim(p_whatsapp_number)) > 40)
    or p_county is null
    or p_district is null or char_length(btrim(p_district)) not between 1 and 120
    or p_city_community is null or char_length(btrim(p_city_community)) not between 1 and 120
    or p_address is null or char_length(btrim(p_address)) not between 1 and 200
    or (p_occupation is not null and char_length(p_occupation) > 120)
    or (p_school_institution is not null and char_length(p_school_institution) > 160)
    or (linked_role = 'official' and (
      (p_emergency_contact_name is not null and char_length(p_emergency_contact_name) > 120)
      or (p_emergency_contact_phone is not null and char_length(p_emergency_contact_phone) > 40)
    )) then
    raise exception 'One or more profile fields are invalid';
  end if;

  update public.membership_applications
    set phone = btrim(p_phone),
        whatsapp_number = nullif(btrim(p_whatsapp_number), ''),
        county = btrim(p_county),
        district = btrim(p_district),
        city_community = btrim(p_city_community),
        address = btrim(p_address),
        occupation = nullif(btrim(p_occupation), ''),
        school_institution = nullif(btrim(p_school_institution), ''),
        emergency_contact_name = case when linked_role = 'official'
          then nullif(btrim(p_emergency_contact_name), '') else null end,
        emergency_contact_phone = case when linked_role = 'official'
          then nullif(btrim(p_emergency_contact_phone), '') else null end
    where id = linked_application_id and status = 'approved';

  if not found then
    raise exception 'Only active approved members can update their profile';
  end if;
end;
$$;

revoke all on function public.update_cyt_member_profile(
  text, text, text, text, text, text, text, text, text, text
) from public, anon;
grant execute on function public.update_cyt_member_profile(
  text, text, text, text, text, text, text, text, text, text
) to authenticated;
