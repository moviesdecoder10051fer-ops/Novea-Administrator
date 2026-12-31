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

const CACHEABLE_READ_PREFIXES = [
  "/api/v1/masters/",
  "/api/v1/public/masters/",
  "/api/v1/public/institutions/",
  "/api/v1/locations/",
  "/api/v1/public/locations/",
  "/api/v1/departments/",
  "/api/v1/units/",
  "/api/v1/designations/",
  "/api/v1/courses/",
  "/api/v1/academic-years/",
];

const MASTER_CACHE_TTL_MS = 60_000;
const getResponseCache = new Map<string, { expiresAt: number; data: unknown }>();
const inFlightGets = new Map<string, Promise<unknown>>();

export function clearApiCache(): void {
  getResponseCache.clear();
  inFlightGets.clear();
}

function isCacheableRead(url: string): boolean {
  return CACHEABLE_READ_PREFIXES.some((prefix) => url.startsWith(prefix));
}

function parseRetryAfterMs(res: Response): number {
  const raw = res.headers.get("Retry-After");
  if (!raw) return 1500;
  const seconds = Number(raw);
  if (!Number.isNaN(seconds) && seconds >= 0) {
    return Math.min(Math.max(Math.ceil(seconds * 1000), 250), 15_000);
  }
  const target = Date.parse(raw);
  if (!Number.isNaN(target)) {
    const diff = target - Date.now();
    return Math.min(Math.max(diff, 250), 15_000);
  }
  return 1500;
}

function sleep(ms: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    }
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function executeFetch<T>(
  url: string,
  method: string,
  options: RequestInit,
  maxRetries: number
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has("Content-Type") && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    const token = await ensureCsrfToken();
    if (token) headers.set("X-CSRFToken", token);
  }

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const res = await fetch(url, {
      ...options,
      method,
      headers,
      credentials: "include",
    });

    if ((res.status === 429 || (method === "GET" && (res.status === 502 || res.status === 503 || res.status === 504))) && attempt < maxRetries) {
      const waitMs = res.status === 429 ? parseRetryAfterMs(res) : Math.min(800 * (attempt + 1), 2500);
      await sleep(waitMs, options.signal);
      continue;
    }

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

  throw new ApiError("Too many requests. Please try again shortly.", 429, null);
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit & { skipCache?: boolean } = {}
): Promise<T> {
  const method = (options.method || "GET").toUpperCase();
  const url = normalizeUrl(path);

  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    if (isCacheableRead(url)) {
      clearApiCache();
    }
    return executeFetch<T>(url, method, options, 0);
  }

  const canCache = method === "GET" && !options.skipCache && isCacheableRead(url);
  if (canCache) {
    const cached = getResponseCache.get(url);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data as T;
    }
    if (cached) {
      getResponseCache.delete(url);
    }
  }

  // Deduplicate simultaneous GETs when no caller-specific AbortSignal is attached
  if (method === "GET" && !options.signal) {
    const existing = inFlightGets.get(url);
    if (existing) {
      return existing as Promise<T>;
    }
    const promise = executeFetch<T>(url, method, options, 3)
      .then((data) => {
        if (canCache) {
          getResponseCache.set(url, { expiresAt: Date.now() + MASTER_CACHE_TTL_MS, data });
        }
        return data;
      })
      .finally(() => {
        inFlightGets.delete(url);
      });
    inFlightGets.set(url, promise);
    return promise;
  }

  const data = await executeFetch<T>(url, method, options, 3);
  if (canCache) {
    getResponseCache.set(url, { expiresAt: Date.now() + MASTER_CACHE_TTL_MS, data });
  }
  return data;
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
