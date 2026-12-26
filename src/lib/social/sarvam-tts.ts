import { stripEnvComment } from "@/lib/utils";

export type ReelLanguage = "hinglish" | "marathi" | "english";

export interface SarvamVoicePreset {
  id: string;
  label: string;
  gender: "Female" | "Male";
  model: "bulbul:v4-flash" | "bulbul:v3";
  speaker: string;
  languageCode: string;
}

/**
 * Verified directly against Sarvam AI's live bulbul:v4-flash catalog (263 voices).
 * ALL "aparna" voices in bulbul:v4-flash are:
 *   aparna_en_companion, aparna_en_edtech, aparna_hi_customer, aparna_hi_kyc
 * Native Marathi female options in bulbul:v4-flash:
 *   ishita_mr_conversational, rupali_mr_stories, ritu_mr_narration, neha_mr_narration
 */
export const SARVAM_VOICE_PRESETS: Record<string, SarvamVoicePreset> = {
  aparna_hi_customer: {
    id: "aparna_hi_customer",
    label: "Aparna · Warm Female (Hindi/Hinglish/Marathi)",
    gender: "Female",
    model: "bulbul:v4-flash",
    speaker: "aparna_hi_customer",
    languageCode: "hi-IN",
  },
  aparna_en_companion: {
    id: "aparna_en_companion",
    label: "Aparna · Joyful Female (Indian English)",
    gender: "Female",
    model: "bulbul:v4-flash",
    speaker: "aparna_en_companion",
    languageCode: "en-IN",
  },
  ishita_mr_conversational: {
    id: "ishita_mr_conversational",
    label: "Ishita · Friendly Female (Conversational Marathi)",
    gender: "Female",
    model: "bulbul:v4-flash",
    speaker: "ishita_mr_conversational",
    languageCode: "mr-IN",
  },
  aparna_en_edtech: {
    id: "aparna_en_edtech",
    label: "Aparna · Clear Female (English)",
    gender: "Female",
    model: "bulbul:v4-flash",
    speaker: "aparna_en_edtech",
    languageCode: "en-IN",
  },
};

export interface SarvamTtsResult {
  buffer: Buffer | null;
  mimeType: string;
  extension: "wav" | "mp3";
  source: "sarvam" | "fallback";
  note: string;
  modelUsed?: string;
  speakerUsed?: string;
}

function defaultPresetForLanguage(language: ReelLanguage): SarvamVoicePreset {
  if (language === "english") return SARVAM_VOICE_PRESETS.aparna_en_companion;
  return SARVAM_VOICE_PRESETS.aparna_hi_customer;
}

export async function generateSarvamVoiceover(input: {
  text: string;
  language: ReelLanguage;
  voicePresetId?: string;
  pace?: number;
}): Promise<SarvamTtsResult> {
  const apiKey = stripEnvComment(process.env.SARVAM_API_KEY);
  if (!apiKey) {
    return {
      buffer: null,
      mimeType: "audio/wav",
      extension: "wav",
      source: "fallback",
      note: "SARVAM_API_KEY not configured — Reel will preview cleanly without generated voiceover.",
    };
  }

  const trimmed = input.text.trim().slice(0, 2400);
  if (!trimmed) {
    return {
      buffer: null,
      mimeType: "audio/wav",
      extension: "wav",
      source: "fallback",
      note: "Script text is empty.",
    };
  }

  const primary =
    (input.voicePresetId && SARVAM_VOICE_PRESETS[input.voicePresetId]) ||
    defaultPresetForLanguage(input.language);

  const langCode =
    input.language === "marathi"
      ? primary.speaker.includes("_mr_")
        ? "mr-IN"
        : primary.languageCode // aparna_hi_customer expects hi-IN to stay faithful to Aparna persona
      : input.language === "english"
        ? primary.speaker.includes("_en_")
          ? "en-IN"
          : primary.languageCode
        : primary.languageCode;

  const pace = Math.max(0.88, Math.min(1.28, input.pace ?? 1.04));

  const attempts: Array<{ model: string; speaker: string; languageCode: string }> = [
    { model: primary.model, speaker: primary.speaker, languageCode: langCode },
    {
      model: "bulbul:v4-flash",
      speaker: "aparna_hi_customer",
      languageCode: "hi-IN",
    },
    {
      model: "bulbul:v4-flash",
      speaker: "ishita_mr_conversational",
      languageCode: "mr-IN",
    },
  ];

  let lastError = "Unknown Sarvam API error";

  for (const attempt of attempts) {
    try {
      const res = await fetch("https://api.sarvam.ai/text-to-speech", {
        method: "POST",
        headers: {
          "api-subscription-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text: trimmed,
          language_code: attempt.languageCode,
          model: attempt.model,
          speaker: attempt.speaker,
          pace,
          temperature: 0.78,
          pitch: 0.08,
          loudness: 1.15,
          speech_sample_rate: 22050,
        }),
        signal: AbortSignal.timeout(25000),
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        lastError = `${attempt.model}/${attempt.speaker} HTTP ${res.status}: ${errBody.slice(0, 180)}`;
        continue;
      }

      const json = (await res.json()) as { audios?: string[] };
      const b64 = json.audios?.[0];
      if (!b64) {
        lastError = `${attempt.model}/${attempt.speaker} returned empty audio array.`;
        continue;
      }

      return {
        buffer: Buffer.from(b64, "base64"),
        mimeType: "audio/wav",
        extension: "wav",
        source: "sarvam",
        modelUsed: attempt.model,
        speakerUsed: attempt.speaker,
        note: `Generated female ${input.language} voiceover via ${attempt.model} (${attempt.speaker}).`,
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  return {
    buffer: null,
    mimeType: "audio/wav",
    extension: "wav",
    source: "fallback",
    note: `Sarvam TTS unavailable (${lastError}) — continuing with silent Reel preview.`,
  };
}
