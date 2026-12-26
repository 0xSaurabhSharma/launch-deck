import type { LandmarkCategory } from "@/types/project";
import { stripEnvComment } from "@/lib/utils";

export interface EnrichedLocation {
  lat?: number;
  lng?: number;
  landmarks: Array<{
    name: string;
    category: LandmarkCategory;
    distanceKm: number;
    driveMins: number;
  }>;
  source: "google_maps_api" | "fallback";
  note: string;
}

export function parseCoordsFromMapsInput(
  input?: string
): { lat: number; lng: number } | null {
  if (!input) return null;
  const trimmed = input.trim();

  // Direct "lat, lng" input
  const direct = trimmed.match(/^(-?\d{1,2}\.\d+)[,\s]+(-?\d{1,3}\.\d+)$/);
  if (direct) {
    return { lat: Number(direct[1]), lng: Number(direct[2]) };
  }

  // @lat,lng pattern in Google Maps URLs
  const atMatch = trimmed.match(/@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/);
  if (atMatch) {
    return { lat: Number(atMatch[1]), lng: Number(atMatch[2]) };
  }

  // ?q=lat,lng or !3dlat!4dlng
  const qMatch = trimmed.match(/[?&](?:q|ll|query)=(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/);
  if (qMatch) {
    return { lat: Number(qMatch[1]), lng: Number(qMatch[2]) };
  }

  const bangMatch = trimmed.match(/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/);
  if (bangMatch) {
    return { lat: Number(bangMatch[1]), lng: Number(bangMatch[2]) };
  }

  return null;
}

const CITY_FALLBACK_LANDMARKS: Record<
  string,
  Array<{ name: string; category: LandmarkCategory; distanceKm: number; driveMins: number }>
> = {
  sambhajinagar: [
    { name: "Delhi Public School", category: "school", distanceKm: 2.4, driveMins: 7 },
    { name: "MGM Medical College & Hospital", category: "hospital", distanceKm: 4.1, driveMins: 11 },
    { name: "Prozone Mall", category: "mall", distanceKm: 5.8, driveMins: 14 },
    { name: "Chhatrapati Sambhajinagar Railway Station", category: "transit", distanceKm: 5.2, driveMins: 13 },
    { name: "Chikalthana Airport (IXU)", category: "transit", distanceKm: 9.5, driveMins: 20 },
    { name: "Waluj MIDC", category: "work", distanceKm: 8.9, driveMins: 19 },
    { name: "Samruddhi Mahamarg Interchange", category: "highway", distanceKm: 11.4, driveMins: 18 },
  ],
  pune: [
    { name: "VIBGYOR High School", category: "school", distanceKm: 2.2, driveMins: 7 },
    { name: "Jupiter Hospital", category: "hospital", distanceKm: 4.6, driveMins: 12 },
    { name: "Phoenix Mall of the Millennium", category: "mall", distanceKm: 5.4, driveMins: 15 },
    { name: "Hinjewadi IT Park Phase 1", category: "work", distanceKm: 6.2, driveMins: 17 },
    { name: "Pune Metro Station", category: "transit", distanceKm: 3.1, driveMins: 9 },
    { name: "Mumbai–Pune Expressway", category: "highway", distanceKm: 7.4, driveMins: 14 },
  ],
  nagpur: [
    { name: "Centre Point School", category: "school", distanceKm: 2.5, driveMins: 7 },
    { name: "AIIMS Nagpur", category: "hospital", distanceKm: 6.8, driveMins: 15 },
    { name: "MIHAN SEZ & IT Park", category: "work", distanceKm: 7.2, driveMins: 16 },
    { name: "Nagpur Metro Station", category: "transit", distanceKm: 2.9, driveMins: 8 },
    { name: "Dr. Babasaheb Ambedkar Airport", category: "transit", distanceKm: 6.1, driveMins: 14 },
    { name: "Samruddhi Mahamarg Zero Mile Spur", category: "highway", distanceKm: 5.5, driveMins: 11 },
  ],
  mumbai: [
    { name: "Podar International School", category: "school", distanceKm: 1.9, driveMins: 7 },
    { name: "Kokilaben Dhirubhai Ambani Hospital", category: "hospital", distanceKm: 4.5, driveMins: 16 },
    { name: "Metro Line Station", category: "transit", distanceKm: 1.2, driveMins: 5 },
    { name: "Western Express Highway", category: "highway", distanceKm: 2.6, driveMins: 9 },
    { name: "BKC Business District", category: "work", distanceKm: 9.8, driveMins: 28 },
    { name: "Oberoi / Phoenix Mall", category: "mall", distanceKm: 4.1, driveMins: 14 },
  ],
};

function getFallbackLandmarks(city: string, locality: string) {
  const haystack = `${city} ${locality}`.toLowerCase();
  if (haystack.includes("sambhajinagar") || haystack.includes("aurangabad")) {
    return CITY_FALLBACK_LANDMARKS.sambhajinagar;
  }
  if (haystack.includes("pune") || haystack.includes("wakad") || haystack.includes("baner")) {
    return CITY_FALLBACK_LANDMARKS.pune;
  }
  if (haystack.includes("nagpur") || haystack.includes("wardha")) {
    return CITY_FALLBACK_LANDMARKS.nagpur;
  }
  if (haystack.includes("mumbai") || haystack.includes("thane") || haystack.includes("navi")) {
    return CITY_FALLBACK_LANDMARKS.mumbai;
  }

  const label = locality || city || "City";
  return [
    { name: `${label} Public School`, category: "school" as const, distanceKm: 2.1, driveMins: 7 },
    { name: `City Multispeciality Hospital`, category: "hospital" as const, distanceKm: 3.8, driveMins: 11 },
    { name: `Central Railway Station`, category: "transit" as const, distanceKm: 5.4, driveMins: 15 },
    { name: `${city || label} Lifestyle Mall`, category: "mall" as const, distanceKm: 4.9, driveMins: 14 },
    { name: `Industrial / IT Business Hub`, category: "work" as const, distanceKm: 7.3, driveMins: 18 },
    { name: `National Highway Bypass`, category: "highway" as const, distanceKm: 3.2, driveMins: 8 },
  ];
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function enrichLocationWithLandmarks(input: {
  mapsUrl?: string;
  city: string;
  locality: string;
  lat?: number | null;
  lng?: number | null;
}): Promise<EnrichedLocation> {
  const parsed = parseCoordsFromMapsInput(input.mapsUrl);
  const lat = input.lat ?? parsed?.lat;
  const lng = input.lng ?? parsed?.lng;
  const apiKey = stripEnvComment(process.env.GOOGLE_MAPS_API_KEY);

  if (!apiKey) {
    return {
      lat,
      lng,
      landmarks: getFallbackLandmarks(input.city, input.locality),
      source: "fallback",
      note: "GOOGLE_MAPS_API_KEY not configured — populated realistic local landmark estimates (editable in review).",
    };
  }

  try {
    let resolvedLat = lat;
    let resolvedLng = lng;

    // Geocode text query if coordinates weren't extracted from URL
    if (resolvedLat === undefined || resolvedLng === undefined) {
      const addressQuery = encodeURIComponent(
        [input.locality, input.city, "India"].filter(Boolean).join(", ") || input.mapsUrl || ""
      );
      if (addressQuery) {
        const geoRes = await fetch(
          `https://maps.googleapis.com/maps/api/geocode/json?address=${addressQuery}&key=${apiKey}`,
          { signal: AbortSignal.timeout(8000) }
        );
        const geoJson = (await geoRes.json()) as {
          results?: Array<{ geometry?: { location?: { lat: number; lng: number } } }>;
        };
        const loc = geoJson.results?.[0]?.geometry?.location;
        if (loc) {
          resolvedLat = loc.lat;
          resolvedLng = loc.lng;
        }
      }
    }

    if (resolvedLat === undefined || resolvedLng === undefined) {
      return {
        landmarks: getFallbackLandmarks(input.city, input.locality),
        source: "fallback",
        note: "Could not resolve coordinates from Maps link — using local landmark estimates.",
      };
    }

    const categories: Array<{ type: string; category: LandmarkCategory; limit: number }> = [
      { type: "school", category: "school", limit: 2 },
      { type: "hospital", category: "hospital", limit: 2 },
      { type: "transit_station", category: "transit", limit: 2 },
      { type: "shopping_mall", category: "mall", limit: 1 },
    ];

    const collected: Array<{
      name: string;
      category: LandmarkCategory;
      lat: number;
      lng: number;
      distanceKm: number;
    }> = [];

    await Promise.all(
      categories.map(async ({ type, category, limit }) => {
        const url = `https://maps.googleapis.com/maps/api/place/nearbysearch/json?location=${resolvedLat},${resolvedLng}&rankby=distance&type=${type}&key=${apiKey}`;
        const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
        const json = (await res.json()) as {
          results?: Array<{
            name?: string;
            geometry?: { location?: { lat: number; lng: number } };
          }>;
        };
        for (const place of (json.results ?? []).slice(0, limit)) {
          const pLoc = place.geometry?.location;
          if (!place.name || !pLoc) continue;
          collected.push({
            name: place.name,
            category,
            lat: pLoc.lat,
            lng: pLoc.lng,
            distanceKm:
              Math.round(haversineKm(resolvedLat!, resolvedLng!, pLoc.lat, pLoc.lng) * 1.25 * 10) /
              10,
          });
        }
      })
    );

    if (collected.length === 0) {
      return {
        lat: resolvedLat,
        lng: resolvedLng,
        landmarks: getFallbackLandmarks(input.city, input.locality),
        source: "fallback",
        note: "Google Places returned no nearby landmarks — using realistic estimates.",
      };
    }

    // Distance Matrix for real drive times
    const destParam = collected.map((c) => `${c.lat},${c.lng}`).join("|");
    let driveTimes: number[] = collected.map((c) => Math.max(4, Math.round(c.distanceKm * 2.8)));

    try {
      const dmRes = await fetch(
        `https://maps.googleapis.com/maps/api/distancematrix/json?origins=${resolvedLat},${resolvedLng}&destinations=${encodeURIComponent(destParam)}&key=${apiKey}`,
        { signal: AbortSignal.timeout(8000) }
      );
      const dmJson = (await dmRes.json()) as {
        rows?: Array<{
          elements?: Array<{
            status?: string;
            distance?: { value?: number };
            duration?: { value?: number };
          }>;
        }>;
      };
      const elements = dmJson.rows?.[0]?.elements ?? [];
      driveTimes = collected.map((c, idx) => {
        const el = elements[idx];
        if (el?.status === "OK" && el.duration?.value) {
          if (el.distance?.value) {
            c.distanceKm = Math.round((el.distance.value / 1000) * 10) / 10;
          }
          return Math.max(2, Math.round(el.duration.value / 60));
        }
        return Math.max(4, Math.round(c.distanceKm * 2.8));
      });
    } catch {
      // Keep heuristic drive times if Distance Matrix fails
    }

    return {
      lat: resolvedLat,
      lng: resolvedLng,
      landmarks: collected.map((c, idx) => ({
        name: c.name,
        category: c.category,
        distanceKm: c.distanceKm,
        driveMins: driveTimes[idx],
      })),
      source: "google_maps_api",
      note: `Enriched ${collected.length} nearby landmarks via Google Maps Places & Distance Matrix.`,
    };
  } catch (err) {
    return {
      lat,
      lng,
      landmarks: getFallbackLandmarks(input.city, input.locality),
      source: "fallback",
      note: `Maps API unreachable (${err instanceof Error ? err.message : "unknown"}) — using realistic local estimates.`,
    };
  }
}
