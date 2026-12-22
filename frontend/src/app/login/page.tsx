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
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

const loginSchema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

type LoginForm = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [needsVerificationEmail, setNeedsVerificationEmail] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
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
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema) });

  const onSubmit = async (data: LoginForm) => {
    setServerError(null);
    setVerifyMsg(null);
    try {
      const role = await login(data.email, data.password);
      if (role === "ADMIN") router.push("/admin");
      else if (role === "TEACHER") router.push("/teacher");
      else router.push("/dashboard");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to sign in";
      if (msg.includes("EMAIL_NOT_VERIFIED")) {
        setNeedsVerificationEmail(data.email.toLowerCase());
        setServerError("Your email is not verified yet. Enter the code sent to your inbox.");
      } else {
        setServerError(msg);
      }
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!needsVerificationEmail) return;
    setServerError(null);
    try {
      const res = await apiFetch<{ message: string }>("/auth/confirm", {
        method: "POST",
        body: JSON.stringify({ email: needsVerificationEmail, code }),
      });
      setVerifyMsg(res.message);
      setNeedsVerificationEmail(null);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Verification failed");
    }
  };

  const handleResend = async () => {
    if (!needsVerificationEmail || resendCooldown > 0 || resending) return;
    setServerError(null);
    setResending(true);
    try {
      const res = await apiFetch<{ message: string }>("/auth/resend-code", {
        method: "POST",
        body: JSON.stringify({ email: needsVerificationEmail }),
      });
      setVerifyMsg(res.message);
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
          <CardTitle className="text-xl">Sign in to SkillSwap</CardTitle>
          <p className="mt-1 text-sm text-slate-500">
            Access your Skill Exchange, Learning Hubs, and Campus Events.
          </p>

          {needsVerificationEmail ? (
            <form key="verify-login-form" onSubmit={handleVerify} className="mt-6 space-y-4">
              {serverError && <ErrorState message={serverError} />}
              {verifyMsg && <SuccessBanner message={verifyMsg} />}
              <Input
                label={`Verification Code for ${needsVerificationEmail}`}
                placeholder="123456"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
              <Button type="submit" className="w-full" disabled={!code}>
                Verify Email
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
          ) : (
            <form key="login-form" onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
              {serverError && <ErrorState message={serverError} />}
              {verifyMsg && <SuccessBanner message={verifyMsg} />}
              <Input
                label="Email"
                type="email"
                placeholder="you@university.edu"
                error={errors.email?.message}
                {...register("email")}
              />
              <Input
                label="Password"
                type="password"
                placeholder="••••••••"
                error={errors.password?.message}
                {...register("password")}
              />
              <div className="flex justify-end">
                <Link href="/forgot-password" className="text-xs font-medium text-blue-700 hover:underline">
                  Forgot password?
                </Link>
              </div>
              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? "Signing in..." : "Sign in"}
              </Button>
            </form>
          )}

          <p className="mt-4 text-center text-sm text-slate-600">
            New student?{" "}
            <Link href="/register" className="font-medium text-blue-700 hover:underline">
              Create an account
            </Link>
          </p>
        </Card>
      </div>
    </AppShell>
  );
}
