import type { ProjectData, UnitTypeRow } from "@/types/project";

export interface CostSheetInput {
  unit: UnitTypeRow;
  pricingRules: ProjectData["pricingRules"];
  floor: number;
  downPaymentPct: number;
  interestRatePct: number;
  tenureYears: number;
}

export interface CostSheetBreakdown {
  areaSqFt: number;
  areaBasis: "Built-up" | "Carpet";
  baseRateSqFt: number;
  floor: number;
  baseCost: number;
  floorRiseCost: number;
  parkingCost: number;
  otherCharges: number;
  agreementValue: number;
  gstPct: number;
  gstAmount: number;
  stampDutyPct: number;
  stampDutyAmount: number;
  registrationFee: number;
  totalAllInclusive: number;
  totalLakhs: number;
  downPaymentPct: number;
  downPaymentAmount: number;
  loanAmount: number;
  interestRatePct: number;
  tenureYears: number;
  monthlyEmi: number;
  totalInterestPayable: number;
}

export function calculateMonthlyEmi(
  principal: number,
  annualRatePct: number,
  tenureYears: number
): number {
  if (principal <= 0 || tenureYears <= 0) return 0;
  const n = Math.round(tenureYears * 12);
  const r = annualRatePct / 100 / 12;
  if (r <= 0) return Math.round(principal / n);
  const factor = Math.pow(1 + r, n);
  return Math.round((principal * r * factor) / (factor - 1));
}

export function computeCostSheet(input: CostSheetInput): CostSheetBreakdown {
  const { unit, pricingRules } = input;
  const areaBasis: "Built-up" | "Carpet" =
    unit.builtup_sqft && unit.builtup_sqft > 0 ? "Built-up" : "Carpet";
  const areaSqFt =
    (areaBasis === "Built-up" ? unit.builtup_sqft : unit.carpet_sqft) || 1000;

  const fallbackRate =
    pricingRules.startingPriceLakhs > 0
      ? Math.round((pricingRules.startingPriceLakhs * 100000) / Math.max(600, areaSqFt))
      : 4800;
  const baseRateSqFt = unit.base_rate_sqft && unit.base_rate_sqft > 0 ? unit.base_rate_sqft : fallbackRate;

  const floor = Math.max(1, Math.min(40, Math.round(input.floor || 1)));
  const floorRiseRate = Math.max(0, Number(unit.floor_rise_rate ?? 25));
  const parkingCost = Math.max(0, Number(unit.parking_cost ?? 300000));
  const otherCharges = Math.max(0, Number(unit.other_charges ?? 150000));

  const baseCost = Math.round(areaSqFt * baseRateSqFt);
  const floorRiseCost = Math.round(Math.max(0, floor - 1) * areaSqFt * floorRiseRate);
  const agreementValue = baseCost + floorRiseCost + parkingCost + otherCharges;

  const gstPct = Math.max(0, pricingRules.gstPct ?? 5);
  const stampDutyPct = Math.max(0, pricingRules.stampDutyPct ?? 6);
  const registrationFee = Math.max(0, pricingRules.registrationFee ?? 30000);

  const gstAmount = Math.round(agreementValue * (gstPct / 100));
  const stampDutyAmount = Math.round(agreementValue * (stampDutyPct / 100));
  const totalAllInclusive = agreementValue + gstAmount + stampDutyAmount + registrationFee;

  const downPaymentPct = Math.max(10, Math.min(80, input.downPaymentPct ?? 20));
  const downPaymentAmount = Math.round(totalAllInclusive * (downPaymentPct / 100));
  const loanAmount = Math.max(0, totalAllInclusive - downPaymentAmount);

  const interestRatePct = Math.max(
    1,
    Math.min(18, input.interestRatePct || pricingRules.defaultInterestRatePct || 8.5)
  );
  const tenureYears = Math.max(
    1,
    Math.min(30, input.tenureYears || pricingRules.defaultTenureYears || 20)
  );

  const monthlyEmi = calculateMonthlyEmi(loanAmount, interestRatePct, tenureYears);
  const totalInterestPayable = Math.max(0, monthlyEmi * tenureYears * 12 - loanAmount);

  return {
    areaSqFt,
    areaBasis,
    baseRateSqFt,
    floor,
    baseCost,
    floorRiseCost,
    parkingCost,
    otherCharges,
    agreementValue,
    gstPct,
    gstAmount,
    stampDutyPct,
    stampDutyAmount,
    registrationFee,
    totalAllInclusive,
    totalLakhs: Math.round((totalAllInclusive / 100000) * 100) / 100,
    downPaymentPct,
    downPaymentAmount,
    loanAmount,
    interestRatePct,
    tenureYears,
    monthlyEmi,
    totalInterestPayable,
  };
}

export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) return `+91${digits.slice(1)}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  if (raw.trim().startsWith("+") && digits.length >= 10) return `+${digits}`;
  return digits.length >= 10 ? `+91${digits.slice(-10)}` : raw.trim();
}

export function toWhatsAppNumber(phone: string): string {
  return normalizeIndianPhone(phone).replace(/\D/g, "");
}
