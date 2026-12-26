import Link from "next/link";
import { ArrowLeft, Building2 } from "lucide-react";
import { DropZone } from "@/components/intake/DropZone";

export default function NewProjectPage() {
  return (
    <div className="min-h-screen studio-grid-bg">
      <header className="border-b border-border bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface-muted/60 text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="flex items-center gap-2">
              <Building2 className="h-4.5 w-4.5 text-slate-800" />
              <span className="font-display text-lg font-bold text-slate-900">
                Launch New Project
              </span>
            </div>
          </div>
          <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-800">
            Step 1 of 2 · Dump &amp; Extract
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <DropZone />
      </main>
    </div>
  );
}
