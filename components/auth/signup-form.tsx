"use client";

import { EyeIcon, EyeOffIcon } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { describeAuthError, signUpSchema, type SignUpInput } from "@/lib/auth-forms";
import { authClient } from "@/lib/auth-client";
import { ME_QUERY_KEY } from "@/lib/hooks/use-me";
import { clearDailySessionCache } from "@/lib/daily/clear-daily-session-cache";

import { SocialButtons, type SocialProvider } from "@/components/auth/social-buttons";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";

type FieldErrors = Partial<Record<keyof SignUpInput, string>>;

/**
 * The email + password sign-up surface (P1.5). The display name must be MSA
 * Arabic (PRD ط¢آ§5.6); the schema enforces it and every message is Arabic.
 */
export function SignUpForm({
  providers,
  next,
}: {
  providers: SocialProvider[];
  next: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [values, setValues] = useState<SignUpInput>({
    name: "",
    email: "",
    password: "",
  });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const setField = (key: keyof SignUpInput, value: string) => {
    setValues((previous) => ({ ...previous, [key]: value }));
    setFieldErrors((previous) => ({ ...previous, [key]: undefined }));
    setFormError(null);
  };

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const parsed = signUpSchema.safeParse(values);
    if (!parsed.success) {
      const errors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === "string" && !errors[key as keyof SignUpInput]) {
          errors[key as keyof SignUpInput] = issue.message;
        }
      }
      setFieldErrors(errors);
      return;
    }

    setPending(true);
    setFormError(null);

    const { error } = await authClient.signUp.email(parsed.data);

    if (error) {
      setFormError(describeAuthError(error));
      setPending(false);
      return;
    }

    // Signed in by default after sign-up: drop any cached account data so
    // nothing pre-dating the account can render, then refresh so server
    // components see the session and land on the validated target.
    queryClient.removeQueries({ queryKey: [ME_QUERY_KEY] });
    clearDailySessionCache(queryClient);
    router.replace(next);
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
        <FieldGroup>
          <Field data-invalid={fieldErrors.name !== undefined || undefined}>
            <FieldLabel htmlFor="signup-name">ط·آ§ط¸â€‍ط·آ§ط·آ³ط¸â€¦</FieldLabel>
            <Input
              id="signup-name"
              name="name"
              type="text"
              autoComplete="name"
              placeholder="ط¸â€¦ط·آ«ط·آ§ط¸â€‍: ط·آ¹ط·آ¨ط·آ¯ ط·آ§ط¸â€‍ط¸â€‍ط¸â€،"
              value={values.name}
              onChange={(event) => setField("name", event.target.value)}
              aria-invalid={fieldErrors.name !== undefined || undefined}
              disabled={pending}
              required
            />
            {fieldErrors.name ? (
              <FieldError>{fieldErrors.name}</FieldError>
            ) : (
              <FieldDescription>
                ط·آ§ط·آ³ط¸â€¦ط¸ئ’ ط·آ¨ط·آ§ط¸â€‍ط·آ¹ط·آ±ط·آ¨ط¸ظ¹ط·آ©
                ط·آ§ط¸â€‍ط¸ظ¾ط·آµط·آ­ط¸â€°ط·إ’ ط¸ث†ط¸ظ¹ط·آ¸ط¸â€،ط·آ± ط·آ¹ط¸â€‍ط¸â€°
                ط·آ­ط·آ³ط·آ§ط·آ¨ط¸ئ’.
              </FieldDescription>
            )}
          </Field>

          <Field data-invalid={fieldErrors.email !== undefined || undefined}>
            <FieldLabel htmlFor="signup-email">
              ط·آ§ط¸â€‍ط·آ¨ط·آ±ط¸ظ¹ط·آ¯ ط·آ§ط¸â€‍ط·آ¥ط¸â€‍ط¸ئ’ط·ع¾ط·آ±ط¸ث†ط¸â€ ط¸ظ¹
            </FieldLabel>
            <Input
              id="signup-email"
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
            <FieldLabel htmlFor="signup-password">
              ط¸ئ’ط¸â€‍ط¸â€¦ط·آ© ط·آ§ط¸â€‍ط¸â€¦ط·آ±ط¸ث†ط·آ±
            </FieldLabel>
            <div className="relative">
              <Input
                id="signup-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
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
                aria-label={
                  showPassword
                    ? "ط·آ¥ط·آ®ط¸ظ¾ط·آ§ط·طŒ ط¸ئ’ط¸â€‍ط¸â€¦ط·آ© ط·آ§ط¸â€‍ط¸â€¦ط·آ±ط¸ث†ط·آ±"
                    : "ط·آ¥ط·آ¸ط¸â€،ط·آ§ط·آ± ط¸ئ’ط¸â€‍ط¸â€¦ط·آ© ط·آ§ط¸â€‍ط¸â€¦ط·آ±ط¸ث†ط·آ±"
                }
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
            ) : (
              <FieldDescription>
                8 ط¸â€¦ط·آ­ط·آ§ط·آ±ط¸ظ¾ ط·آ¹ط¸â€‍ط¸â€° ط·آ§ط¸â€‍ط·آ£ط¸â€ڑط¸â€‍.
              </FieldDescription>
            )}
          </Field>
        </FieldGroup>

        {formError ? (
          <Alert variant="destructive">
            <AlertDescription>{formError}</AlertDescription>
          </Alert>
        ) : null}

        <Button type="submit" size="lg" className="h-11 w-full" disabled={pending}>
          {pending ? <Spinner className="size-4" /> : null}
          {pending
            ? "ط·آ¬ط·آ§ط·آ±ط¸ع† ط·آ¥ط¸â€ ط·آ´ط·آ§ط·طŒ ط·آ§ط¸â€‍ط·آ­ط·آ³ط·آ§ط·آ¨أ¢â‚¬آ¦"
            : "ط·آ¥ط¸â€ ط·آ´ط·آ§ط·طŒ ط·آ§ط¸â€‍ط·آ­ط·آ³ط·آ§ط·آ¨"}
        </Button>
      </form>

      {providers.length > 0 ? (
        <>
          <Separator>ط·آ£ط¸ث†</Separator>
          <SocialButtons providers={providers} callbackPath={next} />
        </>
      ) : null}
    </div>
  );
}
