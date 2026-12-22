"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/layout/AppShell";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { EmptyState, ErrorState, LoadingState, SuccessBanner } from "@/components/ui/StateFeedback";
import { apiFetch, uploadFileWithPresign } from "@/lib/api";
import type { AdminDashboardStats, CampusEvent, Hub, HubRequest, PaginatedResponse, SkillVideo, User } from "@/types";

export default function AdminDashboardPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"hub-requests" | "videos" | "hubs" | "events" | "users">("hub-requests");
  const [feedback, setFeedback] = useState<string | null>(null);

  // Create Hub form
  const [hubName, setHubName] = useState("");
  const [hubCat, setHubCat] = useState("");
  const [hubDesc, setHubDesc] = useState("");

  // Assign teacher
  const [assignHubId, setAssignHubId] = useState("");
  const [assignTeacherId, setAssignTeacherId] = useState("");

  // Create Event form
  const [evTitle, setEvTitle] = useState("");
  const [evOrg, setEvOrg] = useState("");
  const [evCat, setEvCat] = useState("Hackathons");
  const [evDate, setEvDate] = useState("");
  const [evVenue, setEvVenue] = useState("");
  const [evDesc, setEvDesc] = useState("");
  const [evRegUrl, setEvRegUrl] = useState("");
  const [evPoster, setEvPoster] = useState<File | null>(null);

  const statsQ = useQuery({
    queryKey: ["admin-stats"],
    queryFn: () => apiFetch<AdminDashboardStats>("/admin/dashboard"),
  });
  const hubReqsQ = useQuery({
    queryKey: ["admin-hub-requests"],
    queryFn: () => apiFetch<HubRequest[]>("/admin/hub-requests"),
  });
  const hubsQ = useQuery({
    queryKey: ["admin-hubs"],
    queryFn: () => apiFetch<Hub[]>("/admin/hubs"),
  });
  const teachersQ = useQuery({
    queryKey: ["admin-teachers"],
    queryFn: () => apiFetch<PaginatedResponse<User>>("/admin/teachers"),
  });
  const studentsQ = useQuery({
    queryKey: ["admin-students"],
    queryFn: () => apiFetch<PaginatedResponse<User>>("/admin/students"),
  });
  const eventsQ = useQuery({
    queryKey: ["admin-events"],
    queryFn: () => apiFetch<CampusEvent[]>("/admin/events"),
  });
  const videosQ = useQuery({
    queryKey: ["admin-videos"],
    queryFn: () => apiFetch<SkillVideo[]>("/admin/videos"),
  });

  const reviewVideoMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "approve" | "reject" }) =>
      apiFetch(`/admin/videos/${id}/${action}`, {
        method: "POST",
        body: JSON.stringify({
          admin_remarks: action === "approve" ? "Approved for public feed" : "Did not meet quality guidelines",
        }),
      }),
    onSuccess: () => {
      setFeedback("Skill video review updated.");
      queryClient.invalidateQueries({ queryKey: ["admin-videos"] });
    },
  });

  const deleteVideoMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/videos/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      setFeedback("Skill video deleted.");
      queryClient.invalidateQueries({ queryKey: ["admin-videos"] });
    },
  });

  const reviewHubReqMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "approve" | "reject" }) =>
      apiFetch(`/admin/hub-requests/${id}/${action}`, {
        method: "POST",
        body: JSON.stringify({ admin_remarks: action === "approve" ? "Approved by admin" : "Declined by admin" }),
      }),
    onSuccess: () => {
      setFeedback("Hub request reviewed.");
      queryClient.invalidateQueries({ queryKey: ["admin-hub-requests"] });
      queryClient.invalidateQueries({ queryKey: ["admin-hubs"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
    },
  });

  const createHubMutation = useMutation({
    mutationFn: () =>
      apiFetch("/admin/hubs", {
        method: "POST",
        body: JSON.stringify({ name: hubName, category: hubCat, description: hubDesc }),
      }),
    onSuccess: () => {
      setHubName("");
      setHubCat("");
      setHubDesc("");
      setFeedback("Learning Hub created.");
      queryClient.invalidateQueries({ queryKey: ["admin-hubs"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
    },
  });

  const assignTeacherMutation = useMutation({
    mutationFn: () => apiFetch(`/admin/hubs/${assignHubId}/teachers/${assignTeacherId}`, { method: "POST" }),
    onSuccess: () => {
      setFeedback("Teacher assigned to hub.");
      queryClient.invalidateQueries({ queryKey: ["admin-hubs"] });
    },
  });

  const createEventMutation = useMutation({
    mutationFn: async () => {
      let posterKey: string | undefined;
      if (evPoster) {
        const up = await uploadFileWithPresign("events", evPoster);
        posterKey = up.object_key;
      }
      return apiFetch("/admin/events", {
        method: "POST",
        body: JSON.stringify({
          title: evTitle,
          organizer: evOrg,
          category: evCat,
          event_date: evDate,
          start_time: "10:00:00",
          end_time: "16:00:00",
          venue: evVenue,
          description: evDesc,
          registration_url: evRegUrl || undefined,
          poster_key: posterKey,
          status: "PUBLISHED",
        }),
      });
    },
    onSuccess: () => {
      setEvTitle("");
      setEvOrg("");
      setEvVenue("");
      setEvDesc("");
      setEvRegUrl("");
      setEvPoster(null);
      setFeedback("Campus Event published.");
      queryClient.invalidateQueries({ queryKey: ["admin-events"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
    },
  });

  const deleteEventMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/admin/events/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      setFeedback("Campus Event deleted.");
      queryClient.invalidateQueries({ queryKey: ["admin-events"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
    },
  });

  const deleteUserMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/admin/users/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      setFeedback("User removed.");
      queryClient.invalidateQueries({ queryKey: ["admin-students"] });
      queryClient.invalidateQueries({ queryKey: ["admin-teachers"] });
      queryClient.invalidateQueries({ queryKey: ["admin-stats"] });
    },
  });

  return (
    <AppShell>
      <RoleGuard allowedRoles={["ADMIN"]}>
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-[#0f294a]">Admin Platform Console</h1>
            <p className="text-sm text-slate-600">Manage Learning Hubs, teacher assignments, hub requests, events, and users.</p>
          </div>

          {feedback && <SuccessBanner message={feedback} />}

          {statsQ.data && (
            <div className="grid gap-4 grid-cols-2 lg:grid-cols-6">
              <Card><p className="text-xs text-slate-500">Students</p><p className="text-2xl font-bold text-[#0f294a]">{statsQ.data.total_students}</p></Card>
              <Card><p className="text-xs text-slate-500">Teachers</p><p className="text-2xl font-bold text-[#0f294a]">{statsQ.data.total_teachers}</p></Card>
              <Card><p className="text-xs text-slate-500">Hubs</p><p className="text-2xl font-bold text-[#0f294a]">{statsQ.data.total_hubs}</p></Card>
              <Card><p className="text-xs text-slate-500">Events</p><p className="text-2xl font-bold text-[#0f294a]">{statsQ.data.total_events}</p></Card>
              <Card><p className="text-xs text-slate-500">Pending Hubs</p><p className="text-2xl font-bold text-amber-600">{statsQ.data.pending_hub_requests}</p></Card>
              <Card><p className="text-xs text-slate-500">Memberships</p><p className="text-2xl font-bold text-[#0f294a]">{statsQ.data.active_memberships}</p></Card>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant={tab === "hub-requests" ? "primary" : "outline"} onClick={() => setTab("hub-requests")}>Hub Requests</Button>
            <Button size="sm" variant={tab === "videos" ? "primary" : "outline"} onClick={() => setTab("videos")}>Skill Videos Review</Button>
            <Button size="sm" variant={tab === "hubs" ? "primary" : "outline"} onClick={() => setTab("hubs")}>Learning Hubs &amp; Teachers</Button>
            <Button size="sm" variant={tab === "events" ? "primary" : "outline"} onClick={() => setTab("events")}>Campus Events</Button>
            <Button size="sm" variant={tab === "users" ? "primary" : "outline"} onClick={() => setTab("users")}>Users</Button>
          </div>

          {tab === "videos" && (
            <div className="space-y-4">
              {videosQ.isLoading ? (
                <LoadingState />
              ) : (videosQ.data?.length || 0) === 0 ? (
                <EmptyState title="No skill videos submitted yet" />
              ) : (
                videosQ.data?.map((v) => (
                  <Card key={v.id} className="grid gap-4 md:grid-cols-3 items-center">
                    <div className="aspect-video overflow-hidden rounded-lg bg-black">
                      {v.is_embed ? (
                        <iframe
                          src={v.video_url}
                          className="h-full w-full border-0"
                          allow="autoplay; encrypted-media; fullscreen"
                          allowFullScreen
                        />
                      ) : (
                        <video src={v.video_url} controls className="h-full w-full" />
                      )}
                    </div>
                    <div className="md:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <CardTitle>{v.title}</CardTitle>
                          <Badge variant={v.status === "APPROVED" ? "green" : v.status === "REJECTED" ? "red" : "amber"}>
                            {v.status}
                          </Badge>
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          Uploaded by {v.uploader_name} · {v.skill_name} ({v.category})
                        </p>
                        {v.description && <p className="text-sm text-slate-700 mt-2">{v.description}</p>}
                      </div>
                      <div className="flex flex-wrap gap-2 shrink-0">
                        {v.status === "PENDING" && (
                          <>
                            <Button size="sm" onClick={() => reviewVideoMutation.mutate({ id: v.id, action: "approve" })}>
                              Approve &amp; Publish
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => reviewVideoMutation.mutate({ id: v.id, action: "reject" })}>
                              Reject
                            </Button>
                          </>
                        )}
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => {
                            if (confirm(`Delete "${v.title}"?`)) deleteVideoMutation.mutate(v.id);
                          }}
                          disabled={deleteVideoMutation.isPending}
                        >
                          Delete
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))
              )}
            </div>
          )}

          {tab === "hub-requests" && (
            <div className="space-y-3">
              {hubReqsQ.isLoading ? (
                <LoadingState />
              ) : (hubReqsQ.data?.length || 0) === 0 ? (
                <EmptyState title="No hub requests" />
              ) : (
                hubReqsQ.data?.map((r) => (
                  <Card key={r.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <CardTitle>{r.proposed_name}</CardTitle>
                        <Badge variant={r.status === "APPROVED" ? "green" : r.status === "REJECTED" ? "red" : "amber"}>
                          {r.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-500">Requested by {r.requester_name} · {r.category}</p>
                      <p className="mt-1 text-sm text-slate-700">{r.justification}</p>
                    </div>
                    {r.status === "PENDING" && (
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => reviewHubReqMutation.mutate({ id: r.id, action: "approve" })}>Approve</Button>
                        <Button size="sm" variant="danger" onClick={() => reviewHubReqMutation.mutate({ id: r.id, action: "reject" })}>Reject</Button>
                      </div>
                    )}
                  </Card>
                ))
              )}
            </div>
          )}

          {tab === "hubs" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="space-y-3">
                <CardTitle>Create Learning Hub</CardTitle>
                {createHubMutation.error && <ErrorState message={(createHubMutation.error as Error).message} />}
                <Input placeholder="Hub Name" value={hubName} onChange={(e) => setHubName(e.target.value)} />
                <Input placeholder="Category" value={hubCat} onChange={(e) => setHubCat(e.target.value)} />
                <textarea rows={2} className="w-full rounded-lg border border-slate-300 p-2.5 text-sm" placeholder="Description" value={hubDesc} onChange={(e) => setHubDesc(e.target.value)} />
                <Button size="sm" onClick={() => createHubMutation.mutate()} disabled={!hubName || !hubCat || !hubDesc}>Create Hub</Button>
              </Card>

              <Card className="space-y-3">
                <CardTitle>Assign Teacher to Hub</CardTitle>
                {assignTeacherMutation.error && <ErrorState message={(assignTeacherMutation.error as Error).message} />}
                <select value={assignHubId} onChange={(e) => setAssignHubId(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                  <option value="">Select Hub...</option>
                  {hubsQ.data?.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                </select>
                <select value={assignTeacherId} onChange={(e) => setAssignTeacherId(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                  <option value="">Select Teacher...</option>
                  {teachersQ.data?.items.map((t) => <option key={t.id} value={t.id}>{t.full_name} ({t.email})</option>)}
                </select>
                <Button size="sm" onClick={() => assignTeacherMutation.mutate()} disabled={!assignHubId || !assignTeacherId}>Assign Teacher</Button>
              </Card>
            </div>
          )}

          {tab === "events" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="space-y-3">
                <CardTitle>Publish Campus Event</CardTitle>
                {createEventMutation.error && <ErrorState message={(createEventMutation.error as Error).message} />}
                <Input placeholder="Event Title" value={evTitle} onChange={(e) => setEvTitle(e.target.value)} />
                <div className="grid grid-cols-2 gap-3">
                  <Input placeholder="Organizer" value={evOrg} onChange={(e) => setEvOrg(e.target.value)} />
                  <select value={evCat} onChange={(e) => setEvCat(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                    <option value="Hackathons">Hackathons</option>
                    <option value="Workshops">Workshops</option>
                    <option value="Seminars">Seminars</option>
                    <option value="Career events">Career events</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Input type="date" value={evDate} onChange={(e) => setEvDate(e.target.value)} />
                  <Input placeholder="Venue" value={evVenue} onChange={(e) => setEvVenue(e.target.value)} />
                </div>
                <Input placeholder="Registration URL (optional, https://...)" value={evRegUrl} onChange={(e) => setEvRegUrl(e.target.value)} />
                <textarea rows={2} className="w-full rounded-lg border border-slate-300 p-2.5 text-sm" placeholder="Event description..." value={evDesc} onChange={(e) => setEvDesc(e.target.value)} />
                <div className="space-y-1">
                  <label className="block text-sm font-medium text-slate-700">
                    Event Poster / Image (optional, .jpg / .png / .webp)
                  </label>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setEvPoster(e.target.files?.[0] || null)}
                    className="text-xs text-slate-600"
                  />
                </div>
                <Button size="sm" onClick={() => createEventMutation.mutate()} disabled={!evTitle || !evOrg || !evDate || !evVenue || !evDesc || createEventMutation.isPending}>
                  {createEventMutation.isPending ? "Publishing..." : "Publish Event"}
                </Button>
              </Card>

              <Card className="space-y-2">
                <CardTitle>Existing Events ({eventsQ.data?.length || 0})</CardTitle>
                {eventsQ.data?.map((ev) => (
                  <div key={ev.id} className="flex items-center justify-between rounded-lg bg-slate-50 p-3 text-sm">
                    <div>
                      <p className="font-medium text-[#0f294a]">{ev.title}</p>
                      <p className="text-xs text-slate-500">{ev.event_date} · {ev.venue}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant={ev.status === "PUBLISHED" ? "green" : "default"}>{ev.status}</Badge>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => {
                          if (confirm(`Delete "${ev.title}"?`)) deleteEventMutation.mutate(ev.id);
                        }}
                        disabled={deleteEventMutation.isPending}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                ))}
              </Card>
            </div>
          )}

          {tab === "users" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardTitle className="mb-3">Students ({studentsQ.data?.total || 0})</CardTitle>
                <div className="space-y-2">
                  {studentsQ.data?.items.map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 p-2.5 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium truncate">{s.full_name}</p>
                        <p className="text-xs text-slate-500 truncate">{s.email}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant={s.status === "ACTIVE" ? "green" : "red"}>{s.status}</Badge>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => {
                            if (confirm(`Remove student "${s.full_name}" (${s.email})?`)) {
                              deleteUserMutation.mutate(s.id);
                            }
                          }}
                          disabled={deleteUserMutation.isPending}
                        >
                          Remove
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
              <Card>
                <CardTitle className="mb-3">Teachers ({teachersQ.data?.total || 0})</CardTitle>
                <div className="space-y-2">
                  {teachersQ.data?.items.map((t) => (
                    <div key={t.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 p-2.5 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium truncate">{t.full_name}</p>
                        <p className="text-xs text-slate-500 truncate">{t.email}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant={t.status === "ACTIVE" ? "green" : "red"}>{t.status}</Badge>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => {
                            if (confirm(`Remove teacher "${t.full_name}" (${t.email})?`)) {
                              deleteUserMutation.mutate(t.id);
                            }
                          }}
                          disabled={deleteUserMutation.isPending}
                        >
                          Remove
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          )}
        </div>
      </RoleGuard>
    </AppShell>
  );
}
