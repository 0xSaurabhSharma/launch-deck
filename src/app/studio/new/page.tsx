import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { DropZone } from "@/components/intake/DropZone";

export default function NewProjectPage() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-background/90 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary transition hover:bg-surface-muted hover:text-foreground"
              aria-label="Back to projects"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <span className="text-[15px] font-semibold tracking-tight text-foreground">
              New project
            </span>
          </div>
          <span className="text-[13px] text-ink-muted">Step 1 of 2</span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-12">
        <DropZone />
      </main>
    </div>
  );
}
