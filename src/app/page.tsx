import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Layers,
  MapPin,
  Plus,
  Sparkles,
  Users,
} from "lucide-react";
import { SeedDemoButton } from "@/components/studio/SeedDemoButton";
import { listProjects } from "@/lib/db";
import { formatLakhs, formatRelativeDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let projects: Awaited<ReturnType<typeof listProjects>> = [];
  let dbError: string | null = null;

  try {
    projects = await listProjects();
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Database connection error";
  }

  return (
    <div className="min-h-screen studio-grid-bg">
      {/* Header */}
      <header className="border-b border-border bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-amber-400">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <span className="font-display text-xl font-bold tracking-tight text-slate-900">
                ReLaunch Deck
              </span>
              <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800">
                MVP Studio
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/studio/new"
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-800"
            >
              <Plus className="h-4 w-4 text-amber-400" />
              Launch New Project
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 space-y-10">
        {/* Hero */}
        <section className="relative overflow-hidden rounded-3xl border border-slate-200 bg-slate-900 px-6 py-10 text-white shadow-lg sm:px-10 sm:py-12">
          <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-amber-500/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 left-1/3 h-64 w-64 rounded-full bg-emerald-500/15 blur-3xl" />

          <div className="relative max-w-2xl space-y-4">
            <p className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              Real Estate Project Launcher Kit
            </p>
            <h1 className="font-display text-4xl font-semibold leading-tight sm:text-5xl">
              One raw dump. Complete 3D, microsite &amp; campaign kit.
            </h1>
            <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
              Drop a brochure PDF, floor plan image, Google Maps link, and a 2-minute voice note in Marathi, Hindi, or English. Verify in 2 minutes, then launch everything from one canonical JSON record.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/studio/new"
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-400"
              >
                <Plus className="h-4 w-4" />
                Launch New Project
              </Link>
              <SeedDemoButton
                variant="secondary"
                label="Load Sample Project (Emerald Heights)"
              />
            </div>
          </div>
        </section>

        {dbError && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-900">
            <strong>Database error:</strong> {dbError}
          </div>
        )}

        {/* Projects Grid */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900">
                Your Projects
              </h2>
              <p className="text-xs text-slate-500">
                {projects.length === 0
                  ? "No projects yet — load Emerald Heights or dump a new project above."
                  : `${projects.length} project${projects.length === 1 ? "" : "s"} in Supabase`}
              </p>
            </div>
          </div>

          {projects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/80 p-10 text-center space-y-4">
              <Building2 className="mx-auto h-9 w-9 text-slate-400" />
              <div>
                <h3 className="text-sm font-bold text-slate-800">
                  Ready for your first launch
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Click &ldquo;Load Sample Project (Emerald Heights)&rdquo; to seed a rich Chhatrapati Sambhajinagar 2 &amp; 3 BHK demo project in under 2 seconds.
                </p>
              </div>
              <SeedDemoButton variant="primary" />
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {projects.map((p) => {
                const d = p.project_data;
                return (
                  <Link
                    key={p.id}
                    href={`/studio/${p.id}`}
                    className="group flex flex-col rounded-2xl border border-border bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-amber-400 hover:shadow-md"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                          p.status === "ready"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {p.status === "ready" ? "Ready" : "Review Needed"}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-400">
                        {formatRelativeDate(p.updated_at)}
                      </span>
                    </div>

                    <h3 className="mt-3 font-display text-2xl font-bold text-slate-900 group-hover:text-amber-700">
                      {p.name}
                    </h3>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      {[d?.location?.locality, d?.location?.city]
                        .filter(Boolean)
                        .join(", ") || "Location pending"}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-border/70 pt-3 text-xs text-slate-600">
                      <span className="font-bold text-slate-900">
                        {formatLakhs(d?.pricingRules?.startingPriceLakhs ?? 0)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Layers className="h-3.5 w-3.5 text-slate-400" />
                        {p.unit_count} plan{p.unit_count === 1 ? "" : "s"}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5 text-slate-400" />
                        {p.lead_count} lead{p.lead_count === 1 ? "" : "s"}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between text-xs font-semibold text-amber-700">
                      <span className="font-mono text-[10px] text-slate-400">
                        {p.rera_number ? `RERA ${p.rera_number}` : "RERA pending"}
                      </span>
                      <span className="inline-flex items-center gap-1 transition group-hover:translate-x-0.5">
                        Open Studio <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
