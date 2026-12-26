import React from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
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
    "Hey guys! Check out Emerald Heights on Beed Bypass — bright living room, wide balcony, modern kitchen, and a rooftop infinity pool starting at 54.5 lakhs!",
  highlights: [
    "62% Open Landscaped Podium",
    "Corner Cross-Ventilated Layouts",
    "Rooftop Infinity Pool & EV Bays",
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

  const hookEnd = Math.round(fps * 3.8);
  const ctaStart = durationInFrames - Math.round(fps * 5.2);
  const tourFrames = Math.max(1, ctaStart - hookEnd);

  const primary = props.brandPrimaryHex || "#0F172A";
  const accent = props.brandAccentHex || "#D97706";

  const hookSpring = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });
  const hookOpacity = interpolate(frame, [hookEnd - 16, hookEnd], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Multi-photo crossfade slideshow with gentle Ken Burns motion
  const photos = props.galleryUrls;
  const slideLen = photos.length > 0 ? durationInFrames / photos.length : durationInFrames;

  const captions = splitScriptCaptions(props.scriptText);
  const activeCaptionIdx = Math.min(
    captions.length - 1,
    Math.max(0, Math.floor(((frame - hookEnd) / tourFrames) * captions.length))
  );
  const activeCaption = captions[activeCaptionIdx] ?? "";

  const pills = [
    ...props.landmarks.slice(0, 2).map((l) => `${l.driveMins} mins → ${l.name}`),
    ...props.highlights.slice(0, 2),
  ];
  const pillSpan = Math.max(1, Math.floor(tourFrames / Math.max(1, pills.length)));
  const activePillIdx = Math.min(
    Math.max(0, pills.length - 1),
    Math.max(0, Math.floor(((frame - hookEnd) / tourFrames) * Math.max(1, pills.length)))
  );
  const pillSpring = spring({
    frame: Math.max(0, (frame - hookEnd) % pillSpan),
    fps,
    config: { damping: 16, stiffness: 110 },
  });

  const ctaSpring = spring({
    frame: Math.max(0, frame - ctaStart),
    fps,
    config: { damping: 14, stiffness: 100 },
  });
  const ctaOpacity = interpolate(frame, [ctaStart - 10, ctaStart + 10], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: primary,
        fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
        color: "#ffffff",
      }}
    >
      {/* Background: 3D Walkthrough Video OR vivid multi-photo Ken Burns property slideshow */}
      {props.backgroundVideoUrl ? (
        <OffthreadVideo
          src={props.backgroundVideoUrl}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
          muted
        />
      ) : photos.length > 0 ? (
        <AbsoluteFill style={{ overflow: "hidden" }}>
          {photos.map((url, idx) => {
            const start = idx * slideLen;
            const localFrame = frame - start;
            const fade = 18;
            const opacity =
              idx === 0
                ? interpolate(frame, [start + slideLen - fade, start + slideLen + fade], [1, 0], {
                    extrapolateLeft: "clamp",
                    extrapolateRight: "clamp",
                  })
                : idx === photos.length - 1
                  ? interpolate(frame, [start - fade, start + fade], [0, 1], {
                      extrapolateLeft: "clamp",
                      extrapolateRight: "clamp",
                    })
                  : interpolate(
                      frame,
                      [start - fade, start + fade, start + slideLen - fade, start + slideLen + fade],
                      [0, 1, 1, 0],
                      { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
                    );

            if (opacity <= 0.01) return null;
            const scale = interpolate(localFrame, [-fade, slideLen + fade], [1.02, 1.15], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            });
            const panX = interpolate(
              localFrame,
              [-fade, slideLen + fade],
              idx % 2 === 0 ? [18, -18] : [-18, 18],
              { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
            );

            return (
              <AbsoluteFill key={url} style={{ opacity }}>
                <Img
                  src={url}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    transform: `scale(${scale}) translateX(${panX}px)`,
                  }}
                />
              </AbsoluteFill>
            );
          })}
        </AbsoluteFill>
      ) : (
        <AbsoluteFill
          style={{
            background: `radial-gradient(circle at 30% 28%, ${accent}55 0%, transparent 45%), linear-gradient(160deg, ${primary} 0%, #090e1a 100%)`,
          }}
        />
      )}

      {/* Lighter cinematic scrim so property photos shine vividly! */}
      <AbsoluteFill
        style={{
          background:
            "linear-gradient(180deg, rgba(7,11,20,0.48) 0%, rgba(7,11,20,0.04) 28%, rgba(7,11,20,0.08) 60%, rgba(7,11,20,0.78) 100%)",
        }}
      />

      {props.audioUrl ? <Audio src={props.audioUrl} volume={1} /> : null}

      {/* Top Brand Pill */}
      <div
        style={{
          position: "absolute",
          top: 56,
          left: 52,
          right: 52,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div
          style={{
            backgroundColor: "rgba(15,23,42,0.72)",
            border: "1px solid rgba(255,255,255,0.28)",
            padding: "12px 24px",
            borderRadius: 999,
            fontSize: 22,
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
              height: 60,
              maxWidth: 150,
              objectFit: "contain",
              background: "#fff",
              borderRadius: 12,
              padding: 6,
            }}
          />
        ) : null}
      </div>

      {/* Scene 1: Hook */}
      {frame < hookEnd && (
        <AbsoluteFill
          style={{
            justifyContent: "flex-end",
            alignItems: "center",
            padding: "0 60px 230px",
            textAlign: "center",
            opacity: hookOpacity,
            transform: `translateY(${interpolate(hookSpring, [0, 1], [50, 0])}px)`,
          }}
        >
          <div
            style={{
              backgroundColor: accent,
              color: "#0b0f17",
              fontSize: 28,
              fontWeight: 900,
              letterSpacing: "0.16em",
              textTransform: "uppercase",
              padding: "13px 32px",
              borderRadius: 999,
              marginBottom: 22,
              boxShadow: "0 12px 28px rgba(0,0,0,0.35)",
            }}
          >
            Starting {props.startingPriceLabel}
          </div>
          <div
            style={{
              fontFamily: "Georgia, serif",
              fontSize: 92,
              fontWeight: 700,
              lineHeight: 1.03,
              textShadow: "0 12px 36px rgba(0,0,0,0.65)",
            }}
          >
            {props.projectName}
          </div>
          <div
            style={{
              marginTop: 14,
              fontSize: 32,
              color: "#fde68a",
              fontWeight: 700,
              textShadow: "0 4px 16px rgba(0,0,0,0.65)",
            }}
          >
            {props.localityCity}
          </div>
        </AbsoluteFill>
      )}

      {/* Scene 2: Highlights & Timed Kinetic Captions */}
      {frame >= hookEnd && frame < ctaStart && (
        <>
          {pills[activePillIdx] && (
            <div
              style={{
                position: "absolute",
                top: 158,
                left: 52,
                transform: `translateX(${interpolate(pillSpring, [0, 1], [-36, 0])}px)`,
                opacity: pillSpring,
                backgroundColor: accent,
                color: "#0b0f17",
                fontWeight: 800,
                fontSize: 26,
                padding: "14px 28px",
                borderRadius: 18,
                boxShadow: "0 14px 32px rgba(0,0,0,0.38)",
                maxWidth: 880,
              }}
            >
              {pills[activePillIdx]}
            </div>
          )}

          <div
            style={{
              position: "absolute",
              bottom: 165,
              left: 48,
              right: 48,
              backgroundColor: "rgba(9,14,26,0.74)",
              border: `2px solid ${accent}aa`,
              borderRadius: 24,
              padding: "24px 32px",
              textAlign: "center",
              boxShadow: "0 18px 42px rgba(0,0,0,0.42)",
            }}
          >
            <p
              style={{
                fontSize: 34,
                lineHeight: 1.3,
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

      {/* Scene 3: CTA End Card over translucent backdrop */}
      {frame >= ctaStart - 10 && (
        <AbsoluteFill
          style={{
            backgroundColor: "rgba(7,11,20,0.72)",
            justifyContent: "center",
            alignItems: "center",
            padding: "0 68px",
            textAlign: "center",
            opacity: ctaOpacity,
          }}
        >
          <div
            style={{
              transform: `scale(${interpolate(ctaSpring, [0, 1], [0.92, 1])})`,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 22,
            }}
          >
            <div
              style={{
                fontSize: 24,
                letterSpacing: "0.2em",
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
                fontSize: 84,
                fontWeight: 700,
                lineHeight: 1.05,
              }}
            >
              {props.projectName}
            </div>
            <div style={{ fontSize: 32, color: "#f1f5f9" }}>
              Starting <strong style={{ color: accent }}>{props.startingPriceLabel}</strong> · {props.possessionDate}
            </div>
            <div
              style={{
                marginTop: 14,
                backgroundColor: accent,
                color: "#0b0f17",
                padding: "22px 48px",
                borderRadius: 999,
                fontSize: 36,
                fontWeight: 900,
                boxShadow: "0 18px 45px rgba(0,0,0,0.45)",
              }}
            >
              Book Site Visit · {props.phone}
            </div>
          </div>
        </AbsoluteFill>
      )}

      {/* Mandatory RERA Footer */}
      <div
        style={{
          position: "absolute",
          bottom: 52,
          left: 52,
          right: 52,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          borderTop: "1px solid rgba(255,255,255,0.28)",
          paddingTop: 16,
          fontSize: 21,
          color: "#f1f5f9",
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
