"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

interface SeedDemoButtonProps {
  variant?: "primary" | "secondary";
  label?: string;
}

export function SeedDemoButton({
  variant = "secondary",
  label = "Open sample project",
}: SeedDemoButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSeed() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "seed_demo" }),
      });
      const json = (await res.json()) as {
        project?: { id: string };
        error?: string;
      };
      if (!res.ok || !json.project?.id) {
        throw new Error(json.error || "Could not load sample project.");
      }
      router.push(`/studio/${json.project.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load sample project.");
      setLoading(false);
    }
  }

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={handleSeed}
        disabled={loading}
        className={
          variant === "primary"
            ? "inline-flex h-11 items-center gap-2 rounded-lg bg-foreground px-5 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:opacity-60"
            : "inline-flex h-11 items-center gap-2 rounded-lg border border-border bg-white px-5 text-sm font-medium text-foreground transition hover:border-neutral-400 disabled:opacity-60"
        }
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
        {loading ? "Loading..." : label}
      </button>
      {error && <span className="text-xs text-rose-700">{error}</span>}
    </div>
  );
}
