# SPEC.md — Real Estate Project Launcher Kit (MVP)

## 0. Product Goal & Architectural Principles
Build a single-repo, full-stack **Real Estate Project Launcher Kit** MVP designed to demo to Indian builders and real estate developers. From one zero-form **"Dump & Extract"** upload (brochure/rate card PDFs, floor plan image/PDF, Google Maps link, site photos, logo, and a 2-minute voice note), the app extracts a single canonical database record and automatically generates:
1. **Interactive 3D Kit (Pure Three.js inside Next.js — NO Blender / NO GPU server)**
2. **Multi-Tenant Project Microsite + PDF Collateral + Live EMI Calculator + Channel Partner (Broker) White-Label Kit**
3. **Social Media Static Ad Pack + Remotion Short-Form Vertical Reels + Copy Bank**

### Non-Negotiable Engineering Rules
- **Single Source of Truth:** Every phase reads from and writes to two strict canonical JSON contracts: `ProjectData` and `PlanGeometry`. Never duplicate project fields across generators.
- **Zero-Crash Demo Mode:** Include one rich, pre-seeded Indian demo project (`"Emerald Heights, Chhatrapati Sambhajinagar"`) with a complete 2 BHK and 3 BHK `PlanGeometry` so every phase can be demoed immediately even without uploading new files.
- **Graceful API Fallbacks:** If optional API keys (`GOOGLE_MAPS_API_KEY`, `SARVAM_API_KEY`, `N8N_LEAD_WEBHOOK_URL`) are missing in `.env.local`, fall back cleanly to deterministic mock/fallback behavior with a subtle UI notice—never crash the pipeline.
- **Build Strictly Phase-by-Phase:** Complete, test, and verify Phase 1 before writing Phase 2 code, and so on.

---

## 1. Tech Stack & Project Structure

### Tech Stack
- **Framework:** Next.js 15+ (App Router, TypeScript, Tailwind CSS v4, shadcn/ui or clean Lucide + Tailwind components)
- **Runtime / Package Manager:** Bun (`bun install`, `bun run`, `bunx`)
- **Database & Storage:** Supabase (PostgreSQL with JSONB columns + Supabase Storage for MVP simplicity, behind a thin `src/lib/storage.ts` adapter so Cloudflare R2 S3-compatible storage can be swapped in via env vars)
- **AI Extraction & Copy:** `@google/genai` (Gemini 2.5 Flash — multimodal native handling of PDFs, images, and audio voice notes in one call, using structured JSON output)
- **Location Enrichment:** Google Maps Places & Distance Matrix API (optional fallback to realistic local landmarks if key absent)
- **3D Engine:** `three`, `@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing`, `postprocessing`
- **PDF & Image Rendering:** `playwright` (headless Chromium rendering print-styled Next.js routes to PDF), `qrcode` (RERA QR PNGs), `@vercel/og` (Satori) or Playwright HTML-to-PNG for static social ads
- **Video / Reels Engine:** `remotion`, `@remotion/player`, `@remotion/renderer` (or client-side WebM/MP4 canvas recorder + optional `ffmpeg` transcoding for H.264 MP4)
- **Indian Voiceover (Phase 4):** Sarvam AI TTS API (for natural Hinglish / Marathi / English Reel narration, with Web Speech / silent-music fallback if key absent)

