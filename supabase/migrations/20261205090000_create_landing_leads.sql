-- Isolated lead capture storage for the PANDU TKA marketing landing page.
-- This migration intentionally does not alter existing PANDU TKA operational tables
-- or the existing panduin-api Edge Function.

create table if not exists public.landing_leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  school_name text not null,
  npsn varchar(8),
  education_level text,
  contact_name text not null,
  contact_role text,
  whatsapp text not null,
  interest_package text,
  region text,
  notes text,
  source text not null default 'website',
  utm_source text,
  utm_medium text,
  utm_campaign text,
  landing_path text,
  consent_at timestamptz,
  sheet_sync_status text not null default 'pending'
    check (sheet_sync_status in ('pending', 'synced', 'failed', 'not_configured')),
  sheet_synced_at timestamptz,
  sheet_sync_error text,
  constraint landing_leads_npsn_format
    check (npsn is null or npsn ~ '^[0-9]{8}$')
);

create index if not exists landing_leads_created_at_idx
  on public.landing_leads (created_at desc);

create index if not exists landing_leads_sheet_sync_idx
  on public.landing_leads (sheet_sync_status, created_at)
  where sheet_sync_status in ('pending', 'failed');

alter table public.landing_leads enable row level security;

revoke all on table public.landing_leads from public;
revoke all on table public.landing_leads from anon;
revoke all on table public.landing_leads from authenticated;
grant all on table public.landing_leads to service_role;
