-- Real Estate Project Launcher Kit (MVP) - Initial Schema
-- Note on RLS: All reads and writes go through Next.js server routes/components
-- using the server-only SUPABASE_SERVICE_ROLE_KEY (never exposed to clients).
-- RLS is enabled on every exposed table with no permissive anon/authenticated policies.
-- TODO: Add tenant/user ownership columns and auth.uid() policies before multi-tenant production launch.

create extension if not exists pgcrypto;

-- 1. Projects
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  status text not null default 'intake' check (status in ('intake', 'review', 'ready')),
  name text not null,
  rera_number text,
  project_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_projects_status on public.projects (status);
create index if not exists idx_projects_updated_at on public.projects (updated_at desc);

-- 2. Unit Types (canonical PlanGeometry per BHK config)
create table if not exists public.unit_types (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  label text not null,
  bhk text not null,
  carpet_sqft numeric,
  builtup_sqft numeric,
  base_rate_sqft numeric,
  floor_rise_rate numeric not null default 25,
  parking_cost numeric not null default 300000,
  other_charges numeric not null default 150000,
  plan_geometry jsonb not null,
  source_plan_url text,
  created_at timestamptz not null default now()
);

create index if not exists idx_unit_types_project_id on public.unit_types (project_id);

-- 3. Assets (uploads, floor plans, videos, PDFs, ads, voiceovers)
create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  unit_type_id uuid references public.unit_types (id) on delete set null,
  category text not null check (
    category in (
      'raw_upload',
      'walkthrough_video',
      'brochure_pdf',
      'price_sheet_pdf',
      'ad_png',
      'reel_mp4',
      'voiceover_wav',
      'site_photo',
      'logo'
    )
  ),
  label text,
  storage_path text,
  public_url text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_assets_project_id on public.assets (project_id);
create index if not exists idx_assets_unit_type_id on public.assets (unit_type_id);
create index if not exists idx_assets_project_category on public.assets (project_id, category);

-- 4. Channel Partners (Brokers)
create table if not exists public.channel_partners (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  cp_code text not null,
  broker_name text not null,
  agency_name text not null,
  phone text not null,
  logo_url text,
  created_at timestamptz not null default now(),
  unique (project_id, cp_code)
);

create index if not exists idx_channel_partners_project_id on public.channel_partners (project_id);

-- 5. Leads
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  cp_code text,
  name text not null,
  phone text not null,
  email text,
  interested_unit text,
  estimated_budget_lakhs numeric,
  source text not null check (source in ('microsite_form', 'emi_pdf_gate', 'partner_link')),
  webhook_dispatched boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_leads_project_id on public.leads (project_id);
create index if not exists idx_leads_created_at on public.leads (created_at desc);

-- updated_at trigger (SECURITY INVOKER with pinned search_path)
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_projects_updated_at on public.projects;
create trigger trg_projects_updated_at
before update on public.projects
for each row
execute function public.set_updated_at();

-- Enable RLS on all exposed tables
alter table public.projects enable row level security;
alter table public.unit_types enable row level security;
alter table public.assets enable row level security;
alter table public.channel_partners enable row level security;
alter table public.leads enable row level security;

-- Lock down direct anon/authenticated access and explicitly grant service_role
-- (Required on Supabase projects created after May 2026 / post-Oct 2026 default privilege changes)
revoke all on table public.projects, public.unit_types, public.assets, public.channel_partners, public.leads
  from anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;

grant usage on schema public to service_role;
grant select, insert, update, delete on table
  public.projects,
  public.unit_types,
  public.assets,
  public.channel_partners,
  public.leads
to service_role;

-- Public storage bucket for MVP assets (floor plan previews, site photos, PDFs, reels)
insert into storage.buckets (id, name, public, file_size_limit)
values ('re-launch-assets', 're-launch-assets', true, 52428800)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit;
