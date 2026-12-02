"use client";

import type { SVGProps } from "react";
import { useState } from "react";
import { TriangleAlertIcon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth-client";
import { describeAuthError } from "@/lib/auth-forms";

/**
 * Brand marks as inline SVG — lucide dropped brand icons, and the marks must
 * stay recognizable on the OAuth buttons. Both are non-directional: no RTL
 * mirroring.
 */
function GoogleMark({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...props}>
      <path
        fill="#EA4335"
        d="M12 5.04c1.64 0 3.11.56 4.27 1.67l3.18-3.18C17.46 1.71 14.96.75 12 .75 7.62.75 3.84 3.26 1.97 6.93l3.71 2.88C6.55 7.02 9.02 5.04 12 5.04Z"
      />
      <path
        fill="#4285F4"
        d="M23.25 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.34a5.42 5.42 0 0 1-2.35 3.56l3.6 2.79c2.1-1.94 3.66-4.8 3.66-8.59Z"
      />
      <path
        fill="#FBBC05"
        d="M5.68 14.19a7.16 7.16 0 0 1 0-4.38L1.97 6.93a11.27 11.27 0 0 0 0 10.14l3.71-2.88Z"
      />
      <path
        fill="#34A853"
        d="M12 23.25c3.04 0 5.6-1 7.46-2.72l-3.6-2.79c-1 .67-2.27 1.07-3.86 1.07-2.98 0-5.45-1.98-6.32-4.62l-3.71 2.88c1.87 3.67 5.65 6.18 10.03 6.18Z"
      />
    </svg>
  );
}

function GithubMark({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} {...props}>
      <path
        fill="currentColor"
        d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.55 0-.27-.01-1.17-.02-2.12-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.03 1.75 2.69 1.25 3.34.95.1-.74.4-1.25.72-1.53-2.55-.29-5.23-1.28-5.23-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11.05 11.05 0 0 1 5.78 0c2.2-1.49 3.16-1.18 3.16-1.18.63 1.59.24 2.76.12 3.05.74.81 1.18 1.83 1.18 3.09 0 4.41-2.68 5.38-5.24 5.67.41.35.77 1.04.77 2.1 0 1.52-.01 2.74-.01 3.11 0 .3.2.67.8.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z"
      />
    </svg>
  );
}

export type SocialProvider = "google" | "github";

export type SocialProviderOption = {
  readonly id: SocialProvider;
  readonly enabled: boolean;
};

const PROVIDER_NAMES: Record<SocialProvider, string> = {
  google: "Google",
  github: "GitHub",
};

function ProviderMark({
  provider,
  className,
}: {
  provider: SocialProvider;
  className?: string;
}) {
  return provider === "google" ? (
    <GoogleMark className={className} />
  ) : (
    <GithubMark className={className} />
  );
}

/**
 * OAuth-only sign-in / sign-up buttons for Google and GitHub. Every OAuth
 * callback passes through `/complete-profile?next=...` so first-time users
 * choose the Arabic display name shown across the site, while returning users
 * who already set their name are redirected straight to `callbackPath`.
 */
export function SocialButtons({
  providers,
  callbackPath,
  mode = "signin",
  initialError = null,
}: {
  providers: readonly SocialProviderOption[];
  callbackPath: string;
  mode?: "signin" | "signup";
  initialError?: string | null;
}) {
  const [pending, setPending] = useState<SocialProvider | null>(null);
  const [error, setError] = useState<string | null>(initialError);

  const hasDisabledProvider = providers.some((provider) => !provider.enabled);
  const actionVerb = mode === "signup" ? "التسجيل بحساب" : "الدخول بحساب";

  const signInWith = async (provider: SocialProvider) => {
    setPending(provider);
    setError(null);

    const completeProfilePath = `/complete-profile?next=${encodeURIComponent(callbackPath)}`;
    const errorPath = mode === "signup" ? "/signup" : "/signin";
    const result = await authClient.signIn.social({
      provider,
      callbackURL: new URL(completeProfilePath, window.location.origin).toString(),
      errorCallbackURL: new URL(errorPath, window.location.origin).toString(),
    });

    if (result?.error) {
      setError(describeAuthError(result.error));
      setPending(null);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {providers.map((provider) => {
        const isLoading = pending === provider.id;
        return (
          <button
            key={provider.id}
            type="button"
            onClick={() => void signInWith(provider.id)}
            disabled={pending !== null || !provider.enabled}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 text-sm font-medium leading-relaxed whitespace-nowrap text-foreground motion-safe:transition-colors outline-none select-none hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50"
          >
            {isLoading ? (
              <Spinner className="size-4" />
            ) : (
              <ProviderMark provider={provider.id} className="size-4" />
            )}
            <span>
              {isLoading ? (
                "جارٍ التحويل…"
              ) : (
                <>
                  {actionVerb} <bdi>{PROVIDER_NAMES[provider.id]}</bdi>
                </>
              )}
            </span>
            {!provider.enabled ? (
              <span className="text-xs font-normal text-muted-foreground">
                (غير مفعّل)
              </span>
            ) : null}
          </button>
        );
      })}

      {hasDisabledProvider ? (
        <Alert>
          <TriangleAlertIcon className="size-4" aria-hidden="true" />
          <AlertDescription className="leading-relaxed">
            لتفعيل الدخول عبر <bdi>Google</bdi> أو <bdi>GitHub</bdi>، أضف مفاتيح{" "}
            <bdi>OAuth</bdi> في ملف البيئة <bdi>.env.local</bdi>.
          </AlertDescription>
        </Alert>
      ) : null}

      {error ? (
        <Alert variant="destructive">
          <TriangleAlertIcon className="size-4" aria-hidden="true" />
          <AlertDescription className="leading-relaxed">{error}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
