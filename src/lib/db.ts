import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  AssetCategory,
  AssetRow,
  ChannelPartnerRow,
  LeadRow,
  ProjectData,
  ProjectDetailBundle,
  ProjectRow,
  ProjectStatus,
  UnitTypeRow,
} from "@/types/project";
import type { PlanGeometry } from "@/types/geometry";
import { stripEnvComment } from "@/lib/utils";

let cachedAdminClient: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient {
  if (cachedAdminClient) return cachedAdminClient;

  const url = stripEnvComment(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const serviceKey = stripEnvComment(process.env.SUPABASE_SERVICE_ROLE_KEY);

  if (!url || !serviceKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment."
    );
  }

  cachedAdminClient = createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return cachedAdminClient;
}

export async function listProjects(): Promise<
  Array<ProjectRow & { unit_count: number; lead_count: number }>
> {
  const sb = getSupabaseAdmin();
  const { data: projects, error } = await sb
    .from("projects")
    .select("*")
    .order("updated_at", { ascending: false });

  if (error) throw new Error(`Failed to list projects: ${error.message}`);
  const rows = (projects ?? []) as ProjectRow[];
  if (rows.length === 0) return [];

  const projectIds = rows.map((p) => p.id);
  const [unitsRes, leadsRes] = await Promise.all([
    sb.from("unit_types").select("project_id").in("project_id", projectIds),
    sb.from("leads").select("project_id").in("project_id", projectIds),
  ]);

  const unitCounts = new Map<string, number>();
  for (const row of unitsRes.data ?? []) {
    const pid = row.project_id as string;
    unitCounts.set(pid, (unitCounts.get(pid) ?? 0) + 1);
  }

  const leadCounts = new Map<string, number>();
  for (const row of leadsRes.data ?? []) {
    const pid = row.project_id as string;
    leadCounts.set(pid, (leadCounts.get(pid) ?? 0) + 1);
  }

  return rows.map((p) => ({
    ...p,
    unit_count: unitCounts.get(p.id) ?? 0,
    lead_count: leadCounts.get(p.id) ?? 0,
  }));
}

export async function getProjectBundle(
  projectId: string
): Promise<ProjectDetailBundle | null> {
  const sb = getSupabaseAdmin();
  const { data: project, error } = await sb
    .from("projects")
    .select("*")
    .eq("id", projectId)
    .maybeSingle();

  if (error) throw new Error(`Failed to load project: ${error.message}`);
  if (!project) return null;

  const [unitsRes, assetsRes, partnersRes, leadsRes] = await Promise.all([
    sb
      .from("unit_types")
      .select("*")
      .eq("project_id", projectId)
      .order("created_at", { ascending: true }),
    sb
      .from("assets")
      .select("*")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false }),
    sb
      .from("channel_partners")
      .select("*")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false }),
    sb
      .from("leads")
      .select("*")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false }),
  ]);

  if (unitsRes.error) throw new Error(`Failed to load unit types: ${unitsRes.error.message}`);
  if (assetsRes.error) throw new Error(`Failed to load assets: ${assetsRes.error.message}`);
  if (partnersRes.error) {
    throw new Error(`Failed to load channel partners: ${partnersRes.error.message}`);
  }
  if (leadsRes.error) throw new Error(`Failed to load leads: ${leadsRes.error.message}`);

  return {
    project: project as ProjectRow,
    unitTypes: ((unitsRes.data ?? []) as UnitTypeRow[]).map((u) => ({
      ...u,
      carpet_sqft: u.carpet_sqft !== null ? Number(u.carpet_sqft) : null,
      builtup_sqft: u.builtup_sqft !== null ? Number(u.builtup_sqft) : null,
      base_rate_sqft: u.base_rate_sqft !== null ? Number(u.base_rate_sqft) : null,
      floor_rise_rate: Number(u.floor_rise_rate ?? 25),
      parking_cost: Number(u.parking_cost ?? 300000),
      other_charges: Number(u.other_charges ?? 150000),
    })),
    assets: (assetsRes.data ?? []) as AssetRow[],
    channelPartners: (partnersRes.data ?? []) as ChannelPartnerRow[],
    leads: (leadsRes.data ?? []) as LeadRow[],
  };
}

export async function getProjectBySlug(
  slug: string
): Promise<ProjectDetailBundle | null> {
  const sb = getSupabaseAdmin();
  const { data: project, error } = await sb
    .from("projects")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();

  if (error) throw new Error(`Failed to look up project slug: ${error.message}`);
  if (!project) return null;
  return getProjectBundle(project.id as string);
}

export async function ensureUniqueSlug(baseSlug: string): Promise<string> {
  const sb = getSupabaseAdmin();
  const clean = baseSlug || "project";
  const { data } = await sb
    .from("projects")
    .select("slug")
    .ilike("slug", `${clean}%`);

  const existing = new Set((data ?? []).map((r) => r.slug as string));
  if (!existing.has(clean)) return clean;

  let suffix = 2;
  while (existing.has(`${clean}-${suffix}`)) {
    suffix += 1;
  }
  return `${clean}-${suffix}`;
}

export async function createProject(input: {
  slug: string;
  status: ProjectStatus;
  name: string;
  rera_number?: string | null;
  project_data: ProjectData;
}): Promise<ProjectRow> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("projects")
    .insert({
      slug: input.slug,
      status: input.status,
      name: input.name,
      rera_number: input.rera_number || null,
      project_data: input.project_data,
    })
    .select("*")
    .single();

  if (error) throw new Error(`Failed to create project: ${error.message}`);
  return data as ProjectRow;
}

