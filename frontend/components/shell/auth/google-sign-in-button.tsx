"use client";
import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/lib/api-client";
import { useGoogleLogin, useGoogleRegister, useGoogleJoin } from "@/lib/hooks/use-auth";

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
const SCRIPT_SRC = "https://accounts.google.com/gsi/client";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: { client_id: string; callback: (resp: { credential: string }) => void }) => void;
          renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
        };
      };
    };
  }
}

/** Loads the Google Identity Services script exactly once per page,
 * however many GoogleSignInButtons are mounted — a second <script> tag
 * for the same src is harmless but pointless, and GIS has its own
 * internal singleton anyway. */
let scriptPromise: Promise<void> | null = null;
function loadGoogleScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${SCRIPT_SRC}"]`);
      if (existing) {
        existing.addEventListener("load", () => resolve());
        return;
      }
      const script = document.createElement("script");
      script.src = SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("Couldn't load Google Sign-In"));
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
}

type Stage =
  | { kind: "idle" }
  | { kind: "error"; message: string }
  // The ID token is a signed JWT, short-lived (~1hr) but not single-use —
  // Google's own docs don't forbid verifying it more than once, and the
  // backend re-verifies it from scratch on every one of these calls.
  // Holding onto it here means the person doesn't have to click the
  // Google button a second time just because we needed one more answer
  // from them first.
  | { kind: "choose"; credential: string }
  | { kind: "create"; credential: string }
  | { kind: "join"; credential: string }
  | { kind: "joined"; message: string };

/**
 * Renders Google's own "Sign in with Google" button (via Google Identity
 * Services) and wires its credential into a single flow that covers all
 * three cases: existing account -> log straight in; no account -> ask
 * once whether to create a new org or join an existing one by code.
 *
 * Renders nothing at all when NEXT_PUBLIC_GOOGLE_CLIENT_ID isn't set, so
 * an org that hasn't configured Google sign-in simply doesn't see the
 * option, same as the backend 503ing GOOGLE_CLIENT_ID-less.
 */
export function GoogleSignInButton() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Stage>({ kind: "idle" });
  const [orgInput, setOrgInput] = useState("");
  const googleLogin = useGoogleLogin();
  const googleRegister = useGoogleRegister();
  const googleJoin = useGoogleJoin();

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    let cancelled = false;
    loadGoogleScript()
      .then(() => {
        if (cancelled || !containerRef.current || !window.google) return;
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (resp) => {
            setStage({ kind: "idle" });
            googleLogin.mutate(resp.credential, {
              onError: (err) => {
                if (err instanceof ApiError && err.status === 404) {
                  // No account for this email yet — exactly the fork
                  // point this component exists to handle.
                  setStage({ kind: "choose", credential: resp.credential });
                } else {
                  setStage({ kind: "error", message: err instanceof ApiError ? err.message : "Something went wrong." });
                }
              },
            });
          },
        });
        window.google.accounts.id.renderButton(containerRef.current, {
          theme: "outline", size: "large", width: 380, text: "signin_with",
        });
      })
      .catch(() => setStage({ kind: "error", message: "Couldn't load Google Sign-In — check your connection." }));
    return () => {
      cancelled = true;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- init once; the credential is read fresh from the GIS callback itself, never from state captured at mount

  if (!GOOGLE_CLIENT_ID) return null;

  if (stage.kind === "joined") {
    return (
      <div className="flex items-start gap-2 rounded-lg bg-primary-soft px-3 py-2.5 text-[12.5px] text-ink">
        <CheckCircle2 className="h-4 w-4 flex-shrink-0 text-primary" />
        {stage.message}
      </div>
    );
  }

  if (stage.kind === "create" || stage.kind === "join") {
    const isCreate = stage.kind === "create";
    const pending = isCreate ? googleRegister.isPending : googleJoin.isPending;
    const error = isCreate ? googleRegister.error : googleJoin.error;
    const submit = () => {
      if (!orgInput.trim()) return;
      if (isCreate) {
        googleRegister.mutate({ credential: stage.credential, org_name: orgInput.trim() });
      } else {
        googleJoin.mutate(
          { credential: stage.credential, org_slug: orgInput.trim() },
          { onSuccess: (data) => setStage({ kind: "joined", message: data.detail }) }
        );
      }
    };
    return (
      <div className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-3">
        <Label className="text-[11.5px] text-ink-soft">{isCreate ? "Organisation name" : "Organisation code *"}</Label>
        <Input
          autoFocus
          value={orgInput}
          onChange={(e) => setOrgInput(e.target.value)}
          placeholder={isCreate ? "e.g. Acme Learning" : "e.g. acme-learning"}
        />
        {error && (
          <p className="text-[12px] text-danger">{error instanceof ApiError ? error.message : "Something went wrong."}</p>
        )}
        <div className="flex items-center gap-2">
          <Button type="button" size="sm" disabled={pending || !orgInput.trim()} onClick={submit}>
            {pending ? "Please wait…" : "Continue"}
          </Button>
          <button type="button" onClick={() => { setStage({ kind: "choose", credential: stage.credential }); setOrgInput(""); }} className="text-[11.5px] text-ink-faint">
            Back
          </button>
        </div>
      </div>
    );
  }

  if (stage.kind === "choose") {
    const { credential } = stage;
    return (
      <div className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-3">
        <p className="text-[12.5px] text-ink">No account found for that Google email. What would you like to do?</p>
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="secondary" className="flex-1" onClick={() => setStage({ kind: "create", credential })}>
            Create organisation
          </Button>
          <Button type="button" size="sm" variant="secondary" className="flex-1" onClick={() => setStage({ kind: "join", credential })}>
            Register in organisation
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      <div ref={containerRef} className="flex w-full justify-center [&>div]:w-full" />
      {stage.kind === "error" && (
        <div className="mt-2 flex items-center gap-1.5 text-xs text-danger">
          <AlertCircle className="h-3.5 w-3.5 flex-shrink-0" /> {stage.message}
        </div>
      )}
    </div>
  );
}
