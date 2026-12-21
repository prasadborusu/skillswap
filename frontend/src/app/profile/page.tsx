"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RoleGuard } from "@/components/layout/RoleGuard";
import { Button } from "@/components/ui/Button";
import { Card, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { ErrorState, SuccessBanner } from "@/components/ui/StateFeedback";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { ProficiencyLevel, StudentSkill } from "@/types";

export default function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const queryClient = useQueryClient();
  const [fullName, setFullName] = useState(user?.full_name || "");
  const [department, setDepartment] = useState(
    user?.student_profile?.department || user?.teacher_profile?.department || ""
  );
  const [bio, setBio] = useState(user?.student_profile?.bio || user?.teacher_profile?.bio || "");
  const [availability, setAvailability] = useState(user?.student_profile?.availability || "");
  const [feedback, setFeedback] = useState<string | null>(null);

  // Skill form
  const [skillType, setSkillType] = useState<"offered" | "wanted">("offered");
  const [skillName, setSkillName] = useState("");
  const [categoryName, setCategoryName] = useState("Programming");
  const [proficiency, setProficiency] = useState<ProficiencyLevel>("INTERMEDIATE");

  const offeredQ = useQuery({
    queryKey: ["my-offered-skills"],
    queryFn: () => apiFetch<StudentSkill[]>("/skills/offered"),
    enabled: user?.role === "STUDENT",
  });
  const wantedQ = useQuery({
    queryKey: ["my-wanted-skills"],
    queryFn: () => apiFetch<StudentSkill[]>("/skills/wanted"),
    enabled: user?.role === "STUDENT",
  });

  const updateProfileMutation = useMutation({
    mutationFn: () =>
      apiFetch("/users/profile", {
        method: "PUT",
        body: JSON.stringify({ full_name: fullName, department, bio, availability }),
      }),
    onSuccess: async () => {
      setFeedback("Profile updated.");
      await refreshUser();
    },
  });

  const addSkillMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/skills/${skillType}`, {
        method: "POST",
        body: JSON.stringify({
          skill_name: skillName,
          category_name: categoryName,
          proficiency_level: proficiency,
        }),
      }),
    onSuccess: () => {
      setSkillName("");
      setFeedback("Skill added.");
      queryClient.invalidateQueries({ queryKey: ["my-offered-skills"] });
      queryClient.invalidateQueries({ queryKey: ["my-wanted-skills"] });
    },
  });

  const removeSkillMutation = useMutation({
    mutationFn: ({ type, id }: { type: "offered" | "wanted"; id: string }) =>
      apiFetch(`/skills/${type}/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-offered-skills"] });
      queryClient.invalidateQueries({ queryKey: ["my-wanted-skills"] });
    },
  });

  return (
    <AppShell>
      <RoleGuard>
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-[#0f294a]">Profile &amp; Settings</h1>
            <p className="text-sm text-slate-600">Manage your academic profile, skills, and privacy controls.</p>
          </div>

          {feedback && <SuccessBanner message={feedback} />}
          {addSkillMutation.error && <ErrorState message={(addSkillMutation.error as Error).message} />}

          <Card className="space-y-4">
            <CardTitle>Account Information</CardTitle>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
              <Input label="Department" value={department} onChange={(e) => setDepartment(e.target.value)} />
            </div>
            {user?.role === "STUDENT" && (
              <Input label="Availability" value={availability} onChange={(e) => setAvailability(e.target.value)} placeholder="e.g., Mon/Wed 4-6 PM" />
            )}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Bio</label>
              <textarea rows={2} className="w-full rounded-lg border border-slate-300 p-2.5 text-sm" value={bio} onChange={(e) => setBio(e.target.value)} />
            </div>
            <Button onClick={() => updateProfileMutation.mutate()} disabled={updateProfileMutation.isPending}>
              Save Profile
            </Button>
          </Card>

          {user?.role === "STUDENT" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="space-y-4">
                <CardTitle>Add Skill</CardTitle>
                <div className="flex gap-2">
                  <Button size="sm" variant={skillType === "offered" ? "primary" : "outline"} onClick={() => setSkillType("offered")}>
                    I Can Teach
                  </Button>
                  <Button size="sm" variant={skillType === "wanted" ? "primary" : "outline"} onClick={() => setSkillType("wanted")}>
                    I Want to Learn
                  </Button>
                </div>
                <Input label="Skill Name" value={skillName} onChange={(e) => setSkillName(e.target.value)} placeholder="e.g., Python, React, Figma" />
                <div className="grid grid-cols-2 gap-3">
                  <Input label="Category" value={categoryName} onChange={(e) => setCategoryName(e.target.value)} />
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Proficiency</label>
                    <select
                      value={proficiency}
                      onChange={(e) => setProficiency(e.target.value as ProficiencyLevel)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="BEGINNER">Beginner</option>
                      <option value="INTERMEDIATE">Intermediate</option>
                      <option value="ADVANCED">Advanced</option>
                      <option value="EXPERT">Expert</option>
                    </select>
                  </div>
                </div>
                <Button size="sm" onClick={() => addSkillMutation.mutate()} disabled={!skillName}>
                  Add to {skillType === "offered" ? "Teach" : "Learn"} List
                </Button>
              </Card>

              <Card className="space-y-4">
                <CardTitle>My Skill Lists</CardTitle>
                <div>
                  <p className="text-xs font-semibold uppercase text-slate-500 mb-2">Skills I Can Teach</p>
                  <div className="flex flex-wrap gap-2">
                    {(offeredQ.data || []).map((s) => (
                      <span key={s.id} className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs text-emerald-800">
                        {s.skill_name} ({s.proficiency_level})
                        <button onClick={() => removeSkillMutation.mutate({ type: "offered", id: s.id })} aria-label="Remove skill">
                          <Trash2 className="h-3 w-3 text-emerald-700 hover:text-red-600" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase text-slate-500 mb-2">Skills I Want to Learn</p>
                  <div className="flex flex-wrap gap-2">
                    {(wantedQ.data || []).map((s) => (
                      <span key={s.id} className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-xs text-blue-800">
                        {s.skill_name}
                        <button onClick={() => removeSkillMutation.mutate({ type: "wanted", id: s.id })} aria-label="Remove skill">
                          <Trash2 className="h-3 w-3 text-blue-700 hover:text-red-600" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              </Card>
            </div>
          )}
        </div>
      </RoleGuard>
    </AppShell>
  );
}
