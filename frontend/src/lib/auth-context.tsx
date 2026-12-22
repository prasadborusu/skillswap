"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { API_BASE, apiFetch, clearTokens, getAccessToken, setTokens } from "@/lib/api";
import type { User, UserRole } from "@/types";

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<UserRole>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function AuthProviderInner({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [hasToken, setHasToken] = useState<boolean>(() => Boolean(getAccessToken()));

  const { data: user = null, isLoading, refetch } = useQuery<User | null>({
    queryKey: ["current-user", hasToken],
    enabled: hasToken,
    queryFn: async () => {
      if (!getAccessToken()) return null;
      try {
        return await apiFetch<User>("/users/me");
      } catch {
        clearTokens();
        setHasToken(false);
        return null;
      }
    },
    staleTime: 5 * 60_000,
  });

  const login = async (email: string, password: string): Promise<UserRole> => {
    const res = await apiFetch<{ access_token: string; refresh_token: string; role: UserRole }>(
      "/auth/login",
      {
        method: "POST",
        body: JSON.stringify({ email, password }),
      }
    );
    setTokens(res.access_token, res.refresh_token);
    setHasToken(true);
    await queryClient.invalidateQueries({ queryKey: ["current-user"] });
    return res.role;
  };

  const logout = () => {
    clearTokens();
    setHasToken(false);
    queryClient.clear();
  };

  const refreshUser = async () => {
    await refetch();
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
            gcTime: 10 * 60_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  useEffect(() => {
    const healthUrl = `${API_BASE.replace(/\/api\/v1$/, "")}/health`;
    fetch(healthUrl, { method: "GET" }).catch(() => {});
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProviderInner>{children}</AuthProviderInner>
    </QueryClientProvider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AppProviders");
  return ctx;
}
