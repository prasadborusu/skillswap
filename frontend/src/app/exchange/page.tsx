"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/layout/AppShell";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState, ErrorState, LoadingState, SuccessBanner } from "@/components/ui/StateFeedback";
import { apiFetch } from "@/lib/api";
import type { ExchangeRequest } from "@/types";

export default function ExchangeRequestsPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"incoming" | "outgoing">("incoming");
  const [feedback, setFeedback] = useState<string | null>(null);

  const requestsQ = useQuery({
    queryKey: ["exchange-requests", tab],
    queryFn: () => apiFetch<ExchangeRequest[]>(`/exchange/requests?direction=${tab}`),
  });

  const actionMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "accept" | "reject" | "cancel" | "complete" }) =>
      apiFetch(`/exchange/requests/${id}/${action}`, { method: "POST" }),
    onSuccess: () => {
      setFeedback("Exchange request updated.");
      queryClient.invalidateQueries({ queryKey: ["exchange-requests"] });
    },
  });

  const badgeVariant = (status: string) => {
    if (status === "ACCEPTED" || status === "COMPLETED") return "green";
    if (status === "REJECTED" || status === "CANCELLED") return "red";
    return "blue";
  };

  return (
    <AppShell>
      <RoleGuard allowedRoles={["STUDENT"]}>
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-[#0f294a]">Skill Exchange Requests</h1>
              <p className="text-sm text-slate-600">Manage incoming invitations and track your outgoing requests.</p>
            </div>
            <div className="flex gap-2">
              <Button variant={tab === "incoming" ? "primary" : "outline"} size="sm" onClick={() => setTab("incoming")}>
                Incoming
              </Button>
              <Button variant={tab === "outgoing" ? "primary" : "outline"} size="sm" onClick={() => setTab("outgoing")}>
                Outgoing
              </Button>
            </div>
          </div>

          {feedback && <SuccessBanner message={feedback} />}
          {actionMutation.error && <ErrorState message={(actionMutation.error as Error).message} />}

          {requestsQ.isLoading ? (
            <LoadingState />
          ) : (requestsQ.data?.length || 0) === 0 ? (
            <EmptyState title={`No ${tab} requests`} description="Visit Skill Discovery to connect with peers." />
          ) : (
            <div className="space-y-3">
              {requestsQ.data?.map((req) => (
                <Card key={req.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#0f294a]">
                        {tab === "incoming" ? req.sender_name : req.receiver_name}
                      </span>
                      <Badge variant={badgeVariant(req.status)}>{req.status}</Badge>
                    </div>
                    <p className="text-sm text-slate-700">
                      Offered: <strong>{req.skill_offered_name}</strong> · Requested:{" "}
                      <strong>{req.skill_requested_name}</strong>
                    </p>
                    {req.proposed_schedule && (
                      <p className="text-xs text-slate-500">Schedule: {req.proposed_schedule}</p>
                    )}
                    {req.message && <p className="text-xs text-slate-600 italic">&ldquo;{req.message}&rdquo;</p>}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {tab === "incoming" && req.status === "PENDING" && (
                      <>
                        <Button
                          size="sm"
                          onClick={() => actionMutation.mutate({ id: req.id, action: "accept" })}
                        >
                          Accept
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => actionMutation.mutate({ id: req.id, action: "reject" })}
                        >
                          Reject
                        </Button>
                      </>
                    )}
                    {tab === "outgoing" && req.status === "PENDING" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => actionMutation.mutate({ id: req.id, action: "cancel" })}
                      >
                        Cancel
                      </Button>
                    )}
                    {req.status === "ACCEPTED" && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => actionMutation.mutate({ id: req.id, action: "complete" })}
                      >
                        Mark Completed
                      </Button>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      </RoleGuard>
    </AppShell>
  );
}
