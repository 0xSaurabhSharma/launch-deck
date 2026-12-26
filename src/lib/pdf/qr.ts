import QRCode from "qrcode";

export async function generateQrDataUrl(text: string, darkColor = "#0F172A"): Promise<string> {
  const safeText = text?.trim() || "https://maharera.maharashtra.gov.in";
  return QRCode.toDataURL(safeText, {
    width: 240,
    margin: 1,
    color: {
      dark: darkColor,
      light: "#FFFFFF",
    },
    errorCorrectionLevel: "M",
  });
}

export function getReraQrTarget(reraWebsite?: string, reraNumber?: string): string {
  const base = reraWebsite?.trim() || "https://maharera.maharashtra.gov.in";
  if (!reraNumber?.trim()) return base;
  if (base.includes(reraNumber.trim())) return base;
  const sep = base.includes("?") ? "&" : "?";
  return `${base}${sep}rera=${encodeURIComponent(reraNumber.trim())}`;
}
