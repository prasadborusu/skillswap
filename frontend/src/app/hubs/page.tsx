"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, PlusCircle, Users } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { EmptyState, ErrorState, LoadingState, SuccessBanner } from "@/components/ui/StateFeedback";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { Hub, HubRequest, PaginatedResponse } from "@/types";

export default function HubsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [proposedName, setProposedName] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [justification, setJustification] = useState("");
  const [expectedInterest, setExpectedInterest] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const hubsQ = useQuery({
    queryKey: ["hubs", search],
    queryFn: () => {
      const params = new URLSearchParams();
      if (search) params.set("q", search);
      return apiFetch<PaginatedResponse<Hub>>(`/hubs?${params.toString()}`);
    },
  });

  const myRequestsQ = useQuery({
    queryKey: ["my-hub-requests"],
    queryFn: () => apiFetch<HubRequest[]>("/hub-requests/mine"),
    enabled: user?.role === "STUDENT",
  });

  const joinLeaveMutation = useMutation({
    mutationFn: ({ hubId, action }: { hubId: string; action: "join" | "leave" }) =>
      apiFetch(`/hubs/${hubId}/${action}`, { method: "POST" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hubs"] });
    },
  });

  const requestHubMutation = useMutation({
    mutationFn: () =>
      apiFetch("/hub-requests", {
        method: "POST",
        body: JSON.stringify({
          proposed_name: proposedName,
          category,
          description,
          justification,
          expected_interest: expectedInterest,
        }),
      }),
    onSuccess: () => {
      setFeedback("Learning Hub request submitted for admin review.");
      setShowRequestForm(false);
      setProposedName("");
      setCategory("");
      setDescription("");
      setJustification("");
      setExpectedInterest("");
      queryClient.invalidateQueries({ queryKey: ["my-hub-requests"] });
    },
  });

  return (
    <AppShell>
      <RoleGuard>
        <div className="space-y-6">
          <div className="grid items-center gap-6 md:grid-cols-3 rounded-2xl bg-gradient-to-r from-emerald-700 via-teal-700 to-[#0f294a] p-6 text-white shadow-sm">
            <div className="md:col-span-2 space-y-2">
              <h1 className="text-2xl sm:text-3xl font-bold">Learning Hubs</h1>
              <p className="text-sm text-emerald-100">
                Join mentor-guided communities to ask doubts, share study materials, and attend live sessions.
              </p>
              {user?.role === "STUDENT" && (
                <div className="pt-2">
                  <Button
                    variant="white"
                    onClick={() => setShowRequestForm(!showRequestForm)}
                    className="text-emerald-800 hover:bg-emerald-50"
                  >
                    <PlusCircle className="h-4 w-4" />
                    Request New Hub
                  </Button>
                </div>
              )}
            </div>
            <div className="hidden md:block overflow-hidden rounded-xl border border-white/20 h-32">
              <img src="/images/hub-banner.jpg" alt="Learning Hubs" className="h-full w-full object-cover" />
            </div>
          </div>

          {feedback && <SuccessBanner message={feedback} />}

          {showRequestForm && (
            <Card className="space-y-4 border-t-4 border-t-emerald-600">
              <CardTitle>Request a New Learning Hub</CardTitle>
              {requestHubMutation.error && <ErrorState message={(requestHubMutation.error as Error).message} />}
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="Proposed Hub Name" value={proposedName} onChange={(e) => setProposedName(e.target.value)} placeholder="e.g., Cloud & AWS Hub" />
                <Input label="Category" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="e.g., Cloud Computing" />
              </div>
              <Input label="Expected Student Interest" value={expectedInterest} onChange={(e) => setExpectedInterest(e.target.value)} placeholder="e.g., 30+ CS & IT students" />
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
                <textarea rows={2} className="w-full rounded-lg border border-slate-300 p-2.5 text-sm" value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Why is this hub needed?</label>
                <textarea rows={2} className="w-full rounded-lg border border-slate-300 p-2.5 text-sm" value={justification} onChange={(e) => setJustification(e.target.value)} />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setShowRequestForm(false)}>Cancel</Button>
                <Button disabled={requestHubMutation.isPending} onClick={() => requestHubMutation.mutate()}>
                  Submit Request
                </Button>
              </div>
            </Card>
          )}

          <Card>
            <Input placeholder="Search Learning Hubs..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </Card>

          {hubsQ.isLoading ? (
            <LoadingState />
          ) : (hubsQ.data?.items.length || 0) === 0 ? (
            <EmptyState title="No Learning Hubs found" />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {hubsQ.data?.items.map((hub) => (
                <Card key={hub.id} className="flex flex-col justify-between border-t-4 border-t-teal-600 hover:shadow-md transition-shadow">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="flex items-center gap-2">
                        <BookOpen className="h-4 w-4 text-teal-600 shrink-0" />
                        {hub.name}
                      </CardTitle>
                      <Badge variant="teal">{hub.category}</Badge>
                    </div>
                    <p className="mt-2 text-sm text-slate-600 line-clamp-3">{hub.description}</p>
                    <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
                      <Users className="h-3.5 w-3.5 text-teal-600" />
                      <span>{hub.member_count} members</span>
                      {hub.assigned_teachers.length > 0 && (
                        <span>· Mentor: {hub.assigned_teachers.map((t) => t.full_name).join(", ")}</span>
                      )}
                    </div>
                  </div>
                  <div className="mt-5 flex items-center gap-2">
                    <Link href={`/hubs/${hub.id}`} className="flex-1">
                      <Button variant="outline" size="sm" className="w-full">
                        Open Hub
                      </Button>
                    </Link>
                    {user?.role === "STUDENT" && (
                      <Button
                        size="sm"
                        variant={hub.is_member ? "secondary" : "primary"}
                        onClick={() =>
                          joinLeaveMutation.mutate({ hubId: hub.id, action: hub.is_member ? "leave" : "join" })
                        }
                      >
                        {hub.is_member ? "Leave" : "Join"}
                      </Button>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}

          {user?.role === "STUDENT" && (myRequestsQ.data?.length || 0) > 0 && (
            <Card>
              <CardTitle className="mb-3">My Submitted Hub Requests</CardTitle>
              <div className="space-y-2">
                {myRequestsQ.data?.map((req) => (
                  <div key={req.id} className="flex items-center justify-between rounded-lg bg-slate-50 p-3 text-sm">
                    <div>
                      <p className="font-medium text-[#0f294a]">{req.proposed_name}</p>
                      {req.admin_remarks && <p className="text-xs text-slate-500">Remarks: {req.admin_remarks}</p>}
                    </div>
                    <Badge variant={req.status === "APPROVED" ? "green" : req.status === "REJECTED" ? "red" : "amber"}>
                      {req.status}
                    </Badge>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      </RoleGuard>
    </AppShell>
  );
}
