"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/Button";
import { Card, CardTitle } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { ErrorState, SuccessBanner } from "@/components/ui/StateFeedback";
import { apiFetch, setTokens } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

const registerSchema = z.object({
  full_name: z.string().min(2, "Full name is required"),
  email: z
    .string()
    .email("Enter a valid university email")
    .refine((val) => val.toLowerCase().endsWith("@mbu.asia"), {
      message: "Student accounts must end with @mbu.asia",
    }),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Z]/, "Must include at least one uppercase letter")
    .regex(/[a-z]/, "Must include at least one lowercase letter")
    .regex(/[0-9]/, "Must include at least one number"),
  department: z.string().min(2, "Department is required"),
  year_of_study: z.coerce.number().min(1).max(8),
});

type RegisterForm = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const { refreshUser } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [verifySuccess, setVerifySuccess] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: { year_of_study: 2 },
  });

  const onSubmit = async (data: RegisterForm) => {
    setServerError(null);
    try {
      const res = await apiFetch<{
        requires_confirmation: boolean;
        message: string;
        access_token?: string;
        refresh_token?: string;
      }>("/auth/register", {
        method: "POST",
        body: JSON.stringify({ ...data, role: "STUDENT" }),
      });

      if (res.requires_confirmation) {
        setPendingEmail(data.email.toLowerCase());
        setResendCooldown(120);
        return;
      }

      if (res.access_token && res.refresh_token) {
        setTokens(res.access_token, res.refresh_token);
        await refreshUser();
        router.push("/dashboard");
      }
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Registration failed");
    }
  };

  const handleConfirmCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingEmail) return;
    setServerError(null);
    setVerifying(true);
    try {
      const res = await apiFetch<{ message: string }>("/auth/confirm", {
        method: "POST",
        body: JSON.stringify({ email: pendingEmail, code: verifyCode }),
      });
      setVerifySuccess(res.message);
      setTimeout(() => router.push("/login"), 1200);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    if (!pendingEmail || resendCooldown > 0 || resending) return;
    setServerError(null);
    setResending(true);
    try {
      const res = await apiFetch<{ message: string }>("/auth/resend-code", {
        method: "POST",
        body: JSON.stringify({ email: pendingEmail }),
      });
      setVerifySuccess(res.message);
      setResendCooldown(120);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Could not resend code");
    } finally {
      setResending(false);
    }
  };

  const formatCooldown = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-md py-10">
        <Card>
          {pendingEmail ? (
            <>
              <CardTitle className="text-xl">Verify Your Email</CardTitle>
              <p className="mt-1 text-sm text-slate-600">
                We sent a 6-digit verification code to{" "}
                <strong>{pendingEmail}</strong>.
              </p>
              <form key="verify-form" onSubmit={handleConfirmCode} className="mt-5 space-y-4">
                {serverError && <ErrorState message={serverError} />}
                {verifySuccess && <SuccessBanner message={verifySuccess} />}
                <Input
                  label="Verification Code"
                  placeholder="123456"
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value)}
                />
                <Button type="submit" className="w-full" disabled={verifying || !verifyCode}>
                  {verifying ? "Verifying..." : "Verify & Continue to Sign In"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={handleResend}
                  disabled={resendCooldown > 0 || resending}
                >
                  {resending
                    ? "Sending..."
                    : resendCooldown > 0
                    ? `Resend available in ${formatCooldown(resendCooldown)}`
                    : "Resend Verification Code"}
                </Button>
              </form>
            </>
          ) : (
            <>
              <CardTitle className="text-xl">Create Student Account</CardTitle>
              <p className="mt-1 text-sm text-slate-500">
                Join SkillSwap to share your skills and learn from classmates.
              </p>

              <form key="register-form" onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
                {serverError && <ErrorState message={serverError} />}
                <Input label="Full Name" placeholder="Jordan Lee" error={errors.full_name?.message} {...register("full_name")} />
                <Input label="University Email (@mbu.asia)" type="email" placeholder="24102a010069@mbu.asia" error={errors.email?.message} {...register("email")} />
                <Input label="Password" type="password" placeholder="Min 8 chars, upper, lower & number" error={errors.password?.message} {...register("password")} />
                <div className="grid grid-cols-2 gap-3">
                  <Input label="Department" placeholder="Computer Science" error={errors.department?.message} {...register("department")} />
                  <Input label="Year of Study" type="number" min={1} max={8} error={errors.year_of_study?.message} {...register("year_of_study")} />
                </div>
                <Button type="submit" className="w-full" disabled={isSubmitting}>
                  {isSubmitting ? "Creating account..." : "Create Account"}
                </Button>
              </form>

              <p className="mt-4 text-center text-sm text-slate-600">
                Already registered?{" "}
                <Link href="/login" className="font-medium text-blue-700 hover:underline">
                  Sign in
                </Link>
              </p>
            </>
          )}
        </Card>
      </div>
    </AppShell>
  );
}
