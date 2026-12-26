import React from "react";
import {
  AbsoluteFill,
  Audio,
  interpolate,
  OffthreadVideo,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

export interface PropertyReelProps {
  projectName: string;
  builderName: string;
  localityCity: string;
  startingPriceLabel: string;
  possessionDate: string;
  reraNumber: string;
  phone: string;
  bhkSummary: string;
  brandPrimaryHex: string;
  brandAccentHex: string;
  logoUrl?: string;
  backgroundVideoUrl?: string;
  galleryUrls: string[];
  scriptText: string;
  highlights: string[];
  landmarks: Array<{ name: string; driveMins: number }>;
  audioUrl?: string;
}

export const DEFAULT_REEL_PROPS: PropertyReelProps = {
  projectName: "Emerald Heights",
  builderName: "Sahyadri Realty Group",
  localityCity: "Beed Bypass, Chhatrapati Sambhajinagar",
  startingPriceLabel: "₹54.5 L",
  possessionDate: "December 2027",
  reraNumber: "P51500054821",
  phone: "+919822014500",
  bhkSummary: "2 & 3 BHK",
  brandPrimaryHex: "#0F172A",
  brandAccentHex: "#D97706",
  galleryUrls: [],
  scriptText:
    "Discover Emerald Heights on Beed Bypass — spacious 2 & 3 BHK homes with rooftop club amenities. Starting ₹54.5 L. Book your site visit today!",
  highlights: [
    "62% Open Landscaped Podium",
    "Corner Cross-Ventilated Layouts",
    "Rooftop Infinity Deck & EV Bays",
  ],
  landmarks: [
    { name: "Delhi Public School", driveMins: 6 },
    { name: "MGM Hospital", driveMins: 11 },
    { name: "Samruddhi Mahamarg", driveMins: 19 },
  ],
};

function splitScriptCaptions(script: string): string[] {
  const sentences = script
    .split(/[.!?।]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 4);
  if (sentences.length >= 3) return sentences.slice(0, 6);
  const words = script.trim().split(/\s+/);
  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += 8) {
    chunks.push(words.slice(i, i + 8).join(" "));
  }
  return chunks.length > 0 ? chunks : [script];
}

