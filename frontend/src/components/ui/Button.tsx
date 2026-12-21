import React from "react";
import { cn } from "@/lib/utils";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "danger" | "ghost" | "amber" | "white";
  size?: "sm" | "md" | "lg";
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  children,
  ...props
}: ButtonProps) {
  const variants = {
    primary: "bg-[#0f294a] text-white hover:bg-[#173a66] border border-transparent",
    secondary: "bg-blue-50 text-[#0f294a] hover:bg-blue-100 border border-blue-200",
    outline: "bg-white text-slate-700 hover:bg-slate-50 border border-slate-300",
    danger: "bg-red-600 text-white hover:bg-red-700 border border-transparent",
    ghost: "bg-transparent text-slate-700 hover:bg-slate-100 border border-transparent",
    amber: "bg-amber-400 text-[#0f294a] hover:bg-amber-300 border border-transparent font-semibold",
    white: "bg-white text-[#0f294a] hover:bg-slate-100 border border-transparent font-semibold",
  };
  const sizes = {
    sm: "px-3 py-1.5 text-xs",
    md: "px-4 py-2 text-sm",
    lg: "px-5 py-2.5 text-base",
  };

  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
