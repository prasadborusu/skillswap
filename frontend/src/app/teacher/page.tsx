"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, HelpCircle, Users } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardTitle } from "@/components/ui/Card";
import { EmptyState, LoadingState } from "@/components/ui/StateFeedback";
import { apiFetch } from "@/lib/api";
import type { Hub } from "@/types";

export default function TeacherDashboardPage() {
  const dashQ = useQuery({
    queryKey: ["teacher-dashboard"],
    queryFn: () =>
      apiFetch<{
        assigned_hubs_count: number;
        total_students: number;
        pending_questions: number;
        total_resources: number;
        upcoming_sessions: number;
      }>("/teacher/dashboard"),
  });

  const hubsQ = useQuery({
    queryKey: ["teacher-hubs"],
    queryFn: () => apiFetch<Hub[]>("/teacher/hubs"),
  });

  return (
    <AppShell>
      <RoleGuard allowedRoles={["TEACHER"]}>
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-[#0f294a]">Teacher &amp; Mentor Dashboard</h1>
            <p className="text-sm text-slate-600">Manage your assigned Learning Hubs, answer student doubts, and schedule sessions.</p>
          </div>

          {dashQ.data && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <p className="text-xs text-slate-500">Assigned Hubs</p>
                <p className="mt-1 text-2xl font-bold text-[#0f294a]">{dashQ.data.assigned_hubs_count}</p>
              </Card>
              <Card>
                <p className="text-xs text-slate-500">Students in My Hubs</p>
                <p className="mt-1 text-2xl font-bold text-[#0f294a]">{dashQ.data.total_students}</p>
              </Card>
              <Card>
                <p className="text-xs text-slate-500">Open Questions</p>
                <p className="mt-1 text-2xl font-bold text-[#0f294a]">{dashQ.data.pending_questions}</p>
              </Card>
              <Card>
                <p className="text-xs text-slate-500">Scheduled Sessions</p>
                <p className="mt-1 text-2xl font-bold text-[#0f294a]">{dashQ.data.upcoming_sessions}</p>
              </Card>
            </div>
          )}

          <div>
            <h2 className="text-lg font-semibold text-[#0f294a] mb-3">My Assigned Learning Hubs</h2>
            {hubsQ.isLoading ? (
              <LoadingState />
            ) : (hubsQ.data?.length || 0) === 0 ? (
              <EmptyState title="No hubs assigned yet" description="An administrator must assign you to a Learning Hub." />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {hubsQ.data?.map((hub) => (
                  <Card key={hub.id} className="flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between">
                        <CardTitle className="flex items-center gap-2">
                          <BookOpen className="h-4 w-4 text-blue-600" />
                          {hub.name}
                        </CardTitle>
                        <Badge variant="blue">{hub.category}</Badge>
                      </div>
                      <p className="mt-2 text-sm text-slate-600">{hub.description}</p>
                      <div className="mt-3 flex items-center gap-4 text-xs text-slate-500">
                        <span className="flex items-center gap-1">
                          <Users className="h-3.5 w-3.5" /> {hub.member_count} students
                        </span>
                        <span className="flex items-center gap-1">
                          <HelpCircle className="h-3.5 w-3.5" /> Active Q&amp;A
                        </span>
                      </div>
                    </div>
                    <Link href={`/hubs/${hub.id}`} className="mt-4">
                      <Button size="sm" className="w-full">
                        Manage Hub Workspace
                      </Button>
                    </Link>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </div>
      </RoleGuard>
    </AppShell>
  );
}
