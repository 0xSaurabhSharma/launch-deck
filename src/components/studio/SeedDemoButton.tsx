"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles } from "lucide-react";

interface SeedDemoButtonProps {
  variant?: "primary" | "secondary";
  label?: string;
}

export function SeedDemoButton({
  variant = "secondary",
  label = "Load Sample Project (Emerald Heights)",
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
        throw new Error(json.error || "Failed to load sample project.");
      }
      router.push(`/studio/${json.project.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not seed demo project");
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
            ? "inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60"
            : "inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-xs transition hover:border-amber-500 hover:bg-amber-50/40 disabled:opacity-60"
        }
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Sparkles className="h-4 w-4 text-amber-600" />
        )}
        {loading ? "Loading Demo..." : label}
      </button>
      {error && <span className="text-xs font-medium text-rose-600">{error}</span>}
    </div>
  );
}
