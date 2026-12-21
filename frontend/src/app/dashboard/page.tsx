"use client";

import React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Compass,
  PlayCircle,
  Sparkles,
  Upload,
  UserPlus,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardTitle } from "@/components/ui/Card";
import { LoadingState } from "@/components/ui/StateFeedback";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { CampusEvent, Hub, PaginatedResponse, SkillVideo } from "@/types";

export default function StudentDashboardPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const videosQ = useQuery({
    queryKey: ["dashboard-videos"],
    queryFn: () => apiFetch<PaginatedResponse<SkillVideo>>("/videos?page_size=3"),
  });
  const hubsQ = useQuery({
    queryKey: ["dashboard-hubs"],
    queryFn: () => apiFetch<PaginatedResponse<Hub>>("/hubs?page_size=4"),
  });
  const eventsQ = useQuery({
    queryKey: ["dashboard-events"],
    queryFn: () => apiFetch<PaginatedResponse<CampusEvent>>("/events?upcoming_only=true&page_size=3"),
  });

  const joinHubMutation = useMutation({
    mutationFn: (hubId: string) => apiFetch(`/hubs/${hubId}/join`, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["dashboard-hubs"] }),
  });

  const videos = videosQ.data?.items || [];
  const hubs = hubsQ.data?.items || [];
  const events = eventsQ.data?.items || [];

  return (
    <AppShell>
      <RoleGuard allowedRoles={["STUDENT"]}>
        <div className="space-y-6">
          {/* Warm Welcome Hero */}
          <div className="grid items-center gap-6 md:grid-cols-3 rounded-2xl bg-gradient-to-r from-[#0f294a] via-blue-800 to-indigo-700 p-6 sm:p-8 text-white shadow-sm">
            <div className="md:col-span-2 space-y-3">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-blue-100">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" /> Welcome to MBU SkillSwap
              </span>
              <h1 className="text-2xl sm:text-3xl font-bold leading-tight">
                Hey {user?.full_name}, ready to learn &amp; share today?
              </h1>
              <p className="text-sm text-blue-100 max-w-xl">
                Watch short skill tutorials from classmates, share your own expertise via video, and join active MBU Learning Hubs.
              </p>
              <div className="flex flex-wrap gap-3 pt-1">
                <Link href="/videos">
                  <Button size="lg" variant="amber">
                    <PlayCircle className="h-4 w-4" />
                    Explore Skill Exchange
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/profile">
                  <Button size="lg" variant="white" className="bg-white/15 text-white hover:bg-white/25">
                    <UserPlus className="h-4 w-4" />
                    Update My Skills
                  </Button>
                </Link>
              </div>
            </div>
            <div className="hidden md:block overflow-hidden rounded-xl border border-white/20 bg-white/10 h-44">
              <img
                src="/images/hero-campus.jpg"
                alt="MBU students collaborating"
                className="h-full w-full object-cover"
              />
            </div>
          </div>

          {/* Actionable Quick-Start Tiles */}
          <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
            <Link href="/videos" className="group">
              <Card className="h-full border-t-4 border-t-rose-500 hover:shadow-md transition-all">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600 mb-3 group-hover:scale-105 transition-transform">
                  <Upload className="h-5 w-5" />
                </div>
                <p className="font-semibold text-sm text-[#0f294a]">Share a Skill Video</p>
                <p className="text-xs text-slate-500 mt-1">Teach peers in 2–5 mins</p>
              </Card>
            </Link>
            <Link href="/hubs" className="group">
              <Card className="h-full border-t-4 border-t-emerald-500 hover:shadow-md transition-all">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 mb-3 group-hover:scale-105 transition-transform">
                  <BookOpen className="h-5 w-5" />
                </div>
                <p className="font-semibold text-sm text-[#0f294a]">Join Learning Hubs</p>
                <p className="text-xs text-slate-500 mt-1">{hubsQ.data?.total || 0} active communities</p>
              </Card>
            </Link>
            <Link href="/events" className="group">
              <Card className="h-full border-t-4 border-t-amber-500 hover:shadow-md transition-all">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 mb-3 group-hover:scale-105 transition-transform">
                  <Calendar className="h-5 w-5" />
                </div>
                <p className="font-semibold text-sm text-[#0f294a]">Campus Events</p>
                <p className="text-xs text-slate-500 mt-1">{eventsQ.data?.total || 0} upcoming events</p>
              </Card>
            </Link>
            <Link href="/profile" className="group">
              <Card className="h-full border-t-4 border-t-blue-600 hover:shadow-md transition-all">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 mb-3 group-hover:scale-105 transition-transform">
                  <Compass className="h-5 w-5" />
                </div>
                <p className="font-semibold text-sm text-[#0f294a]">Your Skill Profile</p>
                <p className="text-xs text-slate-500 mt-1">Showcase what you know</p>
              </Card>
            </Link>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            {/* Featured Skill Videos */}
            <div className="lg:col-span-2 space-y-6">
              <Card>
                <div className="flex items-center justify-between mb-4">
                  <CardTitle className="flex items-center gap-2">
                    <PlayCircle className="h-5 w-5 text-rose-600" />
                    Latest Skill Exchange Videos
                  </CardTitle>
                  <Link href="/videos" className="text-xs font-semibold text-blue-700 hover:underline">
                    Open Skill Exchange →
                  </Link>
                </div>

                {videosQ.isLoading ? (
                  <LoadingState />
                ) : videos.length === 0 ? (
                  <div className="rounded-xl bg-gradient-to-br from-rose-50 via-white to-indigo-50 border border-rose-200/70 p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div>
                      <p className="font-semibold text-[#0f294a]">Be the first creator on MBU SkillSwap!</p>
                      <p className="text-xs text-slate-600 mt-1">
                        Record a quick coding, design, or exam-prep tip. Once approved by an Admin, every student can learn from it.
                      </p>
                    </div>
                    <Link href="/videos" className="shrink-0">
                      <Button size="sm" className="bg-rose-600 hover:bg-rose-700">
                        <Upload className="h-3.5 w-3.5" />
                        Upload Video
                      </Button>
                    </Link>
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-3">
                    {videos.map((v) => (
                      <Link key={v.id} href="/videos" className="group block rounded-xl border border-slate-200 overflow-hidden hover:shadow-sm">
                        <div className="aspect-video bg-gradient-to-br from-[#0f294a] to-rose-600 flex items-center justify-center text-white">
                          {v.thumbnail_url ? (
                            <img src={v.thumbnail_url} alt={v.title} className="h-full w-full object-cover" />
                          ) : (
                            <PlayCircle className="h-8 w-8 group-hover:scale-110 transition-transform" />
                          )}
                        </div>
                        <div className="p-3">
                          <p className="text-xs font-semibold text-[#0f294a] line-clamp-1">{v.title}</p>
                          <p className="text-[11px] text-slate-500 mt-0.5">{v.uploader_name}</p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </Card>

              {/* Learning Hubs to Join */}
              <Card>
                <div className="flex items-center justify-between mb-4">
                  <CardTitle className="flex items-center gap-2">
                    <BookOpen className="h-5 w-5 text-emerald-600" />
                    Popular Learning Hubs
                  </CardTitle>
                  <Link href="/hubs" className="text-xs font-semibold text-blue-700 hover:underline">
                    Browse all →
                  </Link>
                </div>
                {hubsQ.isLoading ? (
                  <LoadingState />
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {hubs.map((hub) => (
                      <div key={hub.id} className="rounded-xl border border-slate-200 p-4 flex flex-col justify-between bg-slate-50/40">
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <Link href={`/hubs/${hub.id}`} className="font-semibold text-sm text-[#0f294a] hover:underline">
                              {hub.name}
                            </Link>
                            <Badge variant="teal">{hub.category}</Badge>
                          </div>
                          <p className="text-xs text-slate-600 mt-1.5 line-clamp-2">{hub.description}</p>
                        </div>
                        <div className="mt-3 flex items-center justify-between">
                          <span className="flex items-center gap-1 text-xs text-slate-500">
                            <Users className="h-3.5 w-3.5 text-emerald-600" /> {hub.member_count} members
                          </span>
                          {hub.is_member ? (
                            <Link href={`/hubs/${hub.id}`}>
                              <Button size="sm" variant="secondary">Open</Button>
                            </Link>
                          ) : (
                            <Button size="sm" onClick={() => joinHubMutation.mutate(hub.id)}>
                              Join Hub
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>

            {/* Upcoming Campus Events */}
            <div className="space-y-6">
              <Card>
                <div className="flex items-center justify-between mb-4">
                  <CardTitle className="flex items-center gap-2">
                    <Calendar className="h-5 w-5 text-amber-600" />
                    Upcoming Campus Events
                  </CardTitle>
                  <Link href="/events" className="text-xs font-semibold text-blue-700 hover:underline">
                    See all
                  </Link>
                </div>
                {events.length === 0 ? (
                  <p className="text-xs text-slate-500">No upcoming events right now.</p>
                ) : (
                  <div className="space-y-3">
                    {events.map((ev) => (
                      <Link
                        key={ev.id}
                        href="/events"
                        className="block rounded-xl border border-amber-200/80 bg-amber-50/40 p-3.5 hover:bg-amber-50 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-[#0f294a]">{ev.title}</p>
                          <Badge variant="amber">{ev.category}</Badge>
                        </div>
                        <p className="text-xs text-slate-600 mt-1">{ev.organizer}</p>
                        <p className="text-[11px] font-medium text-amber-800 mt-2">
                          {ev.event_date} · {ev.venue}
                        </p>
                      </Link>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          </div>
        </div>
      </RoleGuard>
    </AppShell>
  );
}
