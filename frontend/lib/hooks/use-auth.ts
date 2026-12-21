"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api-client";
import { roleHome } from "@/lib/role-home";
import type { ProfileField, RoleName, TokenResponse, User } from "@/lib/types";

export function useLogin() {
  const router = useRouter();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { email: string; password: string }) =>
      api.post<TokenResponse>("/api/v1/auth/login", body),
    onSuccess: (data) => {
      localStorage.setItem("access_token", data.access_token);
      localStorage.setItem("refresh_token", data.refresh_token);
      // Drop anything cached for a previous account in this tab, so the
      // new login never briefly sees the last user's profile or role.
      qc.clear();
      if (data.must_change_password) {
        // Admin-created accounts start on a shared default password —
        // send them straight to set their own before anything else,
        // rather than letting them into the app first.
        router.push("/change-password");
      } else {
        // Each role has its own home: learner -> /learn, super admin -> /organizations, ...
        router.push(data.role ? roleHome(data.role, data.org_slug) : "/dashboard");
      }
    },
  });
}

/** Confirms an org slug typed into the user-registration form's "which
 * organisation" field, so the form can show "You're joining <name>"
 * before the visitor fills in the rest — see orgs.py's lookup_org. No
 * public org-listing endpoint exists; this only resolves one exact slug
 * at a time, so it can't be used to browse/enumerate every org.
 *
 * Also returns this org's custom profile field definitions (empty if
 * its admin hasn't defined any), so the form can render them the same
 * way the admin "Invite a user" dialog does. */
export function useLookupOrg(slug: string) {
  return useQuery({
    queryKey: ["org-lookup", slug],
    queryFn: () => api.get<{ name: string; slug: string; profile_fields: ProfileField[]; logo_url: string | null }>(
      `/api/v1/orgs/lookup/${encodeURIComponent(slug)}`
    ),
    enabled: slug.trim().length > 1,
    retry: false,
  });
}

/** The registration page's other tab — join an existing org as a
 * Learner (see auth.py's register_user). Unlike useRegister, this
 * never logs the person in: the account is created pending an Org
 * Admin's approval, so there's no token response and nowhere to
 * redirect yet. The caller shows a "submitted" message instead.
 *
 * custom_fields is keyed by shortname, matching useLookupOrg's
 * profile_fields — companyname/bio/timezone were deliberately dropped
 * from this form, see UserRegisterRequest's docstring for why. */
export function useRegisterUser() {
  return useMutation({
    mutationFn: (body: {
      org_slug: string; name: string; email: string; password: string;
      phone?: string; job_title?: string; location?: string; city?: string;
      country?: string;
      custom_fields?: Record<string, string | null>;
      referral_code?: string;
    }) => api.post<{ detail: string }>("/api/v1/auth/register-user", body),
  });
}

export function useRegister() {
  const router = useRouter();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      org_name: string; name: string; email: string; password: string; phone?: string;
      city: string; location?: string; country: string; pincode: string; gstin?: string;
    }) => api.post<TokenResponse>("/api/v1/auth/register", body),
    onSuccess: (data) => {
      localStorage.setItem("access_token", data.access_token);
      localStorage.setItem("refresh_token", data.refresh_token);
      qc.clear();
      // register always creates an Org Admin, fresh org — go straight to
      // that org's own Teams page rather than /dashboard.
      router.push(data.org_slug ? `/${data.org_slug}/teams` : "/teams");
    },
  });
}

/** Google Sign-In for an EXISTING account — the Google counterpart of
 * useLogin. `credential` is the signed ID-token JWT Google Identity
 * Services hands the frontend via GoogleSignInButton; the backend
 * (/auth/google) verifies it against Google's own keys before trusting
 * anything in it. Fails with a clear 404 if no account matches that
 * Google email yet — the button's caller should point them at
 * useGoogleRegister in that case (see GoogleSignInButton). */
