import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { CopyBankSchema } from "@/lib/extraction/schemas";
import { formatLakhs, stripEnvComment } from "@/lib/utils";
import type { ProjectData } from "@/types/project";

function buildDeterministicCopyBank(project: ProjectData): ProjectData["copyBank"] {
  const { identity, location, pricingRules, amenities } = project;
  const priceLabel =
    pricingRules.startingPriceLakhs > 0
      ? formatLakhs(pricingRules.startingPriceLakhs)
      : "Attractive Pre-Launch Price";
  const topAmenity = amenities[0] || "Landscaped Clubhouse";
  const topLandmark = location.landmarks[0]
    ? `${location.landmarks[0].driveMins} mins to ${location.landmarks[0].name}`
    : `Prime ${location.locality || location.city} connectivity`;
  const reraLine = identity.reraNumber ? `MahaRERA: ${identity.reraNumber}` : "RERA details on request";

  return {
    shortPitch: `Discover ${identity.name} in ${location.locality || location.city} — starting at ${priceLabel} with ${identity.possessionDate || "scheduled"} possession. ${topLandmark}. ${reraLine}.`,
    adAngles: [
      {
        angleName: "Launch Price Reveal",
        headline: `${identity.name} — Starting ${priceLabel}`,
        subheadline: `${location.locality || location.city} • Possession ${identity.possessionDate || "Soon"}`,
        cta: "Book Site Visit",
        badgeText: "Priority Launch",
      },
      {
        angleName: "Location Connectivity",
        headline: topLandmark,
        subheadline: `Strategically located at ${location.locality || location.city} for effortless daily commutes.`,
        cta: "Explore Location",
        badgeText: "Prime Address",
      },
      {
        angleName: "Lifestyle & Amenities",
        headline: `${topAmenity} & Modern Living`,
        subheadline: `Cross-ventilated residences crafted by ${identity.builderName || "our team"}.`,
        cta: "Take 3D Tour",
        badgeText: "Curated Amenities",
      },
      {
        angleName: "EMI vs Rent Hook",
        headline: "Turn Monthly Rent Into Equity",
        subheadline: `Flexible ${pricingRules.defaultTenureYears}-year financing starting ~${pricingRules.defaultInterestRatePct}% p.a.`,
        cta: "Check Cost Sheet",
        badgeText: "Smart Ownership",
      },
      {
        angleName: "Weekend Site Visit",
        headline: "Experience Your Next Home This Weekend",
        subheadline: `Private guided walkthroughs open at ${location.locality || location.city}.`,
        cta: "Reserve Your Slot",
        badgeText: "Limited Units",
      },
    ],
    reelScripts: {
      hinglish: `${location.city || "Shehar"} mein apna dream home dhoondh rahe hain? Dekhiye ${identity.name} at ${location.locality || "prime location"} — starting ${priceLabel}. ${topLandmark}, ${topAmenity}, aur possession ${identity.possessionDate || "jald hi"}. ${reraLine}. Aaj hi site visit book karein!`,
      marathi: `${location.city || "तुमच्या शहरात"} हक्काचं सुंदर घर शोधत आहात का? ${location.locality || "प्राइम लोकेशन"}वरील '${identity.name}' मध्ये आपलं स्वागत आहे. किंमत फक्त ${priceLabel} पासून सुरू. ${topAmenity} आणि उत्तम कनेक्टिव्हिटी. आजच साईट व्हिजिट बुक करा!`,
      english: `Step inside ${identity.name} at ${location.locality || location.city}. Thoughtfully crafted residences starting at ${priceLabel}, featuring ${topAmenity} and ${topLandmark}. Possession slated for ${identity.possessionDate || "upcoming milestone"}. ${reraLine}. Book your private walkthrough today.`,
    },
    whatsappTemplates: [
      {
        title: "Launch Announcement",
        body: `Hello {{name}}! *${identity.name}* (${location.locality || location.city}) is now open for bookings.\n\n• Starting Price: *${priceLabel}*\n• Highlight: ${topLandmark}\n• ${reraLine}\n\nExplore the 3D tour & download the brochure: {{link}}`,
      },
      {
        title: "Price-Rise Alert",
        body: `Hi {{name}}, priority launch pricing at *${identity.name}* closes shortly.\n\nReply *COST* to receive a personalized all-inclusive cost sheet PDF with GST, stamp duty & EMI breakdown.`,
      },
      {
        title: "Weekend Site-Visit Invite",
        body: `We invite you and your family to tour *${identity.name}* this weekend (10 AM – 6 PM).\n\nExperience our floor plans in 3D and lock your preferred floor. Confirm here: {{link}}`,
      },
      {
        title: "Festive Privilege Offer",
        body: `Special booking privileges now open at *${identity.name}*!\n\nStarting ${priceLabel} | ${reraLine}\nCall/WhatsApp us today for floor availability and custom payment schedules.`,
      },
    ],
  };
}

export async function generateCopyBank(
  project: ProjectData
): Promise<{ copyBank: ProjectData["copyBank"]; source: "gemini" | "fallback" }> {
  const apiKey = stripEnvComment(process.env.GEMINI_API_KEY);
  if (!apiKey) {
    return { copyBank: buildDeterministicCopyBank(project), source: "fallback" };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const schema = z.toJSONSchema(CopyBankSchema) as Record<string, unknown>;
    delete schema.$schema;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [
        {
          text: [
            "You are a senior Indian real estate performance marketer writing launch copy from canonical project JSON.",
            "Generate:",
            "- shortPitch (1 crisp WhatsApp/meta bio sentence including city, starting price & RERA)",
            "- adAngles: EXACTLY 5 angles (Launch Price Reveal, Location Connectivity Highlight, Luxury Amenities Spotlight, EMI vs Rent Investment Hook, Weekend Site-Visit Invite)",
            "- reelScripts: 3 vertical 25-second Reel voiceover scripts (~55-65 words each): hinglish (Roman script), marathi (Devanagari script), english",
            "- whatsappTemplates: EXACTLY 4 WhatsApp broadcast templates (Launch Announcement, Price-Rise Alert, Weekend Site-Visit Invite, Festive Offer) with {{name}} and {{link}} placeholders.",
            "",
            "Canonical ProjectData JSON:",
            JSON.stringify({
              identity: project.identity,
              location: project.location,
              highlights: project.highlights,
              amenities: project.amenities.slice(0, 10),
              pricingRules: project.pricingRules,
            }),
          ].join("\n"),
        },
      ],
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: schema,
        temperature: 0.5,
      },
    });

    if (!response.text) {
      throw new Error("Empty copy bank response");
    }

    const parsed = CopyBankSchema.parse(JSON.parse(response.text));
    return { copyBank: parsed, source: "gemini" };
  } catch {
    return { copyBank: buildDeterministicCopyBank(project), source: "fallback" };
  }
}