export async function updateProject(
  projectId: string,
  patch: Partial<{
    status: ProjectStatus;
    name: string;
    rera_number: string | null;
    project_data: ProjectData;
  }>
): Promise<ProjectRow> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("projects")
    .update(patch)
    .eq("id", projectId)
    .select("*")
    .single();

  if (error) throw new Error(`Failed to update project: ${error.message}`);
  return data as ProjectRow;
}

export async function deleteProject(projectId: string): Promise<void> {
  const sb = getSupabaseAdmin();
  const { error } = await sb.from("projects").delete().eq("id", projectId);
  if (error) throw new Error(`Failed to delete project: ${error.message}`);
}

export async function insertUnitType(input: {
  project_id: string;
  label: string;
  bhk: string;
  carpet_sqft?: number | null;
  builtup_sqft?: number | null;
  base_rate_sqft?: number | null;
  floor_rise_rate?: number;
  parking_cost?: number;
  other_charges?: number;
  plan_geometry: PlanGeometry;
  source_plan_url?: string | null;
}): Promise<UnitTypeRow> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("unit_types")
    .insert({
      project_id: input.project_id,
      label: input.label,
      bhk: input.bhk,
      carpet_sqft: input.carpet_sqft ?? null,
      builtup_sqft: input.builtup_sqft ?? null,
      base_rate_sqft: input.base_rate_sqft ?? null,
      floor_rise_rate: input.floor_rise_rate ?? 25,
      parking_cost: input.parking_cost ?? 300000,
      other_charges: input.other_charges ?? 150000,
      plan_geometry: input.plan_geometry,
      source_plan_url: input.source_plan_url ?? null,
    })
    .select("*")
    .single();

  if (error) throw new Error(`Failed to insert unit type: ${error.message}`);
  return data as UnitTypeRow;
}

export async function updateUnitType(
  unitTypeId: string,
  projectId: string,
  patch: Partial<{
    label: string;
    bhk: string;
    carpet_sqft: number | null;
    builtup_sqft: number | null;
    base_rate_sqft: number | null;
    floor_rise_rate: number;
    parking_cost: number;
    other_charges: number;
    plan_geometry: PlanGeometry;
  }>
): Promise<UnitTypeRow> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("unit_types")
    .update(patch)
    .eq("id", unitTypeId)
    .eq("project_id", projectId)
    .select("*")
    .single();

  if (error) throw new Error(`Failed to update unit type: ${error.message}`);
  return data as UnitTypeRow;
}

export async function insertAsset(input: {
  project_id: string;
  unit_type_id?: string | null;
  category: AssetCategory;
  label?: string | null;
  storage_path?: string | null;
  public_url?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<AssetRow> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("assets")
    .insert({
      project_id: input.project_id,
      unit_type_id: input.unit_type_id ?? null,
      category: input.category,
      label: input.label ?? null,
      storage_path: input.storage_path ?? null,
      public_url: input.public_url ?? null,
      metadata: input.metadata ?? {},
    })
    .select("*")
    .single();

  if (error) throw new Error(`Failed to insert asset: ${error.message}`);
  return data as AssetRow;
}

export async function getChannelPartnerByCode(
  projectId: string,
  cpCode: string
): Promise<ChannelPartnerRow | null> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("channel_partners")
    .select("*")
    .eq("project_id", projectId)
    .eq("cp_code", cpCode)
    .maybeSingle();

  if (error) throw new Error(`Failed to load channel partner: ${error.message}`);
  return (data as ChannelPartnerRow | null) ?? null;
}

export async function upsertChannelPartner(input: {
  project_id: string;
  cp_code: string;
  broker_name: string;
  agency_name: string;
  phone: string;
  logo_url?: string | null;
}): Promise<ChannelPartnerRow> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("channel_partners")
    .upsert(
      {
        project_id: input.project_id,
        cp_code: input.cp_code,
        broker_name: input.broker_name,
        agency_name: input.agency_name,
        phone: input.phone,
        logo_url: input.logo_url ?? null,
      },
      { onConflict: "project_id,cp_code" }
    )
    .select("*")
    .single();

  if (error) throw new Error(`Failed to save channel partner: ${error.message}`);
  return data as ChannelPartnerRow;
}

export async function insertLead(input: {
  project_id: string;
  cp_code?: string | null;
  name: string;
  phone: string;
  email?: string | null;
  interested_unit?: string | null;
  estimated_budget_lakhs?: number | null;
  source: import("@/types/project").LeadSource;
  webhook_dispatched?: boolean;
}): Promise<LeadRow> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("leads")
    .insert({
      project_id: input.project_id,
      cp_code: input.cp_code ?? null,
      name: input.name,
      phone: input.phone,
      email: input.email ?? null,
      interested_unit: input.interested_unit ?? null,
      estimated_budget_lakhs: input.estimated_budget_lakhs ?? null,
      source: input.source,
      webhook_dispatched: input.webhook_dispatched ?? false,
    })
    .select("*")
    .single();

  if (error) throw new Error(`Failed to insert lead: ${error.message}`);
  return data as LeadRow;
}

export async function markLeadWebhookDispatched(leadId: string): Promise<void> {
  const sb = getSupabaseAdmin();
  await sb.from("leads").update({ webhook_dispatched: true }).eq("id", leadId);
}
