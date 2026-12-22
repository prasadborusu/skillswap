const rawApiBase = (process.env.NEXT_PUBLIC_API_URL || "/api/v1").replace(/\/+$/, "");
export const API_BASE =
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

async function compressImageIfNeeded(file: File): Promise<File> {
  if (typeof window === "undefined" || !file.type.startsWith("image/") || file.size <= 150 * 1024) {
    return file;
  }
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      const url = URL.createObjectURL(file);
      image.onload = () => {
        URL.revokeObjectURL(url);
        resolve(image);
      };
      image.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Image decode failed"));
      };
      image.src = url;
    });

    const maxDim = 1600;
    let { width, height } = img;
    if (width > maxDim || height > maxDim) {
      const scale = Math.min(maxDim / width, maxDim / height);
      width = Math.round(width * scale);
      height = Math.round(height * scale);
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/webp", 0.82)
    );
    if (!blob || blob.size >= file.size) return file;

    const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
    return new File([blob], `${baseName}.webp`, { type: "image/webp" });
  } catch {
    return file;
  }
}

export async function uploadFileWithPresign(
  prefix: "profiles" | "events" | "hubs" | "resources" | "videos",
  rawFile: File
): Promise<{ object_key: string }> {
  const file = await compressImageIfNeeded(rawFile);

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

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 45000);
  try {
    const putResp = await fetch(uploadTarget, {
      method: presign.method,
      headers,
      body: file,
      signal: controller.signal,
    });
    if (!putResp.ok) {
      throw new ApiError(putResp.status, "UPLOAD_FAILED", "File upload failed");
    }
    return { object_key: presign.object_key };
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError(408, "UPLOAD_TIMEOUT", "Upload timed out. Please try a smaller file.");
    }
    // Fallback to backend /uploads/direct if direct S3 PUT is blocked by S3 CORS on a preview/custom domain
    if (presign.upload_url.startsWith("http")) {
      const qs = new URLSearchParams({
        prefix,
        file_name: file.name,
        mime_type: file.type,
      });
      const fallbackHeaders: Record<string, string> = { "Content-Type": file.type };
      if (token) fallbackHeaders["Authorization"] = `Bearer ${token}`;
      const directResp = await fetch(`${API_BASE}/uploads/direct?${qs.toString()}`, {
        method: "POST",
        headers: fallbackHeaders,
        body: file,
      });
      if (!directResp.ok) {
        throw new ApiError(directResp.status, "UPLOAD_FAILED", "File upload failed");
      }
      return directResp.json();
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}
