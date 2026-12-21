"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { LoadingState } from "@/components/ui/StateFeedback";
import type { UserRole } from "@/types";

export function RoleGuard({
  allowedRoles,
  children,
}: {
  allowedRoles?: UserRole[];
  children: React.ReactNode;
}) {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace("/login");
    } else if (!isLoading && user && allowedRoles && !allowedRoles.includes(user.role)) {
      const target =
        user.role === "ADMIN" ? "/admin" : user.role === "TEACHER" ? "/teacher" : "/dashboard";
      router.replace(target);
    }
  }, [user, isLoading, allowedRoles, router]);

  if (isLoading || !user) {
    return <LoadingState label="Verifying session..." />;
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <LoadingState label="Redirecting..." />;
  }
  return <>{children}</>;
}
