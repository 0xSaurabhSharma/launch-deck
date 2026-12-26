import { stripEnvComment } from "@/lib/utils";

export type ReelLanguage = "hinglish" | "marathi" | "english";

export interface SarvamTtsResult {
  buffer: Buffer | null;
  mimeType: string;
  extension: "wav" | "mp3";
  source: "sarvam" | "fallback";
  note: string;
  modelUsed?: string;
}

const LANGUAGE_CONFIG: Record<
  ReelLanguage,
  { languageCode: string; speakerV3: string; speakerV4: string }
> = {
  hinglish: {
    languageCode: "hi-IN",
    speakerV3: "shubh",
    speakerV4: "shubh_enhi_ads",
  },
  marathi: {
    languageCode: "mr-IN",
    speakerV3: "shubh",
    speakerV4: "shubh_enhi_ads",
  },
  english: {
    languageCode: "en-IN",
    speakerV3: "shubh",
    speakerV4: "simran_en_customer",
  },
};

export async function generateSarvamVoiceover(input: {
  text: string;
  language: ReelLanguage;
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

  const cfg = LANGUAGE_CONFIG[input.language];
  const pace = Math.max(0.75, Math.min(1.4, input.pace ?? 1.02));

  // Try bulbul:v3 first for reliable Marathi/Hindi/English Indian voices, fallback to v4-flash if needed
  const attempts: Array<{ model: string; body: Record<string, unknown> }> = [
    {
      model: "bulbul:v3",
      body: {
        text: trimmed,
        target_language_code: cfg.languageCode,
        language_code: cfg.languageCode,
        model: "bulbul:v3",
        speaker: cfg.speakerV3,
        pace,
        speech_sample_rate: 22050,
      },
    },
    {
      model: "bulbul:v4-flash",
      body: {
        text: trimmed,
        language_code: cfg.languageCode,
        model: "bulbul:v4-flash",
        speaker: cfg.speakerV4,
        pace,
        speech_sample_rate: 22050,
      },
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
        body: JSON.stringify(attempt.body),
        signal: AbortSignal.timeout(25000),
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        lastError = `${attempt.model} HTTP ${res.status}: ${errBody.slice(0, 180)}`;
        continue;
      }

      const json = (await res.json()) as { audios?: string[] };
      const b64 = json.audios?.[0];
      if (!b64) {
        lastError = `${attempt.model} returned empty audio array.`;
        continue;
      }

      return {
        buffer: Buffer.from(b64, "base64"),
        mimeType: "audio/wav",
        extension: "wav",
        source: "sarvam",
        modelUsed: attempt.model,
        note: `Generated ${input.language} voiceover via Sarvam ${attempt.model}.`,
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
