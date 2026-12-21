import React from "react";
import { cn } from "@/lib/utils";

export function Badge({
  variant = "default",
  children,
}: {
  variant?: "default" | "blue" | "green" | "amber" | "red" | "purple" | "teal";
  children: React.ReactNode;
}) {
  const styles = {
    default: "bg-slate-100 text-slate-700 border-slate-200",
    blue: "bg-blue-50 text-blue-700 border-blue-200",
    green: "bg-emerald-50 text-emerald-700 border-emerald-200",
    amber: "bg-amber-50 text-amber-700 border-amber-200",
    red: "bg-red-50 text-red-700 border-red-200",
    purple: "bg-violet-50 text-violet-700 border-violet-200",
    teal: "bg-teal-50 text-teal-700 border-teal-200",
  };
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium", styles[variant])}>
      {children}
    </span>
  );
}
