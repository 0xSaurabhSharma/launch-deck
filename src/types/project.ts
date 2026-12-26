export type InteriorTheme = "modern_indian" | "luxury_marble" | "warm_minimal";

export type ProjectStatus = "intake" | "review" | "ready";

export type LandmarkCategory =
  | "school"
  | "hospital"
  | "transit"
  | "mall"
  | "work"
  | "highway";

export type AssetCategory =
  | "raw_upload"
  | "walkthrough_video"
  | "brochure_pdf"
  | "price_sheet_pdf"
  | "ad_png"
  | "reel_mp4"
  | "voiceover_wav"
  | "site_photo"
  | "logo";

export type LeadSource = "microsite_form" | "emi_pdf_gate" | "partner_link";

export interface ProjectData {
  identity: {
    name: string;
    propId?: string;
    builderName: string;
    tagline: string;
    description: string;
    possessionDate: string;
    reraNumber: string;
    reraWebsite: string;
    builderPhone: string;
    builderWhatsapp: string;
    logoUrl?: string;
    brandPrimaryHex: string;
    brandAccentHex: string;
    interiorTheme: InteriorTheme;
  };
  location: {
    address: string;
    city: string;
    locality: string;
    mapsUrl?: string;
    lat?: number;
    lng?: number;
    landmarks: Array<{
      name: string;
      category: LandmarkCategory;
      distanceKm: number;
      driveMins: number;
    }>;
  };
  highlights: string[];
  amenities: string[];
  specifications: Array<{ category: string; detail: string }>;
  pricingRules: {
    startingPriceLakhs: number;
    gstPct: number;
    stampDutyPct: number;
    registrationFee: number;
    defaultInterestRatePct: number;
    defaultTenureYears: number;
    paymentMilestones: Array<{ stage: string; pct: number }>;
  };
  media: {
    heroImageUrl?: string;
    galleryUrls: string[];
  };
  copyBank: {
    shortPitch: string;
    adAngles: Array<{
      angleName: string;
      headline: string;
      subheadline: string;
      cta: string;
      badgeText: string;
    }>;
    reelScripts: {
      hinglish: string;
      marathi: string;
      english: string;
    };
    whatsappTemplates: Array<{
      title: string;
      body: string;
    }>;
  };
  extractionConfidence?: {
    missingFields: string[];
    notes: string[];
  };
}

export interface ProjectRow {
  id: string;
  slug: string;
  status: ProjectStatus;
  name: string;
  rera_number: string | null;
  project_data: ProjectData;
  created_at: string;
  updated_at: string;
}

export interface UnitTypeRow {
  id: string;
  project_id: string;
  label: string;
  bhk: string;
  carpet_sqft: number | null;
  builtup_sqft: number | null;
  base_rate_sqft: number | null;
  floor_rise_rate: number;
  parking_cost: number;
  other_charges: number;
  plan_geometry: import("./geometry").PlanGeometry;
  source_plan_url: string | null;
  created_at: string;
}

export interface AssetRow {
  id: string;
  project_id: string;
  unit_type_id: string | null;
  category: AssetCategory;
  label: string | null;
  storage_path: string | null;
  public_url: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface ChannelPartnerRow {
  id: string;
  project_id: string;
  cp_code: string;
  broker_name: string;
  agency_name: string;
  phone: string;
  logo_url: string | null;
  created_at: string;
}

export interface LeadRow {
  id: string;
  project_id: string;
  cp_code: string | null;
  name: string;
  phone: string;
  email: string | null;
  interested_unit: string | null;
  estimated_budget_lakhs: number | null;
  source: LeadSource;
  webhook_dispatched: boolean;
  created_at: string;
}

export interface ProjectDetailBundle {
  project: ProjectRow;
  unitTypes: UnitTypeRow[];
  assets: AssetRow[];
  channelPartners: ChannelPartnerRow[];
  leads: LeadRow[];
}