export function useGoogleLogin() {
  const router = useRouter();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (credential: string) => api.post<TokenResponse>("/api/v1/auth/google", { credential }),
    onSuccess: (data) => {
      localStorage.setItem("access_token", data.access_token);
      localStorage.setItem("refresh_token", data.refresh_token);
      qc.clear();
      if (data.must_change_password) router.push("/change-password");
      else router.push(data.role ? roleHome(data.role, data.org_slug) : "/dashboard");
    },
  });
}

/** Google Sign-In for a BRAND NEW org — the Google counterpart of
 * useRegister. Google has no concept of "organization name", so the
 * caller (RegisterPage) still collects that one field and passes it
 * alongside the credential. */
export function useGoogleRegister() {
  const router = useRouter();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { credential: string; org_name: string }) =>
      api.post<TokenResponse>("/api/v1/auth/google/register", body),
    onSuccess: (data) => {
      localStorage.setItem("access_token", data.access_token);
      localStorage.setItem("refresh_token", data.refresh_token);
      qc.clear();
      router.push(data.org_slug ? `/${data.org_slug}/teams` : "/teams");
    },
  });
}

/** Google Sign-In's "join an EXISTING org with a code" path — the Google
 * counterpart of useRegisterUser. No TokenResponse here: the backend
 * creates the account status=INVITED and it waits for Org Admin
 * approval, same as the plain-password self-register flow, so there's
 * nothing to log in with yet. Caller (SmartGoogleButton) shows the
 * returned message instead of redirecting. */
export function useGoogleJoin() {
  return useMutation({
    mutationFn: (body: { credential: string; org_slug: string }) =>
      api.post<{ detail: string }>("/api/v1/auth/google/join", body),
  });
}

/** Step 1 of forgot-password — always "succeeds" from the caller's point
 * of view (the backend intentionally responds the same way whether or
 * not the email exists, so there's nothing to branch on besides a real
 * network/server error). The caller just shows a fixed confirmation
 * message on success. */
export function useForgotPassword() {
  return useMutation({
    mutationFn: (email: string) => api.post<{ detail: string }>("/api/v1/auth/forgot-password", { email }),
  });
}

export function useCurrentUser(enabled: boolean = true) {
  // `enabled` lets a caller hold this off until it knows there's actually a
  // token to check (see GuestGuard) — firing it with none would 401, and
  // the api-client's global 401 handler treats any 401 as "session died,
  // go to /login", which is exactly wrong on a page a logged-out visitor
  // is allowed to be on.
  return useQuery({
    queryKey: ["me"],
    queryFn: () => api.get<User>("/api/v1/auth/me"),
    retry: false,
    enabled,
    // Capabilities (a custom role's, or a Team Lead/Learner org-level
    // override) can be changed by an Org Admin at any time, for a user
    // who's already logged in elsewhere with no way to push that change
    // to their open tab. The sidebar and every capability-gated button
    // read straight off this query's `capabilities`, so without some
    // periodic refetch an already-open session could keep showing (or
    // hiding) nav items long after the real permission set changed —
    // the api-client's 403 handler (see setForbiddenHandler) catches
    // the "acted on stale data" case immediately; this is the backstop
    // for "never acted, so never got a 403 to react to" — a minute is
    // short enough to feel like it "just works," long enough not to
    // hammer the API from an idle tab.
    refetchInterval: 60_000,
  });
}

export function useLogout() {
  const router = useRouter();
  const qc = useQueryClient();
  return () => {
    // Best-effort: tell the backend to revoke this session so the token
    // can't be reused even if someone got hold of it. Don't block the
    // UI on it — if the network call fails, still log the user out
    // locally, since that's what they asked for.
    api.post("/api/v1/auth/logout").catch(() => {});
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    localStorage.removeItem("viewing_as");
    qc.clear();
    router.push("/login");
  };
}

/**
 * `redirectAfter` is true for the forced first-login page (send them to their
 * home when done) and false when changing it from Profile (stay put).
 */
