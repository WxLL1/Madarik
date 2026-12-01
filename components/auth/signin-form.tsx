"use client";

import { EyeIcon, EyeOffIcon } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { describeAuthError, signInSchema, type SignInInput } from "@/lib/auth-forms";
import { authClient } from "@/lib/auth-client";
import { ME_QUERY_KEY } from "@/lib/hooks/use-me";
import { clearDailySessionCache } from "@/lib/daily/clear-daily-session-cache";
import { clearLogicSessionCache } from "@/lib/logic/clear-logic-session-cache";
import { clearNBackSessionCache } from "@/lib/n-back/clear-nback-session-cache";
import { clearBlitzSessionCache } from "@/lib/speed-blitz/clear-blitz-session-cache";
import { clearSudokuSessionCache } from "@/lib/sudoku/clear-sudoku-session-cache";

import { SocialButtons, type SocialProvider } from "@/components/auth/social-buttons";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";

type FieldErrors = Partial<Record<keyof SignInInput, string>>;

/**
 * The email + password sign-in surface (P1.5). Validation and error
 * translation live in lib/auth-forms; this component only collects input and
 * drives the Better Auth client.
 */
export function SignInForm({
  providers,
  next,
}: {
  providers: SocialProvider[];
  next: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [values, setValues] = useState<SignInInput>({ email: "", password: "" });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const setField = (key: keyof SignInInput, value: string) => {
    setValues((previous) => ({ ...previous, [key]: value }));
    // A touched field clears its own error immediately.
    setFieldErrors((previous) => ({ ...previous, [key]: undefined }));
    setFormError(null);
  };

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const parsed = signInSchema.safeParse(values);
    if (!parsed.success) {
      const errors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === "string" && !errors[key as keyof SignInInput]) {
          errors[key as keyof SignInInput] = issue.message;
        }
      }
      setFieldErrors(errors);
      return;
    }

    setPending(true);
    setFormError(null);

    const { error } = await authClient.signIn.email(parsed.data);

    if (error) {
      setFormError(describeAuthError(error));
      setPending(false);
      return;
    }

    // The session cookie is set; drop any cached account data first so another
    // account signing in on this tab can never serve the previous account's
    // numbers, then refresh so server components see the session and land on
    // the validated internal target.
    queryClient.removeQueries({ queryKey: [ME_QUERY_KEY] });
    clearDailySessionCache(queryClient);
    clearSudokuSessionCache(queryClient);
    clearLogicSessionCache(queryClient);
    clearNBackSessionCache(queryClient);
    clearBlitzSessionCache(queryClient);
    router.replace(next);
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
        <FieldGroup>
          <Field data-invalid={fieldErrors.email !== undefined || undefined}>
            <FieldLabel htmlFor="signin-email">البريد الإلكتروني</FieldLabel>
            <Input
              id="signin-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              dir="ltr"
              placeholder="name@example.com"
              value={values.email}
              onChange={(event) => setField("email", event.target.value)}
              aria-invalid={fieldErrors.email !== undefined || undefined}
              disabled={pending}
              required
            />
            {fieldErrors.email ? <FieldError>{fieldErrors.email}</FieldError> : null}
          </Field>

          <Field data-invalid={fieldErrors.password !== undefined || undefined}>
            <FieldLabel htmlFor="signin-password">كلمة المرور</FieldLabel>
            <div className="relative">
              <Input
                id="signin-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                className="pe-10"
                value={values.password}
                onChange={(event) => setField("password", event.target.value)}
                aria-invalid={fieldErrors.password !== undefined || undefined}
                disabled={pending}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-pressed={showPassword}
                aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                className="absolute end-1 top-1 inline-flex size-8 items-center justify-center rounded-md text-muted-foreground outline-none hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50"
                disabled={pending}
              >
                {showPassword ? (
                  <EyeOffIcon className="size-4" aria-hidden="true" />
                ) : (
                  <EyeIcon className="size-4" aria-hidden="true" />
                )}
              </button>
            </div>
            {fieldErrors.password ? (
              <FieldError>{fieldErrors.password}</FieldError>
            ) : null}
          </Field>
        </FieldGroup>

        {formError ? (
          <Alert variant="destructive">
            <AlertDescription>{formError}</AlertDescription>
          </Alert>
        ) : null}

        <Button type="submit" size="lg" className="h-11 w-full" disabled={pending}>
          {pending ? <Spinner className="size-4" /> : null}
          {pending ? "جارٍ تسجيل الدخول…" : "تسجيل الدخول"}
        </Button>
      </form>

      {providers.length > 0 ? (
        <>
          <Separator>أو</Separator>
          <SocialButtons providers={providers} callbackPath={next} />
        </>
      ) : null}
    </div>
  );
}
