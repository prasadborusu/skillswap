"use client";

import React, { useState } from "react";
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

const resetSchema = z.object({
  code: z.string().min(4, "Enter the verification code from your email"),
  new_password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Z]/, "Must include at least one uppercase letter")
    .regex(/[a-z]/, "Must include at least one lowercase letter")
    .regex(/[0-9]/, "Must include at least one number"),
});

type ResetForm = z.infer<typeof resetSchema>;

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [step, setStep] = useState<"request" | "confirm">("request");
  const [sending, setSending] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetForm>({ resolver: zodResolver(resetSchema) });

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    setSuccessMsg(null);
    setSending(true);
    try {
      const res = await apiFetch<{ message: string }>("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      setSuccessMsg(res.message);
      setStep("confirm");
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Failed to send reset code");
    } finally {
      setSending(false);
    }
  };

  const handleResetPassword = async (data: ResetForm) => {
    setServerError(null);
    setSuccessMsg(null);
    try {
      const res = await apiFetch<{ message: string }>("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          code: data.code,
          new_password: data.new_password,
        }),
      });
      setSuccessMsg(res.message);
      setTimeout(() => router.push("/login"), 1400);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Failed to reset password");
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-md py-10">
        <Card>
          <CardTitle className="text-xl">Reset Your Password</CardTitle>
          <p className="mt-1 text-sm text-slate-500">
            {step === "request"
              ? "Enter your account email and Amazon Cognito will send you a 6-digit reset code."
              : `Enter the verification code sent to ${email} and choose a new password.`}
          </p>

          {step === "request" ? (
            <form key="forgot-request" onSubmit={handleRequestCode} className="mt-6 space-y-4">
              {serverError && <ErrorState message={serverError} />}
              <Input
                label="Email"
                type="email"
                placeholder="you@mbu.asia"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <Button type="submit" className="w-full" disabled={sending || !email.trim()}>
                {sending ? "Sending code..." : "Send Reset Code"}
              </Button>
            </form>
          ) : (
            <form key="forgot-confirm" onSubmit={handleSubmit(handleResetPassword)} className="mt-6 space-y-4">
              {serverError && <ErrorState message={serverError} />}
              {successMsg && <SuccessBanner message={successMsg} />}
              <Input
                label="Verification Code"
                placeholder="123456"
                error={errors.code?.message}
                {...register("code")}
              />
              <Input
                label="New Password"
                type="password"
                placeholder="Min 8 chars, upper, lower & number"
                error={errors.new_password?.message}
                {...register("new_password")}
              />
              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? "Resetting password..." : "Reset Password"}
              </Button>
            </form>
          )}

          <p className="mt-4 text-center text-sm text-slate-600">
            Remembered your password?{" "}
            <Link href="/login" className="font-medium text-blue-700 hover:underline">
              Back to Sign in
            </Link>
          </p>
        </Card>
      </div>
    </AppShell>
  );
}
