import Link from "next/link";
import { Plus } from "lucide-react";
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
    <div className="min-h-screen bg-background text-foreground">
      {/* Minimal Header */}
      <header className="border-b border-border bg-background/90 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Link href="/" className="text-[15px] font-semibold tracking-tight text-foreground">
            ReLaunch Deck
          </Link>
          <Link
            href="/studio/new"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-foreground px-3.5 text-[13px] font-medium text-white transition hover:bg-neutral-800"
          >
            <Plus className="h-3.5 w-3.5" />
            New project
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-16 md:py-24">
        {/* Clean Editorial Opening — 3 seconds clarity, zero filler */}
        <section className="border-b border-border pb-16">
          <div className="max-w-2xl">
            <h1 className="text-4xl font-semibold leading-[1.08] tracking-[-0.03em] text-foreground sm:text-5xl">
              From raw project files to a complete launch kit.
            </h1>
            <p className="mt-4 max-w-lg text-[16px] leading-relaxed text-ink-secondary">
              Upload a floor plan, brochure, or voice note to generate a 3D tour, microsite, PDF brochure, and ad pack.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/studio/new"
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-foreground px-5 text-sm font-medium text-white transition hover:bg-neutral-800"
              >
                <Plus className="h-4 w-4" />
                Launch project
              </Link>
              <SeedDemoButton label="Open Emerald Heights demo" />
            </div>
          </div>
        </section>

        {dbError && (
          <div className="mt-8 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {dbError}
          </div>
        )}

        {/* Projects — Editorial photo-led grid separated cleanly by space */}
        <section className="pt-14">
          <div className="mb-8 flex items-baseline justify-between">
            <h2 className="text-lg font-medium tracking-[-0.01em] text-foreground">
              Projects
            </h2>
            <span className="text-[13px] tabular-nums text-ink-muted">
              {projects.length} {projects.length === 1 ? "project" : "projects"}
            </span>
          </div>

          {projects.length === 0 ? (
            <div className="border-t border-border py-16 text-center">
              <p className="text-sm text-ink-secondary">No projects yet.</p>
              <div className="mt-4 flex justify-center">
                <SeedDemoButton variant="primary" label="Load sample project" />
              </div>
            </div>
          ) : (
            <div className="grid gap-x-8 gap-y-12 md:grid-cols-2">
              {projects.map((p) => {
                const d = p.project_data;
                const hero = d?.media?.heroImageUrl || d?.media?.galleryUrls?.[0];
                const place = [d?.location?.locality, d?.location?.city]
                  .filter(Boolean)
                  .join(", ");
                const price = formatLakhs(d?.pricingRules?.startingPriceLakhs ?? 0);

                return (
                  <Link
                    key={p.id}
                    href={`/studio/${p.id}`}
                    className="group block min-w-0"
                  >
                    {/* Pure photo frame — no nested box */}
                    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl bg-neutral-200">
                      {hero ? (
                        <img
                          src={hero}
                          alt={p.name}
                          className="h-full w-full object-cover transition duration-500 ease-out group-hover:scale-[1.025]"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-surface-muted text-sm font-medium text-ink-muted">
                          {p.unit_count > 0 ? `${p.unit_count} floor plan${p.unit_count === 1 ? "" : "s"}` : "No photo"}
                        </div>
                      )}
                    </div>

                    {/* Clean single-band metadata directly on canvas */}
                    <div className="mt-4 flex items-baseline justify-between gap-4 min-w-0">
                      <h3 className="min-w-0 truncate text-[19px] font-medium tracking-[-0.015em] text-foreground group-hover:underline underline-offset-4 decoration-neutral-400">
                        {p.name}
                      </h3>
                      <span className="shrink-0 text-[15px] font-medium tabular-nums text-foreground">
                        {price}
                      </span>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-secondary">
                      <span>{place || "Location unset"}</span>
                      <span className="text-neutral-300">·</span>
                      <span className="tabular-nums">
                        {p.unit_count} {p.unit_count === 1 ? "plan" : "plans"}
                      </span>
                      <span className="text-neutral-300">·</span>
                      <span className="tabular-nums">
                        {p.lead_count} {p.lead_count === 1 ? "lead" : "leads"}
                      </span>
                      {p.status !== "ready" && (
                        <>
                          <span className="text-neutral-300">·</span>
                          <span className="font-medium text-accent">Needs review</span>
                        </>
                      )}
                      <span className="ml-auto text-ink-muted">
                        {formatRelativeDate(p.updated_at)}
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
