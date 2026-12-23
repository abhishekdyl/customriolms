/**
 * Typed fetch wrapper — every request goes through here so that
 * auth-header injection, base URL, and error shape are handled
 * once, not copy-pasted into every hook.
 */
export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

// Backend machine-readable error codes that need special handling on
// the frontend (beyond just showing the message) — kept here as the
// single place that names them. Mirrors app/core/errors.py's own
// "code" values; keep both in sync.
export const PLAN_LIMIT_ERROR_CODE = "plan_limit_reached";

export class ApiError extends Error {
  status: number;
  // Method/path of the request that failed — optional because a couple
  // of call sites (upload/download's own inline error paths) don't pass
  // them. Only consumed by the debug bar (see lib/debug-store.ts) to
  // show which request failed, never required for normal error handling.
  method?: string;
  path?: string;
  // Set only when the backend sent a structured `detail` object
  // ({message, code}) instead of a plain string — see
  // PLAN_LIMIT_ERROR_CODE above. Absent (undefined) for every ordinary
  // error, which still just has `message`.
  code?: string;
  constructor(message: string, status: number, method?: string, path?: string, code?: string) {
    super(message);
    this.status = status;
    this.method = method;
    this.path = path;
    this.code = code;
  }
}

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("access_token");
}

/** Set once, from app/providers.tsx, to the one place that can actually
 * force a refetch of the logged-in user's own capabilities: the
 * react-query client. Capabilities (custom role, or Team Lead/Learner's
 * org-level override) can change for an ALREADY-LOGGED-IN user with no
 * push mechanism to tell their open tab — so without this, a 403 from a
 * capability that got revoked (or one that was just granted but this
 * tab's cached /auth/me hasn't caught up to yet) would otherwise just
 * sit there: the sidebar/buttons keep reflecting the stale capability
 * set, and clicking the same thing fails the same way again. Calling
 * this on every 403 means the very next render reflects reality,
 * instead of waiting on react-query's own staleTime/window-focus
 * refetch to eventually catch up. */
let onForbidden: (() => void) | null = null;
export function setForbiddenHandler(fn: (() => void) | null): void {
  onForbidden = fn;
}

/** For the rare request that can't carry an Authorization header — e.g. an
 * <iframe src=...> navigation, like the SCORM player — and has to pass the
 * token in the URL instead. Never use this where a header is an option. */
export function getAccessTokenForUrl(): string | null {
  return getToken();
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  if (!res.ok) {
    let detail = res.statusText;
    let code: string | undefined;
    try {
      const body = await res.json();
      // FastAPI's own 422s put a LIST of {loc, msg} objects in `detail`
      // (one per invalid field), not a string — left as-is, that stringifies
      // to useless "[object Object]" noise. Turn it into "field: message"
      // (joined, if more than one) so a required-but-missing field shows
      // up as readable text instead of silence or garbage.
      if (Array.isArray(body.detail)) {
        detail = body.detail
          .map((d: { loc?: unknown[]; msg?: string }) => {
            const field = Array.isArray(d.loc) ? d.loc[d.loc.length - 1] : null;
            return field && typeof field === "string" ? `${field}: ${d.msg ?? ""}` : d.msg ?? "";
          })
          .filter(Boolean)
          .join("; ") || detail;
      } else if (body.detail && typeof body.detail === "object") {
        // A handful of backend errors (see app/core/errors.py's
        // plan_limit_exception) send `detail` as {message, code} instead
        // of a plain string, so the frontend can single that error out
        // (e.g. show an "Upgrade Plan" CTA) without matching on message
        // text. Every other endpoint's plain-string detail is unaffected.
        detail = body.detail.message || detail;
        code = typeof body.detail.code === "string" ? body.detail.code : undefined;
      } else {
        detail = body.detail || detail;
      }
    } catch {
      // response wasn't JSON — keep the statusText
    }

    if (res.status === 401 && typeof window !== "undefined") {
      // Token expired, or this session got logged out elsewhere (e.g.
      // evicted for going over the concurrent-session limit). Clear the
      // stale token and bounce to login rather than leaving the page
      // stuck on a failed request.
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");
      if (!window.location.pathname.startsWith("/login")) {
        window.location.href = "/login";
      }
    }

    if (res.status === 403) {
      // The backend always re-checks capabilities fresh per request —
      // a 403 here means this tab's own idea of what it can do (the
      // cached /auth/me capabilities the sidebar/buttons were built
      // from) is now out of date, in EITHER direction: a capability
      // that was just granted and hasn't been picked up yet, or one
      // that was just revoked. Re-fetching /auth/me now means the next
      // render already reflects the real, current permission set,
      // instead of the user seeing (and retrying) the same stale
      // button again.
      onForbidden?.();
    }

    throw new ApiError(detail, res.status, options.method || "GET", path, code);
  }

  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  get: <T>(path: string) => apiFetch<T>(path),
  post: <T>(path: string, body?: unknown) =>
    apiFetch<T>(path, { method: "POST", body: body ? JSON.stringify(body) : undefined }),
  patch: <T>(path: string, body?: unknown) =>
    apiFetch<T>(path, { method: "PATCH", body: body ? JSON.stringify(body) : undefined }),
  put: <T>(path: string, body?: unknown) =>
    apiFetch<T>(path, { method: "PUT", body: body ? JSON.stringify(body) : undefined }),
  delete: <T>(path: string) => apiFetch<T>(path, { method: "DELETE" }),
  // For multipart file uploads (e.g. the bulk-invite CSV) — no Content-Type
  // here, so the browser can set its own with the multipart boundary.
  upload: <T>(path: string, formData: FormData) => {
    const token = getToken();
    return fetch(`${API_URL}${path}`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    }).then(async (res) => {
      if (!res.ok) {
        let detail = res.statusText;
        try {
          const body = await res.json();
          detail = body.detail || detail;
        } catch {
          // not JSON — keep statusText
        }
        throw new ApiError(detail, res.status);
      }
      return res.json() as Promise<T>;
    });
  },
  // For downloading a binary response (e.g. the Aiken picture-question
  // sample .zip) from an authenticated endpoint — a plain <a href> can't
  // carry the Authorization header, so this fetches it here and saves it
  // via a throwaway object URL instead.
  download: async (path: string, filename: string) => {
    const token = getToken();
    const res = await fetch(`${API_URL}${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new ApiError(res.statusText, res.status);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  },
};
