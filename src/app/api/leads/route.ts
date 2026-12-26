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

const LeadRequestSchema = z.object({
  projectId: z.string().uuid(),
  cpCode: z.string().trim().max(80).nullable().optional(),
  name: z.string().trim().min(1, "Name is required").max(120),
  phone: z.string().trim().min(7, "Valid phone number is required").max(25),
  email: z.string().trim().email().or(z.literal("")).nullable().optional(),
  interestedUnit: z.string().trim().max(120).nullable().optional(),
  estimatedBudgetLakhs: z.number().finite().positive().nullable().optional(),
  source: z.enum(["microsite_form", "emi_pdf_gate", "partner_link"]).default("microsite_form"),
});

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json();
    const parsed = LeadRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter a valid name and phone number.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const bundle = await getProjectBundle(input.projectId);
    if (!bundle) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const phone = normalizeIndianPhone(input.phone);
    if (phone.replace(/\D/g, "").length < 10) {
      return NextResponse.json({ error: "Please enter a valid 10-digit Indian phone number." }, { status: 400 });
    }

    const lead = await insertLead({
      project_id: input.projectId,
      cp_code: input.cpCode || null,
      name: input.name,
      phone,
      email: input.email || null,
      interested_unit: input.interestedUnit || null,
      estimated_budget_lakhs: input.estimatedBudgetLakhs ?? null,
      source: input.source,
      webhook_dispatched: false,
    });

    // Optional async dispatch to n8n / Sarvam AI voice callback webhook
    const webhookUrl = stripEnvComment(process.env.N8N_LEAD_WEBHOOK_URL);
    let webhookStatus: "dispatched" | "skipped" | "failed" = "skipped";

    if (webhookUrl) {
      try {
        const res = await fetch(webhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            project_name: bundle.project.name,
            project_slug: bundle.project.slug,
            lead_id: lead.id,
            lead_name: lead.name,
            phone: lead.phone,
            email: lead.email,
            interested_unit: lead.interested_unit,
            estimated_budget_lakhs: lead.estimated_budget_lakhs,
            cp_code: lead.cp_code,
            source: lead.source,
          }),
          signal: AbortSignal.timeout(6000),
        });
        if (res.ok) {
          webhookStatus = "dispatched";
          await markLeadWebhookDispatched(lead.id);
          lead.webhook_dispatched = true;
        } else {
          webhookStatus = "failed";
        }
      } catch {
        webhookStatus = "failed";
      }
    }

    return NextResponse.json({ lead, webhookStatus }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save lead" },
      { status: 500 }
    );
  }
}
