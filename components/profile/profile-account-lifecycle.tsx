"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import {
  CheckCircle2Icon,
  DownloadIcon,
  Link2Icon,
  MonitorOffIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from "lucide-react";
import { toast } from "sonner";

import {
  PROVIDER_NAMES,
  ProviderMark,
  type SocialProvider,
} from "@/components/auth/social-buttons";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import { describeAuthError, isFreshSessionAuthError } from "@/lib/auth-forms";
import { clearServerSessionHint } from "@/lib/hooks/server-session-hint";
import {
  ACCOUNT_LIFECYCLE_MESSAGES,
  DELETE_ACCOUNT_CONFIRMATION_PHRASE,
  isDeleteConfirmationValid,
} from "@/lib/profile/account-lifecycle";

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function readDownloadFilename(response: Response): string {
  const header = response.headers.get("Content-Disposition") ?? "";
  const match = /filename="([A-Za-z0-9._-]+)"/.exec(header);
  return match?.[1] ?? "madarik-data.json";
}

interface ProfileAccountLifecycleProps {
  readonly availableProviders?: readonly SocialProvider[];
  readonly linkedProviders?: readonly SocialProvider[];
  readonly initialError?: string | null;
}

/**
 * Account lifecycle controls on /profile (PDPL/GDPR & OAuth linking, E6.1/E6.3):
 * linked OAuth providers (Google <-> GitHub), JSON data export, sign-out from
 * every other device, and permanent self-service deletion behind a double
 * confirmation (acknowledgment checkbox + typed Arabic phrase).
 */
