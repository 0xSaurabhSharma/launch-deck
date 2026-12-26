import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatLakhs(lakhs: number): string {
  if (!Number.isFinite(lakhs) || lakhs <= 0) return "On Request";
  if (lakhs >= 100) {
    return `₹${(lakhs / 100).toFixed(2).replace(/\.00$/, "")} Cr`;
  }
  return `₹${lakhs.toFixed(lakhs % 1 === 0 ? 0 : 1)} L`;
}

export function stripEnvComment(value: string | undefined): string {
  if (!value) return "";
  return value.split("#")[0]?.trim() ?? "";
}

export function polygonAreaSqM(polygon: Array<[number, number]>): number {
  if (polygon.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < polygon.length; i++) {
    const [x1, z1] = polygon[i];
    const [x2, z2] = polygon[(i + 1) % polygon.length];
    sum += x1 * z2 - x2 * z1;
  }
  return Math.abs(sum) / 2;
}

export function polygonCentroid(polygon: Array<[number, number]>): [number, number] {
  if (polygon.length === 0) return [0, 0];
  let sx = 0;
  let sz = 0;
  for (const [x, z] of polygon) {
    sx += x;
    sz += z;
  }
  return [
    Math.round((sx / polygon.length) * 100) / 100,
    Math.round((sz / polygon.length) * 100) / 100,
  ];
}

export function sqMToSqFt(areaSqM: number): number {
  return Math.round(areaSqM * 10.7639);
}

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}
