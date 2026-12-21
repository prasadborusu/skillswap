"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, Calendar, ExternalLink, MapPin } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { EmptyState, LoadingState } from "@/components/ui/StateFeedback";
import { apiFetch } from "@/lib/api";
import type { CampusEvent, PaginatedResponse } from "@/types";

const CATEGORIES = [
  "",
  "Hackathons",
  "Workshops",
  "Seminars",
  "Technical competitions",
  "Cultural events",
  "Club activities",
  "Career events",
];

export default function EventsPage() {
  const queryClient = useQueryClient();
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");

  const eventsQ = useQuery({
    queryKey: ["events", q, category],
    queryFn: () => {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (category) params.set("category", category);
      return apiFetch<PaginatedResponse<CampusEvent>>(`/events?${params.toString()}`);
    },
  });

  const toggleSaveMutation = useMutation({
    mutationFn: ({ eventId, isSaved }: { eventId: string; isSaved: boolean }) =>
      apiFetch(`/events/${eventId}/save`, { method: isSaved ? "DELETE" : "POST" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["events"] });
    },
  });

  return (
    <AppShell>
      <RoleGuard>
        <div className="space-y-6">
          <div className="grid items-center gap-6 md:grid-cols-3 rounded-2xl bg-gradient-to-r from-indigo-700 via-purple-700 to-[#0f294a] p-6 text-white shadow-sm">
            <div className="md:col-span-2 space-y-2">
              <h1 className="text-2xl sm:text-3xl font-bold">Campus Events</h1>
              <p className="text-sm text-indigo-100">
                Discover official hackathons, workshops, seminars, and career events happening around campus.
              </p>
            </div>
            <div className="hidden md:block overflow-hidden rounded-xl border border-white/20 h-32">
              <img src="/images/events-banner.jpg" alt="Campus Events" className="h-full w-full object-cover" />
            </div>
          </div>

          <Card>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input placeholder="Search events..." value={q} onChange={(e) => setQ(e.target.value)} />
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c || "All Categories"}
                  </option>
                ))}
              </select>
            </div>
          </Card>

          {eventsQ.isLoading ? (
            <LoadingState />
          ) : (eventsQ.data?.items.length || 0) === 0 ? (
            <EmptyState title="No published events found" />
          ) : (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {eventsQ.data?.items.map((ev) => (
                <Card key={ev.id} className="p-0 overflow-hidden flex flex-col justify-between hover:shadow-md transition-shadow">
                  <div>
                    {ev.poster_url ? (
                      <div className="aspect-video w-full overflow-hidden bg-slate-100">
                        <img
                          src={ev.poster_url}
                          alt={`${ev.title} poster`}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="h-2 bg-gradient-to-r from-amber-500 via-indigo-600 to-purple-600" />
                    )}
                    <div className="p-5">
                      <div className="flex items-start justify-between gap-2">
                        <CardTitle>{ev.title}</CardTitle>
                        <Badge variant="purple">{ev.category}</Badge>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">By {ev.organizer}</p>
                      <p className="mt-3 text-sm text-slate-600 line-clamp-3">{ev.description}</p>
                      <div className="mt-4 space-y-1 text-xs text-slate-600">
                        <p className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-amber-600" />
                          {ev.event_date} · {ev.start_time.slice(0, 5)} - {ev.end_time.slice(0, 5)}
                        </p>
                        <p className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-indigo-600" />
                          {ev.venue}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="px-5 pb-5 flex items-center gap-2">
                    <Button
                      size="sm"
                      variant={ev.is_saved ? "secondary" : "outline"}
                      onClick={() => toggleSaveMutation.mutate({ eventId: ev.id, isSaved: ev.is_saved })}
                    >
                      <Bookmark className="h-3.5 w-3.5" />
                      {ev.is_saved ? "Saved" : "Save"}
                    </Button>
                    {ev.registration_url && (
                      <a href={ev.registration_url} target="_blank" rel="noreferrer" className="flex-1">
                        <Button size="sm" className="w-full bg-indigo-700 hover:bg-indigo-800">
                          Register
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Button>
                      </a>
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
