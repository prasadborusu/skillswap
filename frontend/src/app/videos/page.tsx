"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, Play, Plus, Upload, Video, X } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { EmptyState, ErrorState, LoadingState, SuccessBanner } from "@/components/ui/StateFeedback";
import { apiFetch, uploadFileWithPresign } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatDate } from "@/lib/utils";
import type { PaginatedResponse, SkillVideo } from "@/types";

const CHIPS = ["All", "My Uploads", "Programming", "AI & ML", "Design", "Communication", "Academics"];

function SkillVideosContent() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const [selectedChip, setSelectedChip] = useState("All");
  const [activeVideo, setActiveVideo] = useState<SkillVideo | null>(null);
  const [showUpload, setShowUpload] = useState(false);

  const urlQuery = searchParams.get("q") || "";
  const urlUpload = searchParams.get("upload") === "1";

  useEffect(() => {
    if (urlUpload) setShowUpload(true);
  }, [urlUpload]);

  // Upload modal fields
  const [title, setTitle] = useState("");
  const [skillName, setSkillName] = useState("");
  const [vidCat, setVidCat] = useState("Programming");
  const [description, setDescription] = useState("");
  const [driveUrl, setDriveUrl] = useState("");
  const [thumbFile, setThumbFile] = useState<File | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const isMyUploads = selectedChip === "My Uploads";

  const feedQ = useQuery({
    queryKey: ["skill-videos", urlQuery, selectedChip],
    queryFn: () => {
      const params = new URLSearchParams();
      if (urlQuery) params.set("q", urlQuery);
      if (selectedChip !== "All" && !isMyUploads) params.set("category", selectedChip);
      return apiFetch<PaginatedResponse<SkillVideo>>(`/videos?${params.toString()}`);
    },
    enabled: !isMyUploads,
  });

  const myVideosQ = useQuery({
    queryKey: ["my-skill-videos"],
    queryFn: () => apiFetch<SkillVideo[]>("/videos/mine"),
  });

  const watchMutation = useMutation({
    mutationFn: (id: string) => apiFetch<SkillVideo>(`/videos/${id}`),
    onSuccess: (vid) => {
      setActiveVideo(vid);
      queryClient.invalidateQueries({ queryKey: ["skill-videos"] });
    },
  });

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!driveUrl.trim()) throw new Error("Please paste a Google Drive video link");
      let thumbKey: string | undefined;
      if (thumbFile) {
        const thUp = await uploadFileWithPresign("resources", thumbFile);
        thumbKey = thUp.object_key;
      }
      return apiFetch<SkillVideo>("/videos", {
        method: "POST",
        body: JSON.stringify({
          title,
          skill_name: skillName,
          category: vidCat,
          description,
          external_url: driveUrl.trim(),
          thumbnail_key: thumbKey,
        }),
      });
    },
    onSuccess: () => {
      setFeedback("Video submitted! It will appear in Skill Exchange once approved by an Admin.");
      setShowUpload(false);
      setTitle("");
      setSkillName("");
      setDescription("");
      setDriveUrl("");
      setThumbFile(null);
      setSelectedChip("My Uploads");
      queryClient.invalidateQueries({ queryKey: ["my-skill-videos"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/videos/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      setFeedback("Video deleted.");
      setActiveVideo(null);
      queryClient.invalidateQueries({ queryKey: ["my-skill-videos"] });
      queryClient.invalidateQueries({ queryKey: ["skill-videos"] });
    },
  });

  const videos = isMyUploads ? myVideosQ.data || [] : feedQ.data?.items || [];
  const loading = isMyUploads ? myVideosQ.isLoading : feedQ.isLoading;

  return (
    <div className="space-y-5">
      {/* YouTube-style Sticky Category Chip Bar */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {CHIPS.map((chip) => {
            const active = selectedChip === chip;
            return (
              <button
                key={chip}
                onClick={() => setSelectedChip(chip)}
                className={`shrink-0 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-[#0f294a] text-white"
                    : "bg-slate-200/70 text-slate-800 hover:bg-slate-300/70"
                }`}
              >
                {chip}
              </button>
            );
          })}
        </div>
        <Button size="sm" onClick={() => setShowUpload(true)} className="shrink-0 rounded-full">
          <Plus className="h-4 w-4" />
          Upload Video
        </Button>
      </div>

      {feedback && <SuccessBanner message={feedback} />}

      {/* YouTube Watch View */}
      {activeVideo && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-3">
            <div className="aspect-video w-full overflow-hidden rounded-2xl bg-black shadow-sm">
              {activeVideo.is_embed ? (
                <iframe
                  key={activeVideo.id}
                  src={activeVideo.video_url}
                  className="h-full w-full border-0"
                  allow="autoplay; encrypted-media; fullscreen"
                  allowFullScreen
                />
              ) : (
                <video
                  key={activeVideo.id}
                  src={activeVideo.video_url}
                  controls
                  autoPlay
                  playsInline
                  className="h-full w-full"
                />
              )}
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900">{activeVideo.title}</h1>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-xs font-bold text-white">
                  {activeVideo.uploader_name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">{activeVideo.uploader_name}</p>
                  <p className="text-xs text-slate-500">
                    {activeVideo.uploader_department || "MBU Student"} · {activeVideo.views_count} views
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="purple">{activeVideo.skill_name}</Badge>
                <Badge variant="blue">{activeVideo.category}</Badge>
                {(user?.id === activeVideo.uploader_id || user?.role === "ADMIN") && (
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      if (confirm(`Delete "${activeVideo.title}"?`)) deleteMutation.mutate(activeVideo.id);
                    }}
                    disabled={deleteMutation.isPending}
                  >
                    Delete
                  </Button>
                )}
              </div>
            </div>
            {activeVideo.description && (
              <div className="rounded-xl bg-slate-200/60 p-3.5 text-sm text-slate-800">
                {activeVideo.description}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Up Next</h3>
              <button
                onClick={() => setActiveVideo(null)}
                className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
              >
                Close player
              </button>
            </div>
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
              {(feedQ.data?.items || [])
                .filter((v) => v.id !== activeVideo.id)
                .map((v) => (
                  <button
                    key={v.id}
                    onClick={() => watchMutation.mutate(v.id)}
                    className="flex w-full items-start gap-2.5 rounded-xl p-1.5 text-left hover:bg-slate-200/60 cursor-pointer"
                  >
                    <div className="relative aspect-video w-36 shrink-0 overflow-hidden rounded-lg bg-gradient-to-br from-[#0f294a] to-indigo-600 flex items-center justify-center text-white">
                      {v.thumbnail_url ? (
                        <img src={v.thumbnail_url} alt={v.title} className="h-full w-full object-cover" />
                      ) : (
                        <Play className="h-5 w-5" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-900 line-clamp-2">{v.title}</p>
                      <p className="text-[11px] text-slate-500 mt-1">{v.uploader_name}</p>
                      <p className="text-[11px] text-slate-500">{v.views_count} views</p>
                    </div>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* YouTube-style 3-Column Video Grid */}
      {loading ? (
        <LoadingState label="Loading Skill Exchange videos..." />
      ) : videos.length === 0 ? (
        <EmptyState
          title={isMyUploads ? "You haven't uploaded any videos yet" : "No skill videos found"}
          description="Click '+ Upload Video' to share a skill tutorial with MBU students."
        />
      ) : (
        <div className="grid gap-x-4 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
          {videos.map((v) => (
            <div key={v.id} className="group flex flex-col">
              <button
                onClick={() => (v.status === "APPROVED" ? watchMutation.mutate(v.id) : setActiveVideo(v))}
                className="text-left flex flex-col cursor-pointer"
              >
                <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-gradient-to-br from-[#0f294a] via-indigo-700 to-rose-600 flex items-center justify-center shadow-xs">
                  {v.thumbnail_url ? (
                    <img
                      src={v.thumbnail_url}
                      alt={v.title}
                      className="h-full w-full object-cover group-hover:scale-[1.02] transition-transform"
                    />
                  ) : (
                    <Video className="h-10 w-10 text-white/85 group-hover:scale-110 transition-transform" />
                  )}
                  <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-medium text-white">
                    {v.skill_name}
                  </span>
                  {isMyUploads && (
                    <span
                      className={`absolute top-2 left-2 rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        v.status === "APPROVED"
                          ? "bg-emerald-600 text-white"
                          : v.status === "REJECTED"
                          ? "bg-red-600 text-white"
                          : "bg-amber-400 text-slate-900"
                      }`}
                    >
                      {v.status}
                    </span>
                  )}
                </div>

                <div className="mt-3 flex gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-xs font-bold text-white">
                    {v.uploader_name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-900 line-clamp-2 leading-snug group-hover:text-blue-700">
                      {v.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600">{v.uploader_name}</p>
                    <p className="text-xs text-slate-500 flex items-center gap-1">
                      <Eye className="h-3 w-3" /> {v.views_count} views · {formatDate(v.created_at)}
                    </p>
                    {isMyUploads && v.admin_remarks && (
                      <p className="mt-1 text-[11px] text-amber-700">Remarks: {v.admin_remarks}</p>
                    )}
                  </div>
                </div>
              </button>
              {isMyUploads && (
                <div className="mt-2 flex justify-end">
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      if (confirm(`Delete "${v.title}"?`)) deleteMutation.mutate(v.id);
                    }}
                    disabled={deleteMutation.isPending}
                  >
                    Delete Video
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Upload Modal */}
      {showUpload && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <Card className="w-full max-w-lg space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">Upload a Skill Video</CardTitle>
              <button onClick={() => setShowUpload(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Videos are reviewed by an Admin before becoming public to all MBU students.
            </p>
            {uploadMutation.error && <ErrorState message={(uploadMutation.error as Error).message} />}
            <Input label="Video Title" placeholder="e.g., Build a REST API in Python" value={title} onChange={(e) => setTitle(e.target.value)} />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Skill Taught" placeholder="e.g., FastAPI, React" value={skillName} onChange={(e) => setSkillName(e.target.value)} />
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Category</label>
                <select
                  value={vidCat}
                  onChange={(e) => setVidCat(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {CHIPS.filter((c) => c !== "All" && c !== "My Uploads").map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
              <textarea
                rows={2}
                className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
                placeholder="What will students learn from this video?"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Input
                label="Google Drive Video Link"
                placeholder="https://drive.google.com/file/d/.../view?usp=sharing"
                value={driveUrl}
                onChange={(e) => setDriveUrl(e.target.value)}
              />
              <p className="text-[11px] text-slate-500">
                Set your Google Drive file sharing to <strong>Anyone with the link can view</strong> so classmates can play it.
              </p>
            </div>
            <div className="space-y-1">
              <label className="block text-sm font-medium text-slate-700">Thumbnail Image (optional, .jpg/.png)</label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setThumbFile(e.target.files?.[0] || null)}
                className="text-xs text-slate-600"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setShowUpload(false)}>Cancel</Button>
              <Button
                disabled={!title || !skillName || !driveUrl.trim() || uploadMutation.isPending}
                onClick={() => uploadMutation.mutate()}
              >
                <Upload className="h-4 w-4" />
                {uploadMutation.isPending ? "Submitting..." : "Submit for Approval"}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

export default function SkillVideosPage() {
  return (
    <AppShell>
      <RoleGuard>
        <Suspense fallback={<LoadingState label="Loading Skill Exchange..." />}>
          <SkillVideosContent />
        </Suspense>
      </RoleGuard>
    </AppShell>
  );
}