### Target Repository Structure
```text
/
├── SPEC.md
├── .env.example
├── supabase/
│   └── migrations/
│       └── 001_init.sql
├── src/
│   ├── types/
│   │   ├── project.ts            # Canonical ProjectData & DB row types
│   │   └── geometry.ts           # Canonical PlanGeometry & 3D path types
│   ├── lib/
│   │   ├── db.ts                 # Supabase client + typed CRUD helpers
│   │   ├── storage.ts            # Unified Storage adapter (Supabase Storage / R2 S3)
│   │   ├── seed-demo.ts          # Pre-seeded "Emerald Heights" full project + 2BHK/3BHK plans
│   │   ├── extraction/
│   │   │   ├── gemini-extract.ts # Multimodal files + voice -> ProjectData + PlanGeometry
│   │   │   └── maps-enrich.ts    # Maps URL/lat-lng -> nearby landmarks & drive times
│   │   ├── three/
│   │   │   ├── geometry-builder.ts # PlanGeometry -> extruded walls, cutouts, floors, glass
│   │   │   ├── furniture-factory.ts# Procedural PBR modern Indian furniture + placement solver
│   │   │   ├── pathfinder.ts       # Room graph -> occupancy grid -> A* -> Catmull-Rom spline
│   │   │   └── video-recorder.ts   # Canvas stream -> MediaRecorder -> downloadable video
│   │   ├── pdf/
│   │   │   └── render-pdf.ts       # Playwright headless Chromium HTML-to-PDF + RERA QR helper
│   │   └── social/
│   │       ├── ad-templates.tsx    # Satori / HTML-to-PNG multi-aspect ad & status layouts
│   │       ├── sarvam-tts.ts       # Sarvam TTS voiceover generator
│   │       └── copy-generator.ts   # Gemini ad copy, Reel scripts & WhatsApp templates
│   ├── remotion/
│   │   ├── Root.tsx
│   │   └── compositions/
│   │       └── PropertyReel.tsx    # 9:16 vertical Reel with animated badges, captions & RERA footer
│   ├── components/
│   │   ├── intake/
│   │   │   ├── DropZone.tsx        # Zero-form multi-file + voice recorder + Maps pin input
│   │   │   ├── ApprovalCard.tsx    # Pre-filled review card highlighting missing fields in red
│   │   │   └── FloorPlanEditor2D.tsx # HTML5 2D Canvas editor to fix walls/doors/rooms
│   │   ├── viewer3d/
│   │   │   ├── PropertyViewer3D.tsx  # Unified 3D Canvas (Dollhouse + Walkthrough + Day/Night + Video)
│   │   │   ├── LightingRig.tsx       # Smooth Day <-> Night sky, sun, cove & lamp transitions
│   │   │   └── CameraController.tsx  # Orbit, First-Person WASD/Click-to-Move & Auto-Tour spline
│   │   ├── microsite/
│   │   │   ├── EmiCostCalculator.tsx # Live BHK/Floor/GST/StampDuty/EMI calc + PDF download gate
│   │   │   ├── ConnectivityMap.tsx   # Stylized landmark distance & drive-time showcase
│   │   │   └── LeadCaptureModal.tsx  # Captures lead -> DB + optional n8n/Sarvam voice webhook
│   │   └── social/
│   │       └── SocialStudio.tsx      # Preview & 1-click download for Ads, Reels & WA templates
│   └── app/
│       ├── page.tsx                  # Builder Studio Home (Projects list + "Launch New Project")
│       ├── studio/new/page.tsx       # Phase 1: Dump Zone -> Extraction Progress -> Review Gate
│       ├── studio/[id]/page.tsx      # Unified Launcher Kit Dashboard (Tabs: 3D, Site, PDFs, Social, Leads)
│       ├── p/[slug]/page.tsx         # Phase 3: Public Multi-Tenant Project Microsite
│       ├── p/[slug]/partner/page.tsx # Phase 3: Self-Serve Channel Partner (Broker) White-Label Portal
│       ├── print/[slug]/             # Internal print-only routes rendered by Playwright to PDF
│       │   ├── brochure/page.tsx
│       │   ├── price-sheet/page.tsx
│       │   └── cost-sheet/page.tsx
│       └── api/
│           ├── projects/route.ts
│           ├── extract/route.ts
│           ├── projects/[id]/approve/route.ts
│           ├── pdf/route.ts
│           ├── partner/kit/route.ts
│           ├── social/ads/route.ts
│           ├── social/reel/route.ts
│           └── leads/route.ts
```

---

## 2. Canonical Database & Data Models

### SQL Schema (`supabase/migrations/001_init.sql`)

5 tables with RLS enabled (server-route access via `service_role` with explicit Postgres `GRANT`s; `TODO` comment for per-tenant auth in production):

1. **`projects`** (`id`, `slug` unique, `status`: `'intake' | 'review' | 'ready'`, `name`, `rera_number`, `project_data` jsonb, `created_at`, `updated_at`)
2. **`unit_types`** (`id`, `project_id` FK, `label`, `bhk`, `carpet_sqft`, `builtup_sqft`, `base_rate_sqft`, `floor_rise_rate`, `parking_cost`, `other_charges`, `plan_geometry` jsonb, `source_plan_url`)
3. **`assets`** (`id`, `project_id` FK, `unit_type_id` nullable FK, `category`, `label`, `storage_path`, `public_url`, `metadata` jsonb, `created_at`)
4. **`channel_partners`** (`id`, `project_id` FK, `cp_code` unique per project, `broker_name`, `agency_name`, `phone`, `logo_url`, `created_at`)
5. **`leads`** (`id`, `project_id` FK, `cp_code`, `name`, `phone`, `email`, `interested_unit`, `estimated_budget_lakhs`, `source`, `webhook_dispatched`, `created_at`)

### Strict TypeScript Contracts

#### `src/types/project.ts` (`ProjectData`)
```ts
export interface ProjectData {
  identity: {
    name: string;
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
    interiorTheme: "modern_indian" | "luxury_marble" | "warm_minimal";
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
      category: "school" | "hospital" | "transit" | "mall" | "work" | "highway";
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
```

