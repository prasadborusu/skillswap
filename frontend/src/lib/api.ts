const rawApiBase = (process.env.NEXT_PUBLIC_API_URL || "/api/v1").replace(/\/+$/, "");
const API_BASE =
  rawApiBase.startsWith("http") && !rawApiBase.endsWith("/api/v1")
    ? `${rawApiBase}/api/v1`
    : rawApiBase;

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("skillswap_access_token");
}

export function setTokens(access: string, refresh: string) {
  localStorage.setItem("skillswap_access_token", access);
  localStorage.setItem("skillswap_refresh_token", refresh);
}

export function clearTokens() {
  localStorage.removeItem("skillswap_access_token");
  localStorage.removeItem("skillswap_refresh_token");
}

async function tryRefreshToken(): Promise<string | null> {
  const refresh = typeof window !== "undefined" ? localStorage.getItem("skillswap_refresh_token") : null;
  if (!refresh) return null;
  const resp = await fetch(`${API_BASE}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refresh }),
  });
  if (!resp.ok) {
    clearTokens();
    return null;
  }
  const data = await resp.json();
  setTokens(data.access_token, data.refresh_token);
  return data.access_token;
}

export async function apiFetch<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const token = getAccessToken();
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const resp = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (resp.status === 401 && retry && typeof window !== "undefined") {
    const newToken = await tryRefreshToken();
    if (newToken) {
      return apiFetch<T>(path, init, false);
    }
  }

  if (!resp.ok) {
    let code = "HTTP_ERROR";
    let message = `Request failed (${resp.status})`;
    try {
      const errBody = await resp.json();
      if (errBody?.error) {
        code = errBody.error.code || code;
        message = errBody.error.message || message;
      } else if (errBody?.detail) {
        message = typeof errBody.detail === "string" ? errBody.detail : JSON.stringify(errBody.detail);
      }
    } catch {
      // keep default message
    }
    throw new ApiError(resp.status, code, message);
  }

  if (resp.status === 204) return undefined as T;
  return resp.json();
}

export async function uploadFileWithPresign(
  prefix: "profiles" | "events" | "hubs" | "resources" | "videos",
  file: File
): Promise<{ object_key: string }> {
  const presign = await apiFetch<{ object_key: string; upload_url: string; method: string }>(
    "/uploads/presign",
    {
      method: "POST",
      body: JSON.stringify({
        prefix,
        file_name: file.name,
        mime_type: file.type,
        file_size: file.size,
      }),
    }
  );

  const uploadTarget = presign.upload_url.startsWith("http")
    ? presign.upload_url
    : `${API_BASE.replace(/\/api\/v1$/, "")}${presign.upload_url}`;

  const token = getAccessToken();
  const headers: Record<string, string> = { "Content-Type": file.type };
  if (!presign.upload_url.startsWith("http") && token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const putResp = await fetch(uploadTarget, {
    method: presign.method,
    headers,
    body: file,
  });
  if (!putResp.ok) {
    throw new ApiError(putResp.status, "UPLOAD_FAILED", "File upload failed");
  }
  return { object_key: presign.object_key };
}
