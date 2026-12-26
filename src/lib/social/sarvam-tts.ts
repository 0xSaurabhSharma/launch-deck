import { stripEnvComment } from "@/lib/utils";

export type ReelLanguage = "hinglish" | "marathi" | "english";

export interface SarvamTtsResult {
  buffer: Buffer | null;
  mimeType: string;
  extension: "wav" | "mp3";
  source: "sarvam" | "fallback";
  note: string;
  modelUsed?: string;
  speakerUsed?: string;
}

const LANGUAGE_CONFIG: Record<
  ReelLanguage,
  {
    languageCode: string;
    primarySpeaker: string;
    altSpeaker: string;
    v3FallbackSpeaker: string;
  }
> = {
  hinglish: {
    languageCode: "hi-IN",
    primarySpeaker: "aparna_hi_customer",
    altSpeaker: "aparna_en_edtech",
    v3FallbackSpeaker: "priya",
  },
  marathi: {
    languageCode: "mr-IN",
    primarySpeaker: "aparna_hi_customer",
    altSpeaker: "aparna_mr_customer",
    v3FallbackSpeaker: "priya",
  },
  english: {
    languageCode: "en-IN",
    primarySpeaker: "aparna_en_edtech",
    altSpeaker: "aparna_hi_customer",
    v3FallbackSpeaker: "priya",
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
  // Warm, joyful & energetic reel pacing
  const pace = Math.max(0.85, Math.min(1.3, input.pace ?? 1.04));

  const attempts: Array<{ model: string; speaker: string; body: Record<string, unknown> }> = [
    {
      model: "bulbul:v4-flash",
      speaker: cfg.primarySpeaker,
      body: {
        text: trimmed,
        language_code: cfg.languageCode,
        model: "bulbul:v4-flash",
        speaker: cfg.primarySpeaker,
        pace,
        temperature: 0.78,
        pitch: 0.08,
        loudness: 1.15,
        speech_sample_rate: 22050,
      },
    },
    {
      model: "bulbul:v4-flash",
      speaker: cfg.altSpeaker,
      body: {
        text: trimmed,
        language_code: cfg.languageCode,
        model: "bulbul:v4-flash",
        speaker: cfg.altSpeaker,
        pace,
        temperature: 0.78,
        pitch: 0.08,
        loudness: 1.15,
        speech_sample_rate: 22050,
      },
    },
    {
      model: "bulbul:v3",
      speaker: cfg.v3FallbackSpeaker,
      body: {
        text: trimmed,
        target_language_code: cfg.languageCode,
        language_code: cfg.languageCode,
        model: "bulbul:v3",
        speaker: cfg.v3FallbackSpeaker,
        pace,
        temperature: 0.75,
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
        note: `Generated warm ${input.language} voiceover via Sarvam ${attempt.model} (${attempt.speaker}).`,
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