#### `src/types/geometry.ts` (`PlanGeometry`)
All coordinates are in **meters** on the 2D floor plane `(x, z)` where `(0, 0)` is top-left of the bounding box.

```ts
export type RoomType =
  | "ENTRY" | "LIVING" | "DINING" | "KITCHEN" | "MASTER_BED"
  | "BEDROOM" | "BATHROOM" | "BALCONY" | "HALLWAY" | "POOJA";

export interface WallSegment {
  id: string;
  start: [number, number];
  end: [number, number];
  thicknessM: number;
  isExterior: boolean;
}

export interface Opening {
  id: string;
  type: "door" | "window" | "balcony_slider" | "arch";
  wallId: string;
  offsetM: number;
  widthM: number;
  heightM: number;
  sillM: number;
}

export interface RoomZone {
  id: string;
  label: string;
  type: RoomType;
  polygon: Array<[number, number]>;
  center: [number, number];
  focalPoint: [number, number];
  areaSqFt?: number;
}

export interface PlanGeometry {
  unitLabel: string;
  ceilingHeightM: number;
  widthM: number;
  depthM: number;
  walls: WallSegment[];
  openings: Opening[];
  rooms: RoomZone[];
  tourOrder: string[];
}
```

---

## 3. Phase-by-Phase Execution Plan

### PHASE 1: Zero-Form Extraction & 2D Verification Gate
- DB & Storage bootstrap + `seed-demo.ts` ("Emerald Heights, Chhatrapati Sambhajinagar") + 1-click "Load Sample Project" button.
- Dump Zone UI (`/studio/new` — `DropZone.tsx`): multi-file dropzone, in-browser MediaRecorder voice note (<=2 min) + audio upload, Google Maps link input, interior theme picker.
- Extraction API (`POST /api/extract`): uploads raw files to Storage, calls Gemini 2.5 Flash multimodally (Call A: `ProjectData` + unit types, Call B: `PlanGeometry` from floor plan image/PDF), validates with `zod`, normalizes coordinates & snaps walls within 3°, maps-enriches landmarks (graceful fallback if no API key), populates `missingFields`, stores in Supabase (`status: 'review'`).
- 2-Minute Human Approval Gate (`/studio/[id]` review state): `ApprovalCard.tsx` (red-highlighted missing fields + inline quick-edit), `FloorPlanEditor2D.tsx` (overlay opacity slider, drag wall endpoints with grid snap, add/delete walls/openings, rename/retype rooms, reorder `tourOrder`), and "Approve & Generate Launcher Kit" (`POST /api/projects/[id]/approve` -> runs `copy-generator.ts`, sets `status = 'ready'`).

### PHASE 2: Pure Three.js 3D Kit & Dynamic Walkthrough Engine
- Procedural walls with real `THREE.Shape` cutouts, door/window frames & glass, room-specific PBR floors, toggleable ceiling.
- Procedural modern Indian furniture factory & placement solver with door-swing clearance.
- Smooth Day / Night lighting rig (`LightingRig.tsx`).
- Unified Viewer (`PropertyViewer3D.tsx` & `CameraController.tsx`): Dollhouse, Walkthrough (WASD + click-to-move), Auto-Camera A* Catmull-Rom spline tour (`pathfinder.ts`), in-browser video export (`video-recorder.ts`).

### PHASE 3: Multi-Tenant Microsite, PDF Collateral, EMI Calculator & Channel Partner Kit
- Public microsite (`/p/[slug]`) with RERA QR, 3D viewer embed, `ConnectivityMap`, `EmiCostCalculator` + gated PDF, sticky WhatsApp/Call bar, `?cp=` partner attribution.
- Playwright HTML-to-PDF routes (`/print/[slug]/brochure`, `price-sheet`, `cost-sheet`, `GET /api/pdf`).
- Self-serve Channel Partner Portal (`/p/[slug]/partner`, `POST /api/partner/kit`).
- Leads webhook (`POST /api/leads`, `N8N_LEAD_WEBHOOK_URL`).

### PHASE 4: Social Media Kit & Remotion Short-Form Reels Engine
- Gemini localized copy bank (`copy-generator.ts`).
- Programmatic static ads in `1:1`, `4:5`, `9:16` + ZIP download (`POST /api/social/ads`).
- Remotion `PropertyReel` (`1080×1920`, `@remotion/player`, Sarvam TTS voiceover, MP4 render via `POST /api/social/reel`).
- Unified 5-tab dashboard (`/studio/[id]`).

---

## 4. Environment Variables (`.env.example`)
See `.env.example`.

## 5. Strict Execution Protocol
1. Verify external API docs first (`@google/genai`, Sarvam AI TTS, Supabase).
2. Execute strictly one phase at a time, stop and verify after each phase.
3. Never hardcode secrets; keep `.env.local` gitignored.