export const PropertyReel: React.FC<PropertyReelProps> = (props) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const hookEnd = Math.round(fps * 4);
  const ctaStart = durationInFrames - Math.round(fps * 6);
  const tourFrames = Math.max(1, ctaStart - hookEnd);

  const primary = props.brandPrimaryHex || "#0F172A";
  const accent = props.brandAccentHex || "#D97706";

  // Hook animations
  const hookSpring = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });
  const hookOpacity = interpolate(frame, [hookEnd - 18, hookEnd], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Ken Burns fallback zoom/pan
  const bgScale = interpolate(frame, [0, durationInFrames], [1.0, 1.14], {
    extrapolateRight: "clamp",
  });
  const bgPanX = interpolate(frame, [0, durationInFrames], [0, -28], {
    extrapolateRight: "clamp",
  });

  // Timed captions across Tour scene
  const captions = splitScriptCaptions(props.scriptText);
  const activeCaptionIdx = Math.min(
    captions.length - 1,
    Math.max(0, Math.floor(((frame - hookEnd) / tourFrames) * captions.length))
  );
  const activeCaption = captions[activeCaptionIdx] ?? "";

  // Floating highlight / landmark pills
  const pills = [
    ...props.landmarks.slice(0, 2).map((l) => `${l.driveMins} mins → ${l.name}`),
    ...props.highlights.slice(0, 2),
  ];
  const activePillIdx = Math.min(
    Math.max(0, pills.length - 1),
    Math.max(0, Math.floor(((frame - hookEnd) / tourFrames) * Math.max(1, pills.length)))
  );
  const pillSpring = spring({
    frame: Math.max(0, (frame - hookEnd) % Math.max(1, Math.floor(tourFrames / Math.max(1, pills.length)))),
    fps,
    config: { damping: 16, stiffness: 110 },
  });

  // CTA end card animation
  const ctaSpring = spring({
    frame: Math.max(0, frame - ctaStart),
    fps,
    config: { damping: 14, stiffness: 100 },
  });
  const ctaOpacity = interpolate(frame, [ctaStart - 10, ctaStart + 10], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const activePhoto =
    props.galleryUrls.length > 0
      ? props.galleryUrls[
          Math.floor((frame / Math.max(1, durationInFrames)) * props.galleryUrls.length) %
            props.galleryUrls.length
        ]
      : null;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: primary,
        fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
        color: "#ffffff",
      }}
    >
      {/* Background Video OR Animated Ken Burns Fallback */}
      {props.backgroundVideoUrl ? (
        <OffthreadVideo
          src={props.backgroundVideoUrl}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
          muted
        />
      ) : activePhoto ? (
        <AbsoluteFill style={{ overflow: "hidden" }}>
          <img
            src={activePhoto}
            alt=""
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              transform: `scale(${bgScale}) translateX(${bgPanX}px)`,
            }}
          />
        </AbsoluteFill>
      ) : (
        <AbsoluteFill
          style={{
            background: `radial-gradient(circle at ${25 + Math.sin(frame / 45) * 15}% ${30 + Math.cos(frame / 55) * 12}%, ${accent}55 0%, transparent 45%), linear-gradient(160deg, ${primary} 0%, #090e1a 55%, #111827 100%)`,
            transform: `scale(${bgScale})`,
          }}
        >
          {/* Subtle architectural blueprint grid */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              backgroundImage:
                "linear-gradient(to right, rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.05) 1px, transparent 1px)",
              backgroundSize: "72px 72px",
            }}
          />
        </AbsoluteFill>
      )}

      {/* Luxury dark readability scrim */}
      <AbsoluteFill
        style={{
          background:
            "linear-gradient(180deg, rgba(7,11,20,0.68) 0%, rgba(7,11,20,0.18) 38%, rgba(7,11,20,0.28) 62%, rgba(7,11,20,0.88) 100%)",
        }}
      />

      {/* Optional Sarvam TTS voiceover audio */}
      {props.audioUrl ? <Audio src={props.audioUrl} volume={1} /> : null}

      {/* Persistent Top Brand Header */}
      <div
        style={{
          position: "absolute",
          top: 64,
          left: 56,
          right: 56,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div
          style={{
            backgroundColor: "rgba(15,23,42,0.7)",
            border: "1px solid rgba(255,255,255,0.22)",
            padding: "12px 24px",
            borderRadius: 999,
            fontSize: 24,
            fontWeight: 800,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
          }}
        >
          {props.bhkSummary} · {props.projectName}
        </div>
        {props.logoUrl ? (
          <img
            src={props.logoUrl}
            alt=""
            style={{
              height: 64,
              maxWidth: 160,
              objectFit: "contain",
              background: "#fff",
              borderRadius: 14,
              padding: 6,
            }}
          />
        ) : null}
      </div>

      {/* Scene 1: 0–4s Hook Reveal */}
      {frame < hookEnd && (
        <AbsoluteFill
          style={{
            justifyContent: "center",
            alignItems: "center",
            padding: "0 68px",
            textAlign: "center",
            opacity: hookOpacity,
            transform: `translateY(${interpolate(hookSpring, [0, 1], [60, 0])}px) scale(${interpolate(hookSpring, [0, 1], [0.92, 1])})`,
          }}
        >
          <div
            style={{
              backgroundColor: accent,
              color: "#0b0f17",
              fontSize: 28,
              fontWeight: 800,
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              padding: "14px 34px",
              borderRadius: 999,
              marginBottom: 28,
            }}
          >
            Starting {props.startingPriceLabel}
          </div>
          <div
            style={{
              fontFamily: "Georgia, serif",
              fontSize: 96,
              fontWeight: 700,
              lineHeight: 1.04,
              textShadow: "0 14px 40px rgba(0,0,0,0.45)",
            }}
          >
            {props.projectName}
          </div>
          <div
            style={{
              marginTop: 22,
              fontSize: 34,
              color: "#fde68a",
              fontWeight: 600,
            }}
          >
            {props.localityCity}
          </div>
        </AbsoluteFill>
      )}

      {/* Scene 2: 4–19s Tour Highlights & Kinetic Captions */}
      {frame >= hookEnd && frame < ctaStart && (
        <>
          {pills[activePillIdx] && (
            <div
              style={{
                position: "absolute",
                top: 190,
                left: 56,
                transform: `translateX(${interpolate(pillSpring, [0, 1], [-40, 0])}px)`,
                opacity: pillSpring,
                backgroundColor: accent,
                color: "#0b0f17",
                fontWeight: 800,
                fontSize: 28,
                padding: "16px 30px",
                borderRadius: 20,
                boxShadow: "0 16px 40px rgba(0,0,0,0.35)",
                maxWidth: 880,
              }}
            >
              {pills[activePillIdx]}
            </div>
          )}

          <div
            style={{
              position: "absolute",
              bottom: 185,
              left: 56,
              right: 56,
              backgroundColor: "rgba(9,14,26,0.8)",
              border: `2px solid ${accent}88`,
              borderRadius: 28,
              padding: "30px 36px",
              textAlign: "center",
              boxShadow: "0 20px 50px rgba(0,0,0,0.5)",
            }}
          >
            <p
              style={{
                fontSize: 36,
                lineHeight: 1.32,
                fontWeight: 700,
                color: "#ffffff",
                margin: 0,
              }}
            >
              {activeCaption}
            </p>
          </div>
        </>
      )}

      {/* Scene 3: Final 6s CTA End Card */}
      {frame >= ctaStart - 10 && (
        <AbsoluteFill
          style={{
            backgroundColor: "rgba(7,11,20,0.84)",
            justifyContent: "center",
            alignItems: "center",
            padding: "0 72px",
            textAlign: "center",
            opacity: ctaOpacity,
          }}
        >
          <div
            style={{
              transform: `scale(${interpolate(ctaSpring, [0, 1], [0.9, 1])})`,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 24,
            }}
          >
            <div
              style={{
                fontSize: 24,
                letterSpacing: "0.22em",
                textTransform: "uppercase",
                color: accent,
                fontWeight: 800,
              }}
            >
              {props.builderName}
            </div>
            <div
              style={{
                fontFamily: "Georgia, serif",
                fontSize: 88,
                fontWeight: 700,
                lineHeight: 1.05,
              }}
            >
              {props.projectName}
            </div>
            <div style={{ fontSize: 34, color: "#dbe4ef" }}>
              Starting <strong style={{ color: accent }}>{props.startingPriceLabel}</strong> · Possession {props.possessionDate}
            </div>
            <div
              style={{
                marginTop: 18,
                backgroundColor: accent,
                color: "#0b0f17",
                padding: "24px 54px",
                borderRadius: 999,
                fontSize: 38,
                fontWeight: 900,
                boxShadow: "0 18px 45px rgba(0,0,0,0.45)",
              }}
            >
              Book Site Visit · {props.phone}
            </div>
          </div>
        </AbsoluteFill>
      )}

      {/* Mandatory RERA Footer Bar */}
      <div
        style={{
          position: "absolute",
          bottom: 58,
          left: 56,
          right: 56,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          borderTop: "1px solid rgba(255,255,255,0.24)",
          paddingTop: 18,
          fontSize: 22,
          color: "#cbd5e1",
        }}
      >
        <span>{props.builderName || props.projectName}</span>
        <span style={{ fontFamily: "ui-monospace, monospace", color: "#fde68a", fontWeight: 700 }}>
          {props.reraNumber ? `MahaRERA: ${props.reraNumber}` : props.localityCity}
        </span>
      </div>
    </AbsoluteFill>
  );
};