export function ProfileAccountLifecycle({
  availableProviders = [],
  linkedProviders = [],
  initialError = null,
}: ProfileAccountLifecycleProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const deleteInputId = useId();
  const deleteHintId = useId();
  const deleteErrorId = useId();

  const [linkingProvider, setLinkingProvider] = useState<SocialProvider | null>(null);
  const [exporting, setExporting] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [actionError, setActionError] = useState<string | null>(initialError);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [needsFreshSignIn, setNeedsFreshSignIn] = useState(false);

  const linkedSet = new Set<SocialProvider>(linkedProviders);
  const unlinkedProviders = availableProviders.filter(
    (provider) => !linkedSet.has(provider),
  );

  const linkProvider = async (provider: SocialProvider) => {
    setLinkingProvider(provider);
    setActionError(null);
    try {
      const { authClient } = await import("@/lib/auth-client");
      const result = await authClient.linkSocial({
        provider,
        callbackURL: new URL("/profile", window.location.origin).toString(),
        errorCallbackURL: new URL("/profile", window.location.origin).toString(),
      });
      if (result?.error) {
        setActionError(describeAuthError(result.error));
        setLinkingProvider(null);
      }
    } catch {
      setActionError(describeAuthError(null));
      setLinkingProvider(null);
    }
  };

  const exportData = async () => {
    setExporting(true);
    setActionError(null);
    try {
      const response = await fetch("/api/me/export", { cache: "no-store" });
      if (!response.ok) {
        const json: unknown = await response.json().catch(() => null);
        const parsedError = gameErrorResponseSchema.safeParse(json);
        setActionError(
          parsedError.success
            ? parsedError.data.error.message
            : ACCOUNT_LIFECYCLE_MESSAGES.exportFailure,
        );
        return;
      }
      triggerBlobDownload(await response.blob(), readDownloadFilename(response));
    } catch {
      setActionError(ACCOUNT_LIFECYCLE_MESSAGES.exportFailure);
    } finally {
      setExporting(false);
    }
  };

  const revokeOtherDevices = async () => {
    setRevoking(true);
    setActionError(null);
    try {
      const { authClient } = await import("@/lib/auth-client");
      const result = await authClient.revokeOtherSessions({}, { disableSignal: true });
      if (result?.error) {
        setActionError(ACCOUNT_LIFECYCLE_MESSAGES.revokeOthersFailure);
        return;
      }
      toast.success(ACCOUNT_LIFECYCLE_MESSAGES.revokeOthersSuccess);
    } catch {
      setActionError(ACCOUNT_LIFECYCLE_MESSAGES.revokeOthersFailure);
    } finally {
      setRevoking(false);
    }
  };

  const onDeleteOpenChange = (open: boolean) => {
    if (deleting) {
      return;
    }
    setDeleteOpen(open);
    if (!open) {
      setAcknowledged(false);
      setConfirmation("");
      setDeleteError(null);
      setNeedsFreshSignIn(false);
    }
  };

  const canConfirmDelete =
    !deleting && acknowledged && isDeleteConfirmationValid(confirmation);

  const deleteAccount = async () => {
    if (!acknowledged || !isDeleteConfirmationValid(confirmation)) {
      return;
    }

    setDeleting(true);
    setDeleteError(null);
    setNeedsFreshSignIn(false);

    try {
      const { authClient } = await import("@/lib/auth-client");
      const result = await authClient.deleteUser({}, { disableSignal: true });

      if (result?.error) {
        const needsFresh = isFreshSessionAuthError(result.error);
        setNeedsFreshSignIn(needsFresh);
        setDeleteError(
          needsFresh
            ? ACCOUNT_LIFECYCLE_MESSAGES.deleteNeedsFreshSignIn
            : ACCOUNT_LIFECYCLE_MESSAGES.deleteFailure,
        );
        setDeleting(false);
        return;
      }
    } catch {
      setDeleteError(ACCOUNT_LIFECYCLE_MESSAGES.deleteFailure);
      setDeleting(false);
      return;
    }

    clearServerSessionHint();
    const { clearAllAccountSessionCaches } =
      await import("@/lib/hooks/clear-account-caches");
    clearAllAccountSessionCaches(queryClient);
    toast.success(ACCOUNT_LIFECYCLE_MESSAGES.deleteSuccess);
    router.replace("/");
    router.refresh();
  };

  return (
    <section
      aria-labelledby="profile-data-heading"
      className="flex flex-col gap-4 rounded-xl border bg-card p-5"
    >
      <div className="flex flex-col gap-1">
        <h2 id="profile-data-heading" className="text-xl font-semibold leading-snug">
          بياناتك وأمان الحساب
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          أدِر طرق الدخول المرتبطة، ونزّل نسخة من بياناتك، أو أنهِ الجلسات على أجهزتك
          الأخرى، أو احذف حسابك نهائيًا.
        </p>
      </div>

      {actionError !== null && (
        <Alert variant="destructive">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertDescription className="leading-relaxed">{actionError}</AlertDescription>
        </Alert>
      )}

      {availableProviders.length > 0 && (
        <>
          <div className="flex flex-col gap-2.5">
            <h3 className="text-sm font-semibold leading-snug text-foreground">
              طرق الدخول المرتبطة
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              {linkedProviders.map((provider) => (
                <Badge
                  key={provider}
                  variant="secondary"
                  className="h-8 gap-1.5 bg-primary/10 px-3 text-xs text-primary"
                >
                  <ProviderMark provider={provider} className="size-3.5" />
                  <span>
                    <bdi>{PROVIDER_NAMES[provider]}</bdi> · مرتبط
                  </span>
                  <CheckCircle2Icon className="size-3.5" aria-hidden="true" />
                </Badge>
              ))}

              {unlinkedProviders.map((provider) => {
                const isLinking = linkingProvider === provider;
                return (
                  <Button
                    key={provider}
                    type="button"
                    variant="outline"
                    size="lg"
                    className="h-11"
                    disabled={linkingProvider !== null}
                    onClick={() => void linkProvider(provider)}
                  >
                    {isLinking ? (
                      <Spinner aria-hidden="true" data-icon="inline-start" />
                    ) : (
                      <Link2Icon aria-hidden="true" data-icon="inline-start" />
                    )}
                    {isLinking ? (
                      "جارٍ التحويل…"
                    ) : (
                      <>
                        ربط حساب <bdi>{PROVIDER_NAMES[provider]}</bdi>
                      </>
                    )}
                  </Button>
                );
              })}
            </div>
          </div>
          <Separator className="opacity-70" />
        </>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-11 justify-center"
          disabled={exporting}
          onClick={() => void exportData()}
        >
          {exporting ? (
            <Spinner aria-hidden="true" data-icon="inline-start" />
          ) : (
            <DownloadIcon aria-hidden="true" data-icon="inline-start" />
          )}
          {exporting ? (
            "جارٍ تجهيز الملف…"
          ) : (
            <>
              تنزيل بياناتي (<bdi>JSON</bdi>)
            </>
          )}
        </Button>

        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-11 justify-center"
          disabled={revoking}
          onClick={() => void revokeOtherDevices()}
        >
          {revoking ? (
            <Spinner aria-hidden="true" data-icon="inline-start" />
          ) : (
            <MonitorOffIcon aria-hidden="true" data-icon="inline-start" />
          )}
          {revoking ? "جارٍ إنهاء الجلسات…" : "تسجيل الخروج من الأجهزة الأخرى"}
        </Button>

        <Button
          type="button"
          variant="destructive"
          size="lg"
          className="h-11 justify-center"
          onClick={() => setDeleteOpen(true)}
        >
          <Trash2Icon aria-hidden="true" data-icon="inline-start" />
          حذف الحساب
        </Button>
      </div>

      <Dialog open={deleteOpen} onOpenChange={onDeleteOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>حذف الحساب نهائيًا؟</DialogTitle>
            <DialogDescription className="leading-relaxed">
              سيُحذف حسابك وكل ما يرتبط به: الاسم الظاهر، ونقاط الخبرة، والرتبة،
              والسلسلة، والإنجازات، ونتائج جميع الألعاب. لا يمكن التراجع عن ذلك.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4">
            <label className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-lg bg-muted/40 p-3 text-sm leading-relaxed text-foreground">
              <input
                type="checkbox"
                checked={acknowledged}
                onChange={(event) => {
                  setAcknowledged(event.target.checked);
                  setDeleteError(null);
                }}
                disabled={deleting}
                className="mt-1 size-4 shrink-0 accent-primary"
              />
              <span>أُدرك أن حذف الحساب نهائي ولا يمكن استرجاع البيانات بعده.</span>
            </label>

            <Field>
              <FieldLabel htmlFor={deleteInputId}>
                للتأكيد، اكتب: <bdi>{DELETE_ACCOUNT_CONFIRMATION_PHRASE}</bdi>
              </FieldLabel>
              <Input
                id={deleteInputId}
                name="deleteConfirmation"
                type="text"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                value={confirmation}
                aria-invalid={
                  (deleteError !== null && !isDeleteConfirmationValid(confirmation)) ||
                  undefined
                }
                aria-describedby={
                  [deleteHintId, deleteError !== null ? deleteErrorId : null]
                    .filter(Boolean)
                    .join(" ") || undefined
                }
                onChange={(event) => {
                  setConfirmation(event.target.value);
                  setDeleteError(null);
                }}
                disabled={deleting}
              />
              <FieldDescription id={deleteHintId} className="text-xs">
                اكتب العبارة كما هي لتفعيل زر الحذف النهائي.
              </FieldDescription>
            </Field>
          </div>

          {deleteError !== null && (
            <Alert id={deleteErrorId} variant="destructive">
              <TriangleAlertIcon aria-hidden="true" />
              <AlertDescription className="flex flex-col gap-2 leading-relaxed">
                <span>{deleteError}</span>
                {needsFreshSignIn ? (
                  <div>
                    <Button asChild size="lg" className="h-11">
                      <Link href="/signin?reauth=1&next=/profile" prefetch={false}>
                        إعادة تأكيد الدخول
                      </Link>
                    </Button>
                  </div>
                ) : null}
              </AlertDescription>
            </Alert>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-11"
              disabled={deleting}
              onClick={() => onDeleteOpenChange(false)}
            >
              إلغاء
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="lg"
              className="h-11"
              disabled={!canConfirmDelete}
              onClick={() => void deleteAccount()}
            >
              {deleting ? (
                <Spinner aria-hidden="true" data-icon="inline-start" />
              ) : (
                <Trash2Icon aria-hidden="true" data-icon="inline-start" />
              )}
              {deleting ? "جارٍ الحذف…" : "احذف حسابي نهائيًا"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
