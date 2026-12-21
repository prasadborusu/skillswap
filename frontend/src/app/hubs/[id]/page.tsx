"use client";

import React, { useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/layout/AppShell";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { EmptyState, ErrorState, LoadingState, SuccessBanner } from "@/components/ui/StateFeedback";
import { apiFetch, uploadFileWithPresign } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { Hub, HubAnnouncement, HubQuestion, HubResource, StudySession } from "@/types";

export default function HubDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"qa" | "announcements" | "resources" | "sessions" | "members">("qa");
  const [feedback, setFeedback] = useState<string | null>(null);

  // Forms
  const [qTitle, setQTitle] = useState("");
  const [qBody, setQBody] = useState("");
  const [replyText, setReplyText] = useState<Record<string, string>>({});
  const [annTitle, setAnnTitle] = useState("");
  const [annContent, setAnnContent] = useState("");
  const [resTitle, setResTitle] = useState("");
  const [resUrl, setResUrl] = useState("");
  const [resFile, setResFile] = useState<File | null>(null);
  const [sessTitle, setSessTitle] = useState("");
  const [sessDate, setSessDate] = useState("");
  const [sessStart, setSessStart] = useState("16:00");
  const [sessEnd, setSessEnd] = useState("17:00");
  const [sessLoc, setSessLoc] = useState("");

  const hubQ = useQuery({ queryKey: ["hub", id], queryFn: () => apiFetch<Hub>(`/hubs/${id}`) });
  const annQ = useQuery({ queryKey: ["hub-ann", id], queryFn: () => apiFetch<HubAnnouncement[]>(`/hubs/${id}/announcements`) });
  const qaQ = useQuery({ queryKey: ["hub-qa", id], queryFn: () => apiFetch<HubQuestion[]>(`/hubs/${id}/questions`) });
  const resQ = useQuery({ queryKey: ["hub-res", id], queryFn: () => apiFetch<HubResource[]>(`/hubs/${id}/resources`) });
  const sessQ = useQuery({ queryKey: ["hub-sess", id], queryFn: () => apiFetch<StudySession[]>(`/hubs/${id}/sessions`) });
  const memQ = useQuery({
    queryKey: ["hub-mem", id],
    queryFn: () => apiFetch<{ student_id: string; full_name: string; department?: string }[]>(`/hubs/${id}/members`),
  });

  const isAssignedTeacherOrAdmin =
    user?.role === "ADMIN" ||
    (user?.role === "TEACHER" && hubQ.data?.assigned_teachers.some((t) => t.id === user.id));

  const askMutation = useMutation({
    mutationFn: () => apiFetch(`/hubs/${id}/questions`, { method: "POST", body: JSON.stringify({ title: qTitle, body: qBody }) }),
    onSuccess: () => {
      setQTitle("");
      setQBody("");
      setFeedback("Question posted.");
      queryClient.invalidateQueries({ queryKey: ["hub-qa", id] });
    },
  });

  const answerMutation = useMutation({
    mutationFn: ({ qId, body }: { qId: string; body: string }) =>
      apiFetch(`/hubs/${id}/questions/${qId}/answers`, { method: "POST", body: JSON.stringify({ body }) }),
    onSuccess: (_, vars) => {
      setReplyText((prev) => ({ ...prev, [vars.qId]: "" }));
      queryClient.invalidateQueries({ queryKey: ["hub-qa", id] });
    },
  });

  const annMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/hubs/${id}/announcements`, {
        method: "POST",
        body: JSON.stringify({ title: annTitle, content: annContent, is_pinned: false }),
      }),
    onSuccess: () => {
      setAnnTitle("");
      setAnnContent("");
      setFeedback("Announcement published.");
      queryClient.invalidateQueries({ queryKey: ["hub-ann", id] });
    },
  });

  const resMutation = useMutation({
    mutationFn: async () => {
      let fileKey: string | undefined;
      if (resFile) {
        const up = await uploadFileWithPresign("resources", resFile);
        fileKey = up.object_key;
      }
      return apiFetch(`/hubs/${id}/resources`, {
        method: "POST",
        body: JSON.stringify({
          title: resTitle,
          file_key: fileKey,
          file_name: resFile?.name,
          mime_type: resFile?.type,
          file_size: resFile?.size,
          external_url: resUrl || undefined,
        }),
      });
    },
    onSuccess: () => {
      setResTitle("");
      setResUrl("");
      setResFile(null);
      setFeedback("Resource added.");
      queryClient.invalidateQueries({ queryKey: ["hub-res", id] });
    },
  });

  const sessMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/hubs/${id}/sessions`, {
        method: "POST",
        body: JSON.stringify({
          title: sessTitle,
          session_date: sessDate,
          start_time: `${sessStart}:00`,
          end_time: `${sessEnd}:00`,
          location_or_link: sessLoc,
        }),
      }),
    onSuccess: () => {
      setSessTitle("");
      setSessLoc("");
      setFeedback("Study session scheduled.");
      queryClient.invalidateQueries({ queryKey: ["hub-sess", id] });
    },
  });

  return (
    <AppShell>
      <RoleGuard>
        {hubQ.isLoading ? (
          <LoadingState />
        ) : hubQ.error || !hubQ.data ? (
          <ErrorState message="Learning Hub not found" />
        ) : (
          <div className="space-y-6">
            <Card>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-2xl font-bold text-[#0f294a]">{hubQ.data.name}</h1>
                    <Badge variant="blue">{hubQ.data.category}</Badge>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{hubQ.data.description}</p>
                  <p className="mt-2 text-xs text-slate-500">
                    {hubQ.data.member_count} members · Assigned Teachers:{" "}
                    {hubQ.data.assigned_teachers.map((t) => t.full_name).join(", ") || "Pending assignment"}
                  </p>
                </div>
              </div>
            </Card>

            {feedback && <SuccessBanner message={feedback} />}

            <div className="flex flex-wrap gap-2">
              {(["qa", "announcements", "resources", "sessions", "members"] as const).map((t) => (
                <Button key={t} size="sm" variant={tab === t ? "primary" : "outline"} onClick={() => setTab(t)}>
                  {t === "qa" ? "Ask a Doubt & Q&A" : t.charAt(0).toUpperCase() + t.slice(1)}
                </Button>
              ))}
            </div>

            {tab === "qa" && (
              <div className="space-y-4">
                {(hubQ.data.is_member || isAssignedTeacherOrAdmin) && (
                  <Card className="space-y-3">
                    <CardTitle>Ask a Doubt</CardTitle>
                    {askMutation.error && <ErrorState message={(askMutation.error as Error).message} />}
                    <Input placeholder="Question title..." value={qTitle} onChange={(e) => setQTitle(e.target.value)} />
                    <textarea
                      rows={2}
                      className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
                      placeholder="Describe your doubt..."
                      value={qBody}
                      onChange={(e) => setQBody(e.target.value)}
                    />
                    <Button size="sm" onClick={() => askMutation.mutate()} disabled={!qTitle || !qBody}>
                      Post Question
                    </Button>
                  </Card>
                )}

                {(qaQ.data?.length || 0) === 0 ? (
                  <EmptyState title="No questions yet" />
                ) : (
                  qaQ.data?.map((q) => (
                    <Card key={q.id} className="space-y-3">
                      <div className="flex items-start justify-between">
                        <div>
                          <CardTitle>{q.title}</CardTitle>
                          <p className="text-xs text-slate-500">Asked by {q.author_name}</p>
                        </div>
                        {q.is_resolved && <Badge variant="green">Resolved</Badge>}
                      </div>
                      <p className="text-sm text-slate-700">{q.body}</p>
                      <div className="space-y-2 border-t border-slate-100 pt-3">
                        {q.answers.map((a) => (
                          <div key={a.id} className="rounded-lg bg-slate-50 p-3 text-sm">
                            <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                              <span className="font-semibold text-slate-700">{a.author_name}</span>
                              <Badge variant={a.author_role === "TEACHER" ? "blue" : "default"}>{a.author_role}</Badge>
                            </div>
                            <p className="text-slate-700">{a.body}</p>
                          </div>
                        ))}
                        {(hubQ.data?.is_member || isAssignedTeacherOrAdmin) && !q.is_locked && (
                          <div className="flex gap-2 pt-1">
                            <input
                              className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                              placeholder="Write a helpful reply..."
                              value={replyText[q.id] || ""}
                              onChange={(e) => setReplyText((p) => ({ ...p, [q.id]: e.target.value }))}
                            />
                            <Button
                              size="sm"
                              onClick={() => answerMutation.mutate({ qId: q.id, body: replyText[q.id] || "" })}
                              disabled={!replyText[q.id]}
                            >
                              Reply
                            </Button>
                          </div>
                        )}
                      </div>
                    </Card>
                  ))
                )}
              </div>
            )}

            {tab === "announcements" && (
              <div className="space-y-4">
                {isAssignedTeacherOrAdmin && (
                  <Card className="space-y-3">
                    <CardTitle>Post Hub Announcement</CardTitle>
                    <Input placeholder="Announcement title" value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} />
                    <textarea rows={2} className="w-full rounded-lg border border-slate-300 p-2.5 text-sm" placeholder="Announcement details..." value={annContent} onChange={(e) => setAnnContent(e.target.value)} />
                    <Button size="sm" onClick={() => annMutation.mutate()} disabled={!annTitle || !annContent}>Publish</Button>
                  </Card>
                )}
                {(annQ.data?.length || 0) === 0 ? (
                  <EmptyState title="No announcements yet" />
                ) : (
                  annQ.data?.map((a) => (
                    <Card key={a.id}>
                      <CardTitle>{a.title}</CardTitle>
                      <p className="text-xs text-slate-500">By {a.author_name}</p>
                      <p className="mt-2 text-sm text-slate-700">{a.content}</p>
                    </Card>
                  ))
                )}
              </div>
            )}

            {tab === "resources" && (
              <div className="space-y-4">
                {(hubQ.data.is_member || isAssignedTeacherOrAdmin) && (
                  <Card className="space-y-3">
                    <CardTitle>Share Learning Resource</CardTitle>
                    <Input placeholder="Resource title" value={resTitle} onChange={(e) => setResTitle(e.target.value)} />
                    <Input placeholder="External URL (optional if uploading file)" value={resUrl} onChange={(e) => setResUrl(e.target.value)} />
                    <input type="file" onChange={(e) => setResFile(e.target.files?.[0] || null)} className="text-xs text-slate-600" />
                    <Button size="sm" onClick={() => resMutation.mutate()} disabled={!resTitle || (!resUrl && !resFile)}>
                      Upload / Share
                    </Button>
                  </Card>
                )}
                {(resQ.data?.length || 0) === 0 ? (
                  <EmptyState title="No resources shared yet" />
                ) : (
                  resQ.data?.map((r) => (
                    <Card key={r.id} className="flex items-center justify-between">
                      <div>
                        <CardTitle>{r.title}</CardTitle>
                        <p className="text-xs text-slate-500">Shared by {r.uploader_name}</p>
                      </div>
                      {(r.external_url || r.download_url) && (
                        <a
                          href={r.external_url || r.download_url || "#"}
                          target="_blank"
                          rel="noreferrer"
                          className="text-sm font-medium text-blue-700 hover:underline"
                        >
                          Open Resource
                        </a>
                      )}
                    </Card>
                  ))
                )}
              </div>
            )}

            {tab === "sessions" && (
              <div className="space-y-4">
                {isAssignedTeacherOrAdmin && (
                  <Card className="space-y-3">
                    <CardTitle>Schedule Study Session</CardTitle>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Input placeholder="Session title" value={sessTitle} onChange={(e) => setSessTitle(e.target.value)} />
                      <Input type="date" value={sessDate} onChange={(e) => setSessDate(e.target.value)} />
                      <Input type="time" value={sessStart} onChange={(e) => setSessStart(e.target.value)} />
                      <Input type="time" value={sessEnd} onChange={(e) => setSessEnd(e.target.value)} />
                    </div>
                    <Input placeholder="Room or Video Meeting Link" value={sessLoc} onChange={(e) => setSessLoc(e.target.value)} />
                    <Button size="sm" onClick={() => sessMutation.mutate()} disabled={!sessTitle || !sessDate || !sessLoc}>
                      Schedule Session
                    </Button>
                  </Card>
                )}
                {(sessQ.data?.length || 0) === 0 ? (
                  <EmptyState title="No study sessions scheduled" />
                ) : (
                  sessQ.data?.map((s) => (
                    <Card key={s.id}>
                      <CardTitle>{s.title}</CardTitle>
                      <p className="text-xs text-slate-500">
                        {s.session_date} · {s.start_time} - {s.end_time} · {s.location_or_link}
                      </p>
                    </Card>
                  ))
                )}
              </div>
            )}

            {tab === "members" && (
              <Card>
                <CardTitle className="mb-3">Active Members ({memQ.data?.length || 0})</CardTitle>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {memQ.data?.map((m) => (
                    <div key={m.student_id} className="rounded-lg bg-slate-50 p-3 text-sm">
                      <p className="font-medium text-[#0f294a]">{m.full_name}</p>
                      <p className="text-xs text-slate-500">{m.department || "Student"}</p>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </div>
        )}
      </RoleGuard>
    </AppShell>
  );
}
