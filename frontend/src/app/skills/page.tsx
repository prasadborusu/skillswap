"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { EmptyState, ErrorState, LoadingState, SuccessBanner } from "@/components/ui/StateFeedback";
import { apiFetch } from "@/lib/api";
import type { PaginatedResponse, SkillMatch, StudentSkill } from "@/types";

export default function SkillDiscoveryPage() {
  const queryClient = useQueryClient();
  const [skillQuery, setSkillQuery] = useState("");
  const [proficiency, setProficiency] = useState("");
  const [department, setDepartment] = useState("");
  const [selectedMatch, setSelectedMatch] = useState<SkillMatch | null>(null);
  const [offeredSkillId, setOfferedSkillId] = useState("");
  const [requestedSkillId, setRequestedSkillId] = useState("");
  const [message, setMessage] = useState("");
  const [schedule, setSchedule] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const matchesQ = useQuery({
    queryKey: ["skill-matches", skillQuery, proficiency, department],
    queryFn: () => {
      const params = new URLSearchParams();
      if (skillQuery) params.set("skill", skillQuery);
      if (proficiency) params.set("proficiency", proficiency);
      if (department) params.set("department", department);
      return apiFetch<PaginatedResponse<SkillMatch>>(`/skills/matches?${params.toString()}`);
    },
  });

  const offeredQ = useQuery({
    queryKey: ["my-offered-skills"],
    queryFn: () => apiFetch<StudentSkill[]>("/skills/offered"),
  });
  const wantedQ = useQuery({
    queryKey: ["my-wanted-skills"],
    queryFn: () => apiFetch<StudentSkill[]>("/skills/wanted"),
  });

  const sendRequestMutation = useMutation({
    mutationFn: () =>
      apiFetch("/exchange/requests", {
        method: "POST",
        body: JSON.stringify({
          receiver_id: selectedMatch?.student_id,
          skill_offered_id: offeredSkillId,
          skill_requested_id: requestedSkillId,
          message,
          proposed_schedule: schedule,
        }),
      }),
    onSuccess: () => {
      setFeedback(`Skill exchange request sent to ${selectedMatch?.full_name}!`);
      setSelectedMatch(null);
      setMessage("");
      setSchedule("");
      queryClient.invalidateQueries({ queryKey: ["dashboard-requests"] });
    },
  });

  return (
    <AppShell>
      <RoleGuard allowedRoles={["STUDENT"]}>
        <div className="space-y-6">
          <div className="rounded-2xl bg-gradient-to-r from-blue-700 via-indigo-700 to-[#0f294a] p-6 text-white shadow-sm">
            <h1 className="text-2xl sm:text-3xl font-bold">Skill Exchange Discovery</h1>
            <p className="mt-1 text-sm text-blue-100">
              Find classmates who can teach what you want to learn — mutual matches are prioritized.
            </p>
          </div>

          {feedback && <SuccessBanner message={feedback} />}

          <Card>
            <div className="grid gap-3 sm:grid-cols-3">
              <Input
                placeholder="Search skill (e.g., Java, UI/UX)..."
                value={skillQuery}
                onChange={(e) => setSkillQuery(e.target.value)}
              />
              <select
                value={proficiency}
                onChange={(e) => setProficiency(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="">All Proficiencies</option>
                <option value="BEGINNER">Beginner</option>
                <option value="INTERMEDIATE">Intermediate</option>
                <option value="ADVANCED">Advanced</option>
                <option value="EXPERT">Expert</option>
              </select>
              <Input
                placeholder="Filter by department..."
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
              />
            </div>
          </Card>

          {matchesQ.isLoading ? (
            <LoadingState label="Finding skill matches..." />
          ) : matchesQ.error ? (
            <ErrorState message={(matchesQ.error as Error).message} />
          ) : (matchesQ.data?.items.length || 0) === 0 ? (
            <EmptyState
              title="No matching students found"
              description="Try clearing filters or adding more skills to your profile."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {matchesQ.data?.items.map((m) => (
                <Card
                  key={m.student_id}
                  className="flex flex-col justify-between border-t-4 border-t-blue-600 hover:shadow-md transition-shadow"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-xs font-bold text-white">
                          {m.full_name.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <CardTitle>{m.full_name}</CardTitle>
                          <p className="text-xs text-slate-500">
                            {m.department || "General"} {m.year_of_study ? `· Year ${m.year_of_study}` : ""}
                          </p>
                        </div>
                      </div>
                      {m.is_mutual_match ? (
                        <Badge variant="green">Mutual Match</Badge>
                      ) : (
                        <Badge variant="blue">Match</Badge>
                      )}
                    </div>

                    <div className="mt-4 space-y-2 text-xs">
                      <div>
                        <span className="font-semibold text-emerald-700">Can Teach:</span>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {m.can_teach.map((s) => (
                            <Badge key={s} variant={m.matched_teach_skills.includes(s) ? "green" : "default"}>
                              {s}
                            </Badge>
                          ))}
                        </div>
                      </div>
                      <div>
                        <span className="font-semibold text-blue-700">Wants to Learn:</span>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {m.wants_to_learn.map((s) => (
                            <Badge key={s} variant={m.matched_learn_skills.includes(s) ? "blue" : "default"}>
                              {s}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  <Button
                    className="mt-5 w-full"
                    size="sm"
                    onClick={() => {
                      setSelectedMatch(m);
                      setOfferedSkillId(offeredQ.data?.[0]?.skill_id || "");
                      setRequestedSkillId(wantedQ.data?.[0]?.skill_id || "");
                    }}
                  >
                    <Send className="h-3.5 w-3.5" />
                    Request Skill Exchange
                  </Button>
                </Card>
              ))}
            </div>
          )}

          {selectedMatch && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
              <Card className="w-full max-w-md space-y-4">
                <CardTitle>Send Exchange Request to {selectedMatch.full_name}</CardTitle>
                {sendRequestMutation.error && (
                  <ErrorState message={(sendRequestMutation.error as Error).message} />
                )}
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Skill You Offer</label>
                    <select
                      value={offeredSkillId}
                      onChange={(e) => setOfferedSkillId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                      {(offeredQ.data || []).map((s) => (
                        <option key={s.id} value={s.skill_id}>
                          {s.skill_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Skill You Want to Learn</label>
                    <select
                      value={requestedSkillId}
                      onChange={(e) => setRequestedSkillId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                      {(wantedQ.data || []).map((s) => (
                        <option key={s.id} value={s.skill_id}>
                          {s.skill_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Input
                    label="Proposed Schedule"
                    placeholder="e.g., Tuesdays 4:00 PM - 5:00 PM"
                    value={schedule}
                    onChange={(e) => setSchedule(e.target.value)}
                  />
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Message</label>
                    <textarea
                      rows={3}
                      className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
                      placeholder="Introduce yourself and suggest how you'd like to collaborate..."
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => setSelectedMatch(null)}>
                    Cancel
                  </Button>
                  <Button
                    disabled={!offeredSkillId || !requestedSkillId || sendRequestMutation.isPending}
                    onClick={() => sendRequestMutation.mutate()}
                  >
                    {sendRequestMutation.isPending ? "Sending..." : "Send Request"}
                  </Button>
                </div>
              </Card>
            </div>
          )}
        </div>
      </RoleGuard>
    </AppShell>
  );
}
