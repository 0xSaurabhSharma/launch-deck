import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getProjectBundle,
  insertLead,
  markLeadWebhookDispatched,
} from "@/lib/db";
import { normalizeIndianPhone } from "@/lib/pricing";
import { stripEnvComment } from "@/lib/utils";

export const runtime = "nodejs";

const DEFAULT_N8N_LEAD_WEBHOOK =
  "https://skynet-100.app.n8n.cloud/webhook/lead-intake";

const LeadRequestSchema = z.object({
  projectId: z.string().uuid(),
  cpCode: z.string().trim().max(80).nullable().optional(),
  // Support both exact Pascal/Title keys and camel/snake keys
  name: z.string().trim().min(1, "Name is required").max(120).optional(),
  Name: z.string().trim().min(1, "Name is required").max(120).optional(),
  phone: z.string().trim().min(7, "Valid phone number is required").max(25).optional(),
  Phone: z.string().trim().min(7, "Valid phone number is required").max(25).optional(),
  email: z.string().trim().email("Enter a valid email address.").or(z.literal("")).nullable().optional(),
  Email: z.string().trim().email("Enter a valid email address.").or(z.literal("")).nullable().optional(),
  initial_interest: z.string().trim().max(160).nullable().optional(),
  Initial_Interest: z.string().trim().max(160).nullable().optional(),
  interestedUnit: z.string().trim().max(160).nullable().optional(),
  estimatedBudgetLakhs: z.number().finite().positive().nullable().optional(),
  propertyId: z.string().trim().max(80).nullable().optional(),
  mvpSource: z.string().trim().max(80).optional(),
  source: z
    .enum(["microsite_form", "emi_pdf_gate", "partner_link"])
    .default("microsite_form"),
});

interface N8nLeadResponse {
  ok?: boolean;
  status?: string;
  error?: string;
  attempt_id?: string | number;
  row_number?: number;
  property_name?: string;
  message?: string;
}

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json();
    const parsed = LeadRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: "validation_error",
          message: "Please enter a valid name, phone number, and email.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const rawName = (input.Name ?? input.name ?? "").trim();
    const rawPhone = (input.Phone ?? input.phone ?? "").trim();
    const rawEmail = (input.Email ?? input.email ?? "") || "";
    const initialInterest = (
      input.Initial_Interest ??
      input.initial_interest ??
      input.interestedUnit ??
      ""
    ).trim();

    if (!rawName || rawPhone.replace(/\D/g, "").length < 10) {
      return NextResponse.json(
        {
          ok: false,
          error: "validation_error",
          message: "Please enter your name and a valid 10-digit Indian phone number.",
        },
        { status: 400 }
      );
    }

    const bundle = await getProjectBundle(input.projectId);
    if (!bundle) {
      return NextResponse.json(
        { ok: false, error: "validation_error", message: "Project not found." },
        { status: 404 }
      );
    }

    const phone = normalizeIndianPhone(rawPhone);
    const propertyId = (
      input.propertyId ||
      bundle.project.project_data.identity.propId ||
      bundle.project.slug
    ).trim();
    const propertyName =
      bundle.project.project_data.identity.name || bundle.project.name;
    const resolvedInterest =
      initialInterest ||
      bundle.unitTypes[0]?.label ||
      "Site Visit Inquiry";

    // Persist lead locally in Supabase first so no inquiry is ever lost
    const lead = await insertLead({
      project_id: input.projectId,
      cp_code: input.cpCode || null,
      name: rawName,
      phone,
      email: rawEmail || null,
      interested_unit: resolvedInterest,
      estimated_budget_lakhs: input.estimatedBudgetLakhs ?? null,
      source: input.source,
      webhook_dispatched: false,
    });

    const webhookUrl =
      stripEnvComment(process.env.N8N_LEAD_WEBHOOK_URL) || DEFAULT_N8N_LEAD_WEBHOOK;

    let webhookRes: Response;
    let webhookData: N8nLeadResponse = {};
    try {
      webhookRes = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: rawName,
          phone,
          email: rawEmail,
          mvp_source: input.mvpSource || "Single Property MVP",
          property_id: propertyId,
          property_name: propertyName,
          initial_interest: resolvedInterest,
        }),
        signal: AbortSignal.timeout(20000),
      });

      const text = await webhookRes.text();
      if (text) {
        try {
          webhookData = JSON.parse(text) as N8nLeadResponse;
        } catch {
          webhookData = { message: text.slice(0, 200) };
        }
      }
    } catch (err) {
      return NextResponse.json(
        {
          ok: false,
          error: "call_failed",
          message:
            err instanceof Error
              ? `Could not reach calling service: ${err.message}`
              : "Could not reach calling service.",
          lead,
          webhookStatus: "failed",
        },
        { status: 502 }
      );
    }

    if (webhookRes.ok && webhookData.ok !== false) {
      await markLeadWebhookDispatched(lead.id);
      lead.webhook_dispatched = true;
      return NextResponse.json(
        {
          ok: true,
          status: webhookData.status || "calling",
          attempt_id: webhookData.attempt_id,
          row_number: webhookData.row_number,
          property_name: webhookData.property_name || propertyName,
          message: webhookData.message || "Radhika is calling you now!",
          lead,
          webhookStatus: "dispatched",
        },
        { status: 200 }
      );
    }

    // Pass through 400 validation_error, 429 duplicate_call, 502 call_failed cleanly
    const statusCode =
      webhookRes.status === 400 ||
      webhookRes.status === 429 ||
      webhookRes.status === 502
        ? webhookRes.status
        : 502;
    const fallbackError =
      statusCode === 400
        ? "validation_error"
        : statusCode === 429
          ? "duplicate_call"
          : "call_failed";
    const fallbackMessage =
      statusCode === 429
        ? "A call to this number was already triggered recently. Please wait before trying again."
        : statusCode === 400
          ? "Please check your details and try again."
          : "Could not place the call right now. Your inquiry has been saved.";

    return NextResponse.json(
      {
        ok: false,
        error: webhookData.error || fallbackError,
        message: webhookData.message || fallbackMessage,
        lead,
        webhookStatus: "failed",
      },
      { status: statusCode }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: "call_failed",
        message: err instanceof Error ? err.message : "Failed to save lead.",
      },
      { status: 500 }
    );
  }
}
