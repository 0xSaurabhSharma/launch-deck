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
      : "great launch price";
  const topAmenity = amenities[0] || "rooftop clubhouse";
  const topLandmark = location.landmarks[0]
    ? `${location.landmarks[0].driveMins} mins from ${location.landmarks[0].name}`
    : `right in ${location.locality || location.city}`;
  const reraLine = identity.reraNumber ? `MahaRERA: ${identity.reraNumber}` : "RERA details on request";

  return {
    shortPitch: `Check out ${identity.name} in ${location.locality || location.city} — bright, spacious homes starting ${priceLabel}, ${topLandmark}. Possession ${identity.possessionDate || "soon"}. ${reraLine}.`,
    adAngles: [
      {
        angleName: "Launch Price Reveal",
        headline: `${identity.name} — Starting ${priceLabel}`,
        subheadline: `${location.locality || location.city} • Possession ${identity.possessionDate || "Soon"}`,
        cta: "Book Site Visit",
        badgeText: "Launch Offer",
      },
      {
        angleName: "Location Connectivity",
        headline: topLandmark,
        subheadline: `Stay close to schools, work & everything in ${location.locality || location.city}.`,
        cta: "See Location",
        badgeText: "Prime Spot",
      },
      {
        angleName: "Lifestyle & Amenities",
        headline: `${topAmenity} & Open Greens`,
        subheadline: `Bright, airy homes built by ${identity.builderName || "our team"}.`,
        cta: "Take 3D Tour",
        badgeText: "Modern Living",
      },
      {
        angleName: "EMI vs Rent Hook",
        headline: "Stop Paying Rent — Own Your Home",
        subheadline: `Easy ${pricingRules.defaultTenureYears}-year home loans starting ~${pricingRules.defaultInterestRatePct}% p.a.`,
        cta: "Check My EMI",
        badgeText: "Easy EMI",
      },
      {
        angleName: "Weekend Site Visit",
        headline: "Visit Your New Home This Weekend",
        subheadline: `Bring your family for a live walkthrough at ${location.locality || location.city}.`,
        cta: "Book Your Slot",
        badgeText: "Open House",
      },
    ],
    reelScripts: {
      hinglish: `Hey guys! ${location.city || "Yahan"} mein ek sundar naya flat dekh rahe ho? Come check out ${identity.name} at ${location.locality || "prime location"}! Bright living room, cute balcony, modern kitchen, aur ${topAmenity} sab yahin hai. Location bhi super convenient — ${topLandmark}. Starting price sirf ${priceLabel}, aur possession ${identity.possessionDate || "jald hi"}! Family ko lekar is weekend site visit pe aao, you'll love it!`,
      marathi: `Hi! ${location.city || "इथे"} छान, spacious flat शोधताय का? मग ${location.locality || "या prime location"} वरचा ${identity.name} नक्की बघा! मोठा living room, मस्त balcony, modular kitchen आणि ${topAmenity} सगळं एकदम classy आहे. Best part म्हणजे location — ${topLandmark}. Starting price फक्त ${priceLabel} आणि possession ${identity.possessionDate || "लवकरच"}! या weekend ला family सोबत site visit नक्की plan करा!`,
      english: `Looking for a bright, happy new home in ${location.city || "the city"}? Say hello to ${identity.name} on ${location.locality || "the prime corridor"}! Sunlight-filled living rooms, airy balconies, a modern kitchen, and a ${topAmenity} right upstairs. You're ${topLandmark}, too. Starting at just ${priceLabel} with ${identity.possessionDate || "upcoming"} possession. Come tour it with your family this weekend!`,
    },
    whatsappTemplates: [
      {
        title: "Launch Announcement",
        body: `Hi {{name}}! *${identity.name}* (${location.locality || location.city}) is now open for bookings.\n\n• Starting Price: *${priceLabel}*\n• Location: ${topLandmark}\n• ${reraLine}\n\nCheck out the 3D tour & download the brochure here: {{link}}`,
      },
      {
        title: "Price-Rise Alert",
        body: `Hi {{name}}, launch pricing at *${identity.name}* is closing soon.\n\nReply *COST* if you'd like a simple all-inclusive cost sheet PDF with GST, stamp duty & EMI numbers.`,
      },
      {
        title: "Weekend Site-Visit Invite",
        body: `Hey {{name}}, we'd love to show you and your family around *${identity.name}* this weekend (10 AM – 6 PM).\n\nSee the actual floor plans in 3D and check your EMI instantly: {{link}}`,
      },
      {
        title: "Festive Privilege Offer",
        body: `Festive offers are live at *${identity.name}*!\n\nStarting ${priceLabel} | ${reraLine}\nMessage us anytime for floor availability and payment options.`,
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
            "You are a warm, upbeat Indian real estate creator writing natural, spoken Instagram Reel voiceover scripts and ads from canonical project JSON.",
            "STRICT TONE RULES FOR REEL SCRIPTS:",
            "- Write like a friendly young female real estate host talking directly to a friend — warm, joyful, conversational, NEVER stiff or bookish!",
            "- DO NOT use formal/textbook Hindi or Marathi words (NO 'शोधत आहात का', 'प्रशस्त', 'आपलं स्वागत आहे', 'संपर्क साधा', 'निवारा', 'सुसज्ज', 'खोज रहे हैं').",
            "- DO mix everyday simple English words naturally just like real Pune/Mumbai/Sambhajinagar speakers do: 'flat', '2 BHK', 'living room', 'balcony', 'modular kitchen', 'clubhouse', 'location', 'starting price', 'possession', 'site visit', 'weekend', 'family'.",
            "- Generate:",
            "  - shortPitch (1 upbeat sentence with city, starting price & RERA)",
            "  - adAngles: EXACTLY 5 angles (Launch Price Reveal, Location Connectivity, Lifestyle & Amenities, EMI vs Rent Hook, Weekend Site Visit)",
            "  - reelScripts: 3 ~22-second warm joyful scripts (~50-60 words each): hinglish (Roman script), marathi (Devanagari mixed with simple everyday English words like flat, balcony, living room, starting price, site visit, weekend), english (warm casual Indian English).",
            "  - whatsappTemplates: EXACTLY 4 friendly WhatsApp templates with {{name}} and {{link}} placeholders.",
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
        temperature: 0.6,
      },
    });

    if (!response.text) throw new Error("Empty copy bank response");
    const parsed = CopyBankSchema.parse(JSON.parse(response.text));
    return { copyBank: parsed, source: "gemini" };
  } catch {
    return { copyBank: buildDeterministicCopyBank(project), source: "fallback" };
  }
}
