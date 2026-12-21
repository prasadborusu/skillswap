"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { GraduationCap } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { Card, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { ErrorState } from "@/components/ui/StateFeedback";
import { useAuth } from "@/lib/auth-context";

const schema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

type FormValues = z.infer<typeof schema>;

export default function TeacherPortalLoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (data: FormValues) => {
    setServerError(null);
    try {
      const role = await login(data.email, data.password);
      if (role !== "TEACHER" && role !== "ADMIN") {
        setServerError("This account does not have Teacher privileges.");
        return;
      }
      router.push("/teacher");
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Failed to sign in");
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-md py-12">
        <Card className="border-t-4 border-t-indigo-600">
          <div className="flex items-center gap-2.5 text-indigo-700 mb-2">
            <GraduationCap className="h-5 w-5" />
            <span className="text-xs font-semibold uppercase tracking-wider">Mentor &amp; Teacher Portal</span>
          </div>
          <CardTitle className="text-xl">Teacher Sign In</CardTitle>
          <p className="mt-1 text-sm text-slate-500">
            Access your assigned Learning Hubs, student rosters, Q&amp;A moderation, and study sessions.
          </p>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
            {serverError && <ErrorState message={serverError} />}
            <Input label="Email" type="email" error={errors.email?.message} {...register("email")} />
            <Input label="Password" type="password" error={errors.password?.message} {...register("password")} />
            <Button type="submit" className="w-full bg-indigo-700 hover:bg-indigo-800" disabled={isSubmitting}>
              {isSubmitting ? "Signing in..." : "Enter Teacher Workspace"}
            </Button>
          </form>
        </Card>
      </div>
    </AppShell>
  );
}
