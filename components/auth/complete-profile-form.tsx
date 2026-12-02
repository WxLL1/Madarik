"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { displayNameSchema } from "@/lib/auth-forms";
import { saveProfileDisplayName } from "@/lib/hooks/save-profile";

/**
 * First-time OAuth display-name step: asks the player for the Arabic name
 * shown across Madarik (profile, account menu, and leaderboards) after
 * Google/GitHub sign-in.
 */
export function CompleteProfileForm({
  next,
  suggestedName = "",
}: {
  next: string;
  suggestedName?: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [displayName, setDisplayName] = useState(suggestedName);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const parsed = displayNameSchema.safeParse(displayName);
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? "الاسم غير صالح.");
      return;
    }

    setPending(true);
    setFieldError(null);
    setFormError(null);

    const result = await saveProfileDisplayName(parsed.data, queryClient);

    if (!result.ok) {
      setFormError(result.message);
      setPending(false);
      return;
    }

    router.replace(next);
    router.refresh();
  };

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      <Field data-invalid={fieldError !== null || undefined}>
        <FieldLabel htmlFor="complete-profile-name">الاسم الظاهر</FieldLabel>
        <Input
          id="complete-profile-name"
          name="displayName"
          type="text"
          autoComplete="name"
          placeholder="مثال: عبد الله"
          value={displayName}
          onChange={(event) => {
            setDisplayName(event.target.value);
            setFieldError(null);
            setFormError(null);
          }}
          aria-invalid={fieldError !== null || undefined}
          disabled={pending}
          autoFocus
          required
        />
        {fieldError !== null ? (
          <FieldError>{fieldError}</FieldError>
        ) : (
          <FieldDescription>
            اسمك بالعربية الفصحى؛ يظهر في ملفك الشخصي وفي لوحة الصدارة.
          </FieldDescription>
        )}
      </Field>

      {formError !== null ? (
        <Alert variant="destructive">
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      ) : null}

      <Button type="submit" size="lg" className="h-11 w-full" disabled={pending}>
        {pending ? <Spinner className="size-4" /> : null}
        {pending ? "جارٍ حفظ الاسم…" : "حفظ والمتابعة"}
      </Button>
    </form>
  );
}
