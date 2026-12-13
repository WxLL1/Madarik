"use client";

import { AwardIcon, LogOutIcon, TriangleAlertIcon } from "lucide-react";

import { MadarikMark } from "@/components/madarik-mark";
import { ProfileDisplayNameEditor } from "@/components/profile/profile-display-name-editor";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { ProfileStripIdentity } from "@/lib/home/profile-strip";

export interface ProfileInitialUser {
  readonly name: string;
  readonly email: string;
  readonly createdAtIso: string;
}

interface ProfileIdentityCardProps {
  readonly initialUser: ProfileInitialUser;
  readonly identity: ProfileStripIdentity;
  readonly memberSinceText: string | null;
  readonly rankName: string | null;
  readonly currentDisplayName: string | null;
  readonly showDisplayNameEditor: boolean;
  readonly signingOut: boolean;
  readonly signOutError: string | null;
  readonly onSignOut: () => void;
}

export function ProfileIdentityCard({
  initialUser,
  identity,
  memberSinceText,
  rankName,
  currentDisplayName,
  showDisplayNameEditor,
  signingOut,
  signOutError,
  onSignOut,
}: ProfileIdentityCardProps) {
  return (
    <section
      aria-label="بيانات الحساب"
      className="flex flex-col gap-4 rounded-xl border bg-card p-5"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <div
            aria-hidden="true"
            className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary text-xl font-semibold text-primary-foreground"
          >
            {identity.initial || (
              <MadarikMark className="size-6 text-primary-foreground" />
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1
                dir="auto"
                className="truncate text-2xl font-bold leading-snug text-foreground"
              >
                {identity.displayName}
              </h1>
              {rankName !== null && (
                <Badge variant="secondary" className="h-6 px-2.5 text-xs">
                  <AwardIcon aria-hidden="true" />
                  الرتبة: {rankName}
                </Badge>
              )}
            </div>
            <p className="truncate text-sm leading-relaxed text-muted-foreground">
              <bdi>{initialUser.email}</bdi>
            </p>
            {memberSinceText !== null && (
              <p className="text-xs leading-relaxed text-muted-foreground">
                عضو منذ <bdi>{memberSinceText}</bdi>
              </p>
            )}
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          size="lg"
          className="h-11 min-w-36 self-start sm:self-center"
          disabled={signingOut}
          onClick={onSignOut}
        >
          {signingOut ? (
            <Spinner aria-hidden="true" data-icon="inline-start" />
          ) : (
            <LogOutIcon aria-hidden="true" data-icon="inline-start" />
          )}
          {signingOut ? "جارٍ تسجيل الخروج…" : "تسجيل الخروج"}
        </Button>
      </div>

      {signOutError !== null && (
        <Alert variant="destructive">
          <TriangleAlertIcon aria-hidden="true" />
          <AlertTitle>{signOutError}</AlertTitle>
        </Alert>
      )}

      {showDisplayNameEditor && (
        <ProfileDisplayNameEditor currentDisplayName={currentDisplayName} />
      )}
    </section>
  );
}
