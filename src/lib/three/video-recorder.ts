export type VideoAspectPreset = "16:9" | "9:16";

export interface RecorderSession {
  stopAndFinalize: () => Promise<Blob>;
  cancel: () => void;
}

function chooseMimeType(): string {
  const candidates = [
    "video/mp4;codecs=avc1.42E01E",
    "video/mp4",
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return "video/webm";
}

export function startCinemaRecorder(input: {
  sourceCanvas: HTMLCanvasElement;
  aspect: VideoAspectPreset;
  projectName: string;
  reraNumber?: string;
  priceLabel?: string;
}): RecorderSession {
  const targetW = input.aspect === "9:16" ? 720 : 1280;
  const targetH = input.aspect === "9:16" ? 1280 : 720;

  // Composite onto offscreen canvas for exact aspect crop + subtle luxury watermark
  const outCanvas = document.createElement("canvas");
  outCanvas.width = targetW;
  outCanvas.height = targetH;
  const ctx = outCanvas.getContext("2d")!;

  let rafId = 0;
  let active = true;

  const drawFrame = () => {
    if (!active) return;
    const src = input.sourceCanvas;
    const srcW = src.width || 1;
    const srcH = src.height || 1;
    const srcRatio = srcW / srcH;
    const dstRatio = targetW / targetH;

    let sx = 0;
    let sy = 0;
    let sw = srcW;
    let sh = srcH;
    if (srcRatio > dstRatio) {
      sw = srcH * dstRatio;
      sx = (srcW - sw) / 2;
    } else {
      sh = srcW / dstRatio;
      sy = (srcH - sh) / 2;
    }

    ctx.clearRect(0, 0, targetW, targetH);
    ctx.drawImage(src, sx, sy, sw, sh, 0, 0, targetW, targetH);

    // Subtle lower-third luxury scrim + title/RERA watermark
    const grad = ctx.createLinearGradient(0, targetH - 130, 0, targetH);
    grad.addColorStop(0, "rgba(15, 23, 42, 0)");
    grad.addColorStop(1, "rgba(15, 23, 42, 0.72)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, targetH - 130, targetW, 130);

    ctx.fillStyle = "#ffffff";
    ctx.font = input.aspect === "9:16" ? "bold 28px sans-serif" : "bold 24px sans-serif";
    ctx.fillText(input.projectName, 32, targetH - 52);

    const subParts = [
      input.priceLabel ? `Starting ${input.priceLabel}` : "",
      input.reraNumber ? `RERA: ${input.reraNumber}` : "",
    ].filter(Boolean);
    if (subParts.length > 0) {
      ctx.fillStyle = "rgba(251, 191, 36, 0.95)";
      ctx.font = input.aspect === "9:16" ? "600 18px sans-serif" : "600 15px sans-serif";
      ctx.fillText(subParts.join("  •  "), 32, targetH - 26);
    }

    rafId = requestAnimationFrame(drawFrame);
  };

  drawFrame();

  const stream = outCanvas.captureStream(30);
  const mimeType = chooseMimeType();
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: input.aspect === "9:16" ? 4_000_000 : 5_000_000,
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };
  recorder.start(200);

  return {
    stopAndFinalize: () =>
      new Promise<Blob>((resolve) => {
        active = false;
        cancelAnimationFrame(rafId);
        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          resolve(new Blob(chunks, { type: mimeType }));
        };
        if (recorder.state !== "inactive") {
          recorder.stop();
        } else {
          stream.getTracks().forEach((t) => t.stop());
          resolve(new Blob(chunks, { type: mimeType }));
        }
      }),
    cancel: () => {
      active = false;
      cancelAnimationFrame(rafId);
      if (recorder.state !== "inactive") recorder.stop();
      stream.getTracks().forEach((t) => t.stop());
    },
  };
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
