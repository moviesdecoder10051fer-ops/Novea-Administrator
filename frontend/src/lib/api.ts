let cachedCsrfToken: string | null = null;

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
  return match ? decodeURIComponent(match[2]) : null;
}

export async function ensureCsrfToken(): Promise<string> {
  const cookieToken = getCookie("csrftoken");
  if (cookieToken) {
    cachedCsrfToken = cookieToken;
    return cookieToken;
  }
  if (cachedCsrfToken) return cachedCsrfToken;
  const res = await fetch("/api/v1/auth/csrf/", { credentials: "include" });
  const data = await res.json();
  cachedCsrfToken = data.csrfToken || getCookie("csrftoken") || "";
  return cachedCsrfToken || "";
}

export class ApiError extends Error {
  status: number;
  data: unknown;

  constructor(message: string, status: number, data: unknown) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

function normalizeUrl(path: string): string {
  const clean = path.startsWith("/api/v1") ? path : `/api/v1${path.startsWith("/") ? path : `/${path}`}`;
  const [base, query] = clean.split("?");
  const withSlash = base.endsWith("/") ? base : `${base}/`;
  return query ? `${withSlash}?${query}` : withSlash;
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const method = (options.method || "GET").toUpperCase();
  const headers = new Headers(options.headers || {});

  if (!headers.has("Content-Type") && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    const token = await ensureCsrfToken();
    if (token) headers.set("X-CSRFToken", token);
  }

  const res = await fetch(normalizeUrl(path), {
    ...options,
    method,
    headers,
    credentials: "include",
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const contentType = res.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await res.json() : await res.text();

  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    if (isJson && payload && typeof payload === "object") {
      if ("detail" in payload && typeof payload.detail === "string") {
        msg = payload.detail;
      } else {
        const firstKey = Object.keys(payload)[0];
        if (firstKey) {
          const val = (payload as Record<string, unknown>)[firstKey];
          msg = Array.isArray(val) ? `${firstKey}: ${val[0]}` : `${firstKey}: ${String(val)}`;
        }
      }
    }
    throw new ApiError(msg, res.status, payload);
  }

  return payload as T;
}

export async function downloadExportFile(
  path: string,
  body: Record<string, unknown>,
  fallbackFilename: string
): Promise<void> {
  const token = await ensureCsrfToken();
  const res = await fetch(normalizeUrl(path), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { "X-CSRFToken": token } : {}),
    },
    credentials: "include",
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    let msg = "Export failed";
    try {
      const err = await res.json();
      msg = err.detail || msg;
    } catch {
      // ignore
    }
    throw new ApiError(msg, res.status, null);
  }

  const blob = await res.blob();
  const disposition = res.headers.get("Content-Disposition") || "";
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || fallbackFilename;

  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}
