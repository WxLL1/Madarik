"use client";

import { useQueryClient } from "@tanstack/react-query";
import { PencilIcon } from "lucide-react";
import { useId, useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { displayNameSchema, isAutoProvisionedDisplayName } from "@/lib/auth-forms";
import { saveProfileDisplayName } from "@/lib/hooks/save-profile";

/**
 * Inline display-name editor on /profile: invites new players (auto-provisioned
 * alias or no profile row) to choose an Arabic display name, and lets any
 * signed-in player update the name shown across the site and leaderboards.
 */
export function ProfileDisplayNameEditor({
  currentDisplayName,
}: {
  readonly currentDisplayName: string | null;
}) {
  const queryClient = useQueryClient();
  const inputId = useId();
  const hintId = useId();
  const fieldErrorId = useId();
  const formErrorId = useId();
  // Auto-provisioned aliases ("لاعب 4821") are placeholders, not a chosen name.
  const needsName =
    currentDisplayName === null || isAutoProvisionedDisplayName(currentDisplayName);
  const initialValue = needsName ? "" : (currentDisplayName ?? "");
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(initialValue);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const openEditor = () => {
    setValue(initialValue);
    setFieldError(null);
    setFormError(null);
    setEditing(true);
  };

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const parsed = displayNameSchema.safeParse(value);
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? "الاسم غير صالح.");
      return;
    }

    setPending(true);
    setFieldError(null);
    setFormError(null);

    const result = await saveProfileDisplayName(parsed.data, queryClient);
    setPending(false);

    if (!result.ok) {
      setFormError(result.message);
      return;
    }

    setEditing(false);
  };

  if (!editing) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        {needsName ? (
          <p className="text-xs leading-relaxed text-muted-foreground">
            {currentDisplayName === null ? (
              "لم تختر بعد اسمًا ظاهرًا بالعربية يظهر في لوحة الصدارة."
            ) : (
              <>
                اسمك الحالي المؤقت: <bdi>{currentDisplayName}</bdi>. اختر اسمًا ظاهرًا
                بالعربية يظهر في لوحة الصدارة.
              </>
            )}
          </p>
        ) : null}
        <Button
          type="button"
          variant={needsName ? "secondary" : "ghost"}
          size="sm"
          className="h-11 px-3"
          onClick={openEditor}
        >
          <PencilIcon aria-hidden="true" data-icon="inline-start" />
          {needsName ? "اختر اسمك الظاهر" : "تعديل الاسم"}
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="flex flex-col gap-3 rounded-lg border bg-muted/30 p-3"
    >
      <Field data-invalid={fieldError !== null || undefined}>
        <FieldLabel htmlFor={inputId}>الاسم الظاهر في الموقع</FieldLabel>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
          <div className="flex flex-1 flex-col gap-1">
            <Input
              id={inputId}
              name="displayName"
              type="text"
              placeholder="مثال: عبد الله"
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                setFieldError(null);
                setFormError(null);
              }}
              aria-invalid={fieldError !== null || undefined}
              aria-describedby={
                [
                  hintId,
                  fieldError !== null ? fieldErrorId : null,
                  formError !== null ? formErrorId : null,
                ]
                  .filter(Boolean)
                  .join(" ") || undefined
              }
              disabled={pending}
              autoFocus
              required
            />
            <FieldDescription id={hintId} className="text-xs">
              أحرف عربية ومسافات وأرقام غربية فقط دون رموز خفية.
            </FieldDescription>
            {fieldError !== null ? (
              <FieldError id={fieldErrorId}>{fieldError}</FieldError>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <Button type="submit" className="h-11 px-4" disabled={pending}>
              {pending ? <Spinner className="size-4" /> : null}
              {pending ? "جارٍ الحفظ…" : "حفظ"}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-11 px-4"
              disabled={pending}
              onClick={() => setEditing(false)}
            >
              إلغاء
            </Button>
          </div>
        </div>
      </Field>

      {formError !== null ? (
        <Alert id={formErrorId} variant="destructive">
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      ) : null}
    </form>
  );
}