export function useChangePassword({ redirectAfter = true }: { redirectAfter?: boolean } = {}) {
  const router = useRouter();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { current_password: string; new_password: string }) =>
      api.post("/api/v1/auth/change-password", body),
    onSuccess: async () => {
      // Refresh the cached profile (must_change_password is now false) and
      // use its role to land on the right home instead of assuming Org Admin.
      const me = await api.get<User>("/api/v1/auth/me");
      qc.setQueryData(["me"], me);
      if (redirectAfter) router.push(roleHome(me.role, me.org_slug));
    },
  });
}

/** Edit your own profile — see UpdateProfileRequest on the backend for the
 * full field set (firstname/lastname/username/phone/location/city/
 * country/pincode). This is a full-replace on every call, not a sparse
 * PATCH — pincode is rejected as missing for Super Admin/Org Admin if
 * it isn't included. `name` here is a convenience for callers that still
 * just collect one "Full name" field — split client-side the same way
 * the backend splits it at creation time (first word vs. the rest). */
export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (
      body: { name: string } | Partial<Pick<User, "firstname" | "lastname" | "username" | "phone" | "location" | "city" | "country" | "pincode">>,
    ) => {
      if ("name" in body) {
        const parts = body.name.trim().split(/\s+/);
        const firstname = parts[0] ?? "";
        const lastname = parts.slice(1).join(" ");
        return api.patch<User>("/api/v1/auth/me", { firstname, lastname });
      }
      return api.patch<User>("/api/v1/auth/me", body);
    },
    // Everything that shows the name (sidebar, Home greeting) reads this cache entry.
    onSuccess: (me) => qc.setQueryData(["me"], me),
  });
}

/** Moodle's "Preferred language" profile field — a separate, tiny
 * endpoint from useUpdateProfile's PATCH /auth/me on purpose (that one
 * is a full-replace of every profile field; see its backend docstring),
 * so this never risks wiping it back to null from a profile form that
 * doesn't know about it. Invalidates the resolved-UI-strings cache too
 * (lib/hooks/use-ui-strings.ts), since this is exactly what decides
 * which language that resolves against. */
export function useUpdatePreferredLanguage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (preferred_language: string) => api.patch<User>("/api/v1/auth/me/language", { preferred_language }),
    onSuccess: (me) => {
      qc.setQueryData(["me"], me);
      qc.invalidateQueries({ queryKey: ["ui-strings", "resolved"] });
    },
  });
}

/** Upload/replace your own avatar — stored via the content-addressed
 * `files` table ledger (component="user", filearea="avatar"). */
export function useUploadAvatar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return api.upload<User>("/api/v1/auth/me/avatar", form);
    },
    onSuccess: (me) => qc.setQueryData(["me"], me),
  });
}

/** Org Admin's "Login as" — switches this browser tab into the target
 * user's own session (see users.py's login_as_user), the same way a
 * fresh login would. There's no "Return to admin": the admin's own
 * tokens are simply replaced by the target user's, not stashed anywhere,
 * so this session is a real, independent login as that user. Getting
 * back to the admin account is the same normal Logout button every
 * session already has (useLogout) followed by logging back in with the
 * admin's own credentials — not a special restore flow. "viewing_as" is
 * set purely so ImpersonationBanner can tell the admin which account
 * they're currently in; useLogout clears it along with everything
 * else. */
export function useLoginAs() {
  const router = useRouter();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => api.post<TokenResponse>(`/api/v1/users/${userId}/login-as`),
    onSuccess: (data) => {
      localStorage.setItem("access_token", data.access_token);
      localStorage.setItem("refresh_token", data.refresh_token);
      localStorage.setItem("viewing_as", "1");
      qc.clear();
      router.push(data.role ? roleHome(data.role as RoleName, data.org_slug) : "/dashboard");
    },
  });
}

/** Ends every session on every device, including this one. */
export function useLogoutAll() {
  const router = useRouter();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post("/api/v1/auth/logout-all"),
    onSuccess: () => {
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");
      localStorage.removeItem("viewing_as");
      qc.clear();
      router.push("/login");
    },
  });
}
