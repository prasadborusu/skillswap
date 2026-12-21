"use client";

import React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState, LoadingState } from "@/components/ui/StateFeedback";
import { apiFetch } from "@/lib/api";
import type { NotificationItem } from "@/types";

export default function NotificationsPage() {
  const queryClient = useQueryClient();
  const notifsQ = useQuery({
    queryKey: ["notifications"],
    queryFn: () => apiFetch<NotificationItem[]>("/notifications"),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/notifications/${id}/read`, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const markAllMutation = useMutation({
    mutationFn: () => apiFetch("/notifications/read-all", { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  return (
    <AppShell>
      <RoleGuard>
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-[#0f294a]">Notifications</h1>
              <p className="text-sm text-slate-600">Stay updated on skill exchanges, hub announcements, and approvals.</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => markAllMutation.mutate()}>
              <CheckCheck className="h-4 w-4" />
              Mark all read
            </Button>
          </div>

          {notifsQ.isLoading ? (
            <LoadingState />
          ) : (notifsQ.data?.length || 0) === 0 ? (
            <EmptyState title="No notifications yet" />
          ) : (
            <div className="space-y-2">
              {notifsQ.data?.map((n) => (
                <Card
                  key={n.id}
                  className={`flex items-center justify-between gap-4 ${!n.is_read ? "border-blue-300 bg-blue-50/40" : ""}`}
                >
                  <div className="flex items-start gap-3">
                    <Bell className={`h-4 w-4 mt-1 ${!n.is_read ? "text-blue-600" : "text-slate-400"}`} />
                    <div>
                      <p className="text-sm font-semibold text-[#0f294a]">{n.title}</p>
                      <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                      {n.link && (
                        <Link href={n.link} className="text-xs font-medium text-blue-700 hover:underline mt-1 inline-block">
                          View details
                        </Link>
                      )}
                    </div>
                  </div>
                  {!n.is_read && (
                    <Button size="sm" variant="ghost" onClick={() => markReadMutation.mutate(n.id)}>
                      Mark read
                    </Button>
                  )}
                </Card>
              ))}
            </div>
          )}
        </div>
      </RoleGuard>
    </AppShell>
  );
}
