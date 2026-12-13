"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import {
  CalendarIcon,
  CheckIcon,
  CopyIcon,
  CrownIcon,
  ExternalLinkIcon,
  LogOutIcon,
  PlusIcon,
  RefreshCwIcon,
  Share2Icon,
  TicketIcon,
  TriangleAlertIcon,
  UsersIcon,
  ZapIcon,
} from "lucide-react";
import { cn } from "cn";
import { toast } from "sonner";

import { ArabicCount } from "@/components/arabic-count";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
  trackLeagueCreated,
  trackLeagueInviteShared,
  trackLeagueJoined,
} from "@/lib/analytics/track-analytics-event";
import { gameErrorResponseSchema } from "@/lib/api/game-errors";
import {
  GamePostError,
  getGamePostMessage,
  isRetryableGamePostErrorCode,
  postGameJson,
  type GamePostErrorCode,
} from "@/lib/api/game-post";
import { formatElapsedTime } from "@/lib/game/share";
import {
  buildLeagueInviteShareText,
  buildLeagueJoinUrl,
  buildWhatsAppLeagueInviteUrl,
  buildXLeagueInviteUrl,
  joinLeagueResponseSchema,
  LEAGUE_USER_MAX_COUNT,
  leagueInviteCodeSchema,
  leagueLeaderboardsResponseSchema,
  leagueNameSchema,
  leagueSummarySchema,
  leaveLeagueResponseSchema,
  listLeaguesResponseSchema,
  type LeagueLeaderboardsResponse,
  type LeagueSummary,
} from "@/lib/leagues/leagues";
import { LEAGUE_LEADERBOARD_QUERY_KEY, LEAGUES_QUERY_KEY } from "@/lib/query-keys";

interface LeaguesScreenProps {
  readonly signedIn: boolean;
  readonly initialLeagues: readonly LeagueSummary[];
  readonly initialJoinCode: string | null;
  readonly siteUrl: string;
}

type ClubBoardTab = "speed_blitz" | "daily_puzzle";

const CLUB_BOARD_TABS: ReadonlyArray<{
  readonly id: ClubBoardTab;
  readonly label: string;
}> = [
  { id: "speed_blitz", label: "التحدّي السريع (الأسبوعي)" },
  { id: "daily_puzzle", label: "لغز اليوم" },
];

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

async function fetchLeagueList(): Promise<readonly LeagueSummary[]> {
  let response: Response;
  try {
    response = await fetch("/api/leagues", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    throw new GamePostError("NETWORK_ERROR", "تعذّر الاتصال بالخادم.");
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new GamePostError("INTERNAL_ERROR", "استجابة غير صالحة من الخادم.");
  }

  if (!response.ok) {
    const parsedError = gameErrorResponseSchema.safeParse(body);
    const code: GamePostErrorCode = parsedError.success
      ? parsedError.data.error.code
      : "INTERNAL_ERROR";
    throw new GamePostError(code, getGamePostMessage(code));
  }

  const parsed = listLeaguesResponseSchema.safeParse(body);
  if (!parsed.success) {
    throw new GamePostError("INTERNAL_ERROR", "استجابة غير صالحة من الخادم.");
  }

  return parsed.data.leagues;
}

async function fetchLeagueLeaderboards(
  leagueId: string,
): Promise<LeagueLeaderboardsResponse> {
  let response: Response;
  try {
    response = await fetch(`/api/leagues/${encodeURIComponent(leagueId)}/leaderboard`, {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    throw new GamePostError("NETWORK_ERROR", "تعذّر الاتصال بالخادم.");
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new GamePostError("INTERNAL_ERROR", "استجابة غير صالحة من الخادم.");
  }

  if (!response.ok) {
    const parsedError = gameErrorResponseSchema.safeParse(body);
    const code: GamePostErrorCode = parsedError.success
      ? parsedError.data.error.code
      : "INTERNAL_ERROR";
    throw new GamePostError(code, getGamePostMessage(code));
  }

  const parsed = leagueLeaderboardsResponseSchema.safeParse(body);
  if (!parsed.success) {
    throw new GamePostError("INTERNAL_ERROR", "استجابة غير صالحة من الخادم.");
  }

  return parsed.data;
}

export function LeaguesScreen({
  signedIn,
  initialLeagues,
  initialJoinCode,
  siteUrl,
}: LeaguesScreenProps) {
  const normalizedInitialJoin = useMemo(() => {
    if (initialJoinCode === null) {
      return null;
    }
    const parsed = leagueInviteCodeSchema.safeParse(initialJoinCode);
    return parsed.success ? parsed.data : initialJoinCode.trim().toUpperCase();
  }, [initialJoinCode]);

  if (!signedIn) {
    const validInvite =
      normalizedInitialJoin !== null &&
      leagueInviteCodeSchema.safeParse(normalizedInitialJoin).success;
    const nextPath = validInvite
      ? `/leagues?join=${normalizedInitialJoin}`
      : "/leagues";

    return (
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-6 sm:py-10">
        <header className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-primary">
            <UsersIcon className="size-5 shrink-0" aria-hidden="true" />
            <span className="text-sm font-semibold">الأندية الخاصة</span>
          </div>
          <h1 className="text-2xl font-bold leading-snug text-foreground sm:text-3xl">
            تنافس مع أصدقائك وعائلتك في دائرة خاصة
          </h1>
          <p className="max-w-prose text-sm leading-relaxed text-muted-foreground sm:text-base">
            أنشئ ناديًا يضمّ حتى <bdi className="tabular-nums">30</bdi> عضوًا وشاركه برمز
            دعوة قصير، لمتابعة نتائج التحدّي السريع الأسبوعي ولغز اليوم داخل ناديكم فقط.
          </p>
        </header>

        {validInvite ? (
          <Alert className="border-primary/30 bg-primary/5">
            <TicketIcon className="text-primary" aria-hidden="true" />
            <AlertTitle className="leading-relaxed">
              لديك دعوة للانضمام برمز{" "}
              <bdi dir="ltr" className="font-mono font-bold text-primary">
                {normalizedInitialJoin}
              </bdi>
            </AlertTitle>
            <AlertDescription className="leading-relaxed">
              سجّل الدخول بحسابك لإتمام الانضمام إلى النادي ومشاهدة ترتيب الأعضاء.
            </AlertDescription>
          </Alert>
        ) : null}

        <div className="flex flex-col gap-4 rounded-xl border bg-card p-5 sm:p-6">
          <div className="flex flex-col gap-1.5">
            <h2 className="text-base font-semibold leading-snug text-foreground">
              يتطلّب الانضمام أو إنشاء نادي تسجيل الدخول
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              يحفظ الحساب عضويتك في الأندية ويربط نتائجك في التحدّي السريع ولغز اليوم
              تلقائيًا.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg" className="h-11 min-w-40">
              <Link
                href={`/signin?next=${encodeURIComponent(nextPath)}`}
                prefetch={false}
              >
                تسجيل الدخول للمتابعة
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="h-11 min-w-36">
              <Link href="/daily" prefetch={false}>
                العب لغز اليوم
              </Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <SignedInLeaguesWorkspace
      initialLeagues={initialLeagues}
      initialJoinCode={normalizedInitialJoin}
      siteUrl={siteUrl}
    />
  );
}

interface SignedInLeaguesWorkspaceProps {
  readonly initialLeagues: readonly LeagueSummary[];
  readonly initialJoinCode: string | null;
  readonly siteUrl: string;
}

function SignedInLeaguesWorkspace({
  initialLeagues,
  initialJoinCode,
  siteUrl,
}: SignedInLeaguesWorkspaceProps) {
  const queryClient = useQueryClient();
  const baseId = useId();
  const autoJoinedCodeRef = useRef<string | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const leaguesQuery = useQuery({
    queryKey: [LEAGUES_QUERY_KEY],
    queryFn: fetchLeagueList,
    initialData: initialLeagues,
    staleTime: 60_000,
    retry: (failureCount, error) => {
      if (error instanceof GamePostError && !isRetryableGamePostErrorCode(error.code)) {
        return false;
      }
      return failureCount < 1;
    },
  });

  const leagues = useMemo(() => leaguesQuery.data ?? [], [leaguesQuery.data]);
  const matchingInitialLeague = useMemo(
    () =>
      initialJoinCode !== null
        ? (initialLeagues.find((league) => league.inviteCode === initialJoinCode) ??
          null)
        : null,
    [initialJoinCode, initialLeagues],
  );
  const hasValidInitialJoinCode =
    initialJoinCode !== null &&
    leagueInviteCodeSchema.safeParse(initialJoinCode).success;

  const [selectedLeagueId, setSelectedLeagueId] = useState<string | null>(
    matchingInitialLeague?.id ?? initialLeagues[0]?.id ?? null,
  );
  const activeLeague = useMemo(() => {
    if (leagues.length === 0) {
      return null;
    }
    return leagues.find((item) => item.id === selectedLeagueId) ?? leagues[0] ?? null;
  }, [leagues, selectedLeagueId]);

  const [createName, setCreateName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [createPending, setCreatePending] = useState(false);

  const [joinCodeInput, setJoinCodeInput] = useState(() =>
    matchingInitialLeague !== null ? "" : (initialJoinCode ?? ""),
  );
  const [joinError, setJoinError] = useState<string | null>(() =>
    initialJoinCode !== null &&
    matchingInitialLeague === null &&
    !hasValidInitialJoinCode
      ? "رمز الدعوة في الرابط غير صالح."
      : null,
  );
  const [joinPending, setJoinPending] = useState(false);

  const [activeBoardTab, setActiveBoardTab] = useState<ClubBoardTab>("speed_blitz");
  const [copiedType, setCopiedType] = useState<"code" | "url" | null>(null);
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
  const [leavePending, setLeavePending] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);

  const boardQuery = useQuery({
    queryKey: [LEAGUE_LEADERBOARD_QUERY_KEY, activeLeague?.id ?? "none"],
    queryFn: () => fetchLeagueLeaderboards(activeLeague!.id),
    enabled: activeLeague !== null,
    staleTime: 30_000,
    retry: (failureCount, error) => {
      if (error instanceof GamePostError && !isRetryableGamePostErrorCode(error.code)) {
        return false;
      }
      return failureCount < 1;
    },
  });

  const submitJoinCode = useCallback(
    async (rawCode: string, isAutoJoin = false) => {
      const parsed = leagueInviteCodeSchema.safeParse(rawCode);
      if (!parsed.success) {
        if (!isAutoJoin) {
          setJoinError(parsed.error.issues[0]?.message ?? "رمز الدعوة غير صالح.");
        }
        return;
      }

      setJoinPending(true);
      setJoinError(null);
      try {
        const joined = await postGameJson(
          "/api/leagues/join",
          { inviteCode: parsed.data },
          joinLeagueResponseSchema,
        );

        const summary: LeagueSummary = {
          id: joined.id,
          name: joined.name,
          inviteCode: joined.inviteCode,
          role: joined.role,
          memberCount: joined.memberCount,
          maxMembers: joined.maxMembers,
          createdAt: joined.createdAt,
        };

        queryClient.setQueryData<readonly LeagueSummary[]>(
          [LEAGUES_QUERY_KEY],
          (prev) => {
            const list = prev ?? [];
            const filtered = list.filter((item) => item.id !== summary.id);
            return [summary, ...filtered];
          },
        );
        setSelectedLeagueId(summary.id);
        setJoinCodeInput("");
        void queryClient.invalidateQueries({
          queryKey: [LEAGUE_LEADERBOARD_QUERY_KEY, summary.id],
        });

        if (joined.alreadyMember) {
          toast.info(`أنت عضو بالفعل في نادي «${summary.name}».`);
        } else {
          trackLeagueJoined();
          toast.success(`انضممتَ إلى نادي «${summary.name}».`);
        }

        if (typeof window !== "undefined" && window.location.search.includes("join=")) {
          window.history.replaceState(null, "", "/leagues");
        }
      } catch (error) {
        const message =
          error instanceof GamePostError
            ? getGamePostMessage(error.code)
            : getGamePostMessage("INTERNAL_ERROR");
        setJoinError(message);
      } finally {
        setJoinPending(false);
      }
    },
    [queryClient],
  );

  useEffect(() => {
    if (initialJoinCode === null || autoJoinedCodeRef.current === initialJoinCode) {
      return;
    }

    if (matchingInitialLeague !== null) {
      autoJoinedCodeRef.current = initialJoinCode;
      if (typeof window !== "undefined" && window.location.search.includes("join=")) {
        window.history.replaceState(null, "", "/leagues");
      }
      return;
    }

    if (!hasValidInitialJoinCode) {
      autoJoinedCodeRef.current = initialJoinCode;
      return;
    }

    const timer = window.setTimeout(() => {
      autoJoinedCodeRef.current = initialJoinCode;
      void submitJoinCode(initialJoinCode, true);
    }, 0);

    return () => window.clearTimeout(timer);
  }, [hasValidInitialJoinCode, initialJoinCode, matchingInitialLeague, submitJoinCode]);

  const handleCreateLeague = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (createPending) {
      return;
    }

    const parsedName = leagueNameSchema.safeParse(createName);
    if (!parsedName.success) {
      setCreateError(
        parsedName.error.issues[0]?.message ?? "تعذّر التحقّق من اسم النادي.",
      );
      return;
    }

    setCreatePending(true);
    setCreateError(null);
    try {
      const created = await postGameJson(
        "/api/leagues",
        { name: parsedName.data },
        leagueSummarySchema,
      );

      queryClient.setQueryData<readonly LeagueSummary[]>(
        [LEAGUES_QUERY_KEY],
        (prev) => [created, ...(prev ?? []).filter((item) => item.id !== created.id)],
      );
      setSelectedLeagueId(created.id);
      setCreateName("");
      trackLeagueCreated();
      toast.success(`أُنشئ نادي «${created.name}» بنجاح.`);
    } catch (error) {
      const message =
        error instanceof GamePostError
          ? getGamePostMessage(error.code)
          : getGamePostMessage("INTERNAL_ERROR");
      setCreateError(message);
    } finally {
      setCreatePending(false);
    }
  };

  const handleJoinSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (joinPending) {
      return;
    }
    await submitJoinCode(joinCodeInput, false);
  };

  const handleLeaveLeague = async () => {
    if (activeLeague === null || leavePending) {
      return;
    }
    setLeavePending(true);
    setLeaveError(null);
    const targetId = activeLeague.id;
    const targetName = activeLeague.name;

    try {
      const result = await postGameJson(
        `/api/leagues/${encodeURIComponent(targetId)}/leave`,
        {},
        leaveLeagueResponseSchema,
      );

      queryClient.setQueryData<readonly LeagueSummary[]>([LEAGUES_QUERY_KEY], (prev) =>
        (prev ?? []).filter((item) => item.id !== targetId),
      );
      queryClient.removeQueries({
        queryKey: [LEAGUE_LEADERBOARD_QUERY_KEY, targetId],
      });
      setSelectedLeagueId(null);
      setLeaveDialogOpen(false);
      toast.success(
        result.leagueDeleted
          ? `غادرتَ نادي «${targetName}» وأُغلق لعدم بقاء أعضاء.`
          : `غادرتَ نادي «${targetName}».`,
      );
    } catch (error) {
      const message =
        error instanceof GamePostError
          ? getGamePostMessage(error.code)
          : getGamePostMessage("INTERNAL_ERROR");
      setLeaveError(message);
      setLeaveDialogOpen(false);
    } finally {
      setLeavePending(false);
    }
  };

  const inviteMeta = useMemo(() => {
    if (activeLeague === null) {
      return null;
    }
    const url = buildLeagueJoinUrl(siteUrl, activeLeague.inviteCode);
    const shareText = buildLeagueInviteShareText({
      name: activeLeague.name,
      inviteCode: activeLeague.inviteCode,
      siteUrl,
    });
    return {
      url,
      shareText,
      whatsappUrl: buildWhatsAppLeagueInviteUrl(shareText),
      xUrl: buildXLeagueInviteUrl(shareText),
    };
  }, [activeLeague, siteUrl]);

  const handleCopy = async (kind: "code" | "url") => {
    if (activeLeague === null || inviteMeta === null) {
      return;
    }
    const text = kind === "code" ? activeLeague.inviteCode : inviteMeta.url;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(kind);
      trackLeagueInviteShared();
      toast.success(kind === "code" ? "نُسِخ رمز الدعوة." : "نُسِخ رابط الدعوة.");
      window.setTimeout(() => setCopiedType(null), 2_000);
    } catch {
      toast.error("تعذّر النسخ. حاول مرة أخرى.");
    }
  };

  const handleWebShare = async () => {
    if (inviteMeta === null) {
      return;
    }
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text: inviteMeta.shareText });
        trackLeagueInviteShared();
        return;
      } catch (error) {
        if (isAbortError(error)) {
          return;
        }
      }
    }
    await handleCopy("url");
  };

  function handleBoardTabKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    const count = CLUB_BOARD_TABS.length;
    let nextIndex: number | null = null;
    if (event.key === "ArrowLeft") {
      nextIndex = (index + 1) % count;
    } else if (event.key === "ArrowRight") {
      nextIndex = (index - 1 + count) % count;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = count - 1;
    }
    if (nextIndex === null) {
      return;
    }
    event.preventDefault();
    const nextTab = CLUB_BOARD_TABS[nextIndex];
    if (!nextTab) {
      return;
    }
    setActiveBoardTab(nextTab.id);
    tabRefs.current[nextIndex]?.focus();
  }

  const displayedLeague = boardQuery.data?.league ?? activeLeague;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 sm:py-10">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2 text-primary">
            <UsersIcon className="size-5 shrink-0" aria-hidden="true" />
            <span className="text-sm font-semibold">الأندية الخاصة</span>
          </div>
          <h1 className="text-2xl font-bold leading-snug text-foreground sm:text-3xl">
            دوائر الأصدقاء والعائلة
          </h1>
          <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
            أنشئ ناديًا خاصًا أو انضمّ برمز دعوة لمتابعة ترتيب الأعضاء في التحدّي السريع
            الأسبوعي ولغز اليوم.
          </p>
        </div>

        <Badge
          variant="secondary"
          className="self-start px-3 py-1.5 text-xs sm:self-auto"
        >
          <bdi className="tabular-nums">
            {leagues.length} / {LEAGUE_USER_MAX_COUNT}
          </bdi>{" "}
          أندية
        </Badge>
      </header>

      <section
        aria-label="إنشاء نادٍ أو الانضمام برمز"
        className="grid grid-cols-1 gap-4 md:grid-cols-2"
      >
        <form
          onSubmit={(event) => void handleCreateLeague(event)}
          className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:p-5"
        >
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-semibold leading-snug text-foreground">
              إنشاء نادٍ جديد
            </h2>
            <p className="text-xs leading-relaxed text-muted-foreground">
              يتّسع كل نادٍ حتى <bdi className="tabular-nums">30</bdi> عضوًا، ويبدأ برمز
              دعوة خاص فور الإنشاء.
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${baseId}-create-name`}>اسم النادي (بالعربية)</Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id={`${baseId}-create-name`}
                value={createName}
                onChange={(event) => {
                  setCreateName(event.target.value);
                  if (createError !== null) {
                    setCreateError(null);
                  }
                }}
                placeholder="مثال: ديوانية الألغاز"
                maxLength={40}
                disabled={createPending || leagues.length >= LEAGUE_USER_MAX_COUNT}
                aria-invalid={createError !== null}
                className="h-11 flex-1"
              />
              <Button
                type="submit"
                size="lg"
                className="h-11 shrink-0"
                disabled={createPending || leagues.length >= LEAGUE_USER_MAX_COUNT}
              >
                {createPending ? (
                  <Spinner aria-hidden="true" data-icon="inline-start" />
                ) : (
                  <PlusIcon aria-hidden="true" data-icon="inline-start" />
                )}
                إنشاء
              </Button>
            </div>
          </div>

          {createError !== null ? (
            <p role="alert" className="text-xs leading-relaxed text-destructive">
              {createError}
            </p>
          ) : leagues.length >= LEAGUE_USER_MAX_COUNT ? (
            <p className="text-xs leading-relaxed text-muted-foreground">
              بلغتَ الحدّ الأقصى للأندية (<bdi className="tabular-nums">10</bdi>). غادر
              أحد الأندية لإنشاء نادٍ جديد.
            </p>
          ) : null}
        </form>

        <form
          onSubmit={(event) => void handleJoinSubmit(event)}
          className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:p-5"
        >
          <div className="flex flex-col gap-1">
            <h2 className="text-base font-semibold leading-snug text-foreground">
              الانضمام برمز دعوة
            </h2>
            <p className="text-xs leading-relaxed text-muted-foreground">
              أدخل رمز الدعوة المكوّن من <bdi className="tabular-nums">8</bdi> أحرف أو
              أرقام للانضمام مباشرة.
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${baseId}-join-code`}>رمز الدعوة</Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id={`${baseId}-join-code`}
                dir="ltr"
                value={joinCodeInput}
                onChange={(event) => {
                  setJoinCodeInput(event.target.value.toUpperCase());
                  if (joinError !== null) {
                    setJoinError(null);
                  }
                }}
                placeholder="MDK48P9R"
                maxLength={12}
                disabled={joinPending}
                aria-invalid={joinError !== null}
                className="h-11 flex-1 font-mono uppercase tracking-wider"
              />
              <Button
                type="submit"
                variant="secondary"
                size="lg"
                className="h-11 shrink-0"
                disabled={joinPending}
              >
                {joinPending ? (
                  <Spinner aria-hidden="true" data-icon="inline-start" />
                ) : (
                  <TicketIcon aria-hidden="true" data-icon="inline-start" />
                )}
                انضمام
              </Button>
            </div>
          </div>

          {joinError !== null ? (
            <p role="alert" className="text-xs leading-relaxed text-destructive">
              {joinError}
            </p>
          ) : null}
        </form>
      </section>

      {leagues.length === 0 ? (
        <Empty className="rounded-xl border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <UsersIcon aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>لم تنضمّ إلى أي نادٍ بعد</EmptyTitle>
            <EmptyDescription>
              أنشئ ناديك الأوّل أعلاه وشارك رمزه مع أصدقائك، أو أدخل رمز دعوة وصلك
              للانضمام.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="flex flex-col gap-5">
          <nav aria-label="قائمة أنديتك" className="flex flex-wrap gap-2">
            {leagues.map((club) => {
              const isSelected = activeLeague?.id === club.id;
              return (
                <button
                  key={club.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    setSelectedLeagueId(club.id);
                    setLeaveError(null);
                  }}
                  className={cn(
                    "inline-flex min-h-11 touch-manipulation items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-medium outline-none motion-safe:transition-[background-color,border-color,color] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
                    isSelected
                      ? "border-primary/40 bg-primary/8 text-foreground"
                      : "border-border bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  {club.role === "owner" ? (
                    <CrownIcon
                      className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span>{club.name}</span>
                  <span className="text-xs text-muted-foreground">
                    (<ArabicCount count={club.memberCount} unit="member" />)
                  </span>
                </button>
              );
            })}
          </nav>

          {displayedLeague !== null && inviteMeta !== null ? (
            <section
              aria-label={`تفاصيل نادي ${displayedLeague.name}`}
              className="flex flex-col gap-5 rounded-xl border bg-card p-4 sm:p-6"
            >
              <div className="flex flex-col gap-3 border-b border-border/70 pb-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xl font-bold leading-snug text-foreground">
                      {displayedLeague.name}
                    </h2>
                    {displayedLeague.role === "owner" ? (
                      <Badge variant="secondary" className="gap-1 text-xs">
                        <CrownIcon
                          className="size-3 text-amber-600 dark:text-amber-400"
                          aria-hidden="true"
                        />
                        مؤسّس النادي
                      </Badge>
                    ) : null}
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    عدد الأعضاء:{" "}
                    <bdi className="tabular-nums font-semibold text-foreground">
                      {displayedLeague.memberCount} / {displayedLeague.maxMembers}
                    </bdi>{" "}
                    · رمز الدعوة:{" "}
                    <bdi dir="ltr" className="font-mono font-bold text-foreground">
                      {displayedLeague.inviteCode}
                    </bdi>
                  </p>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-11 shrink-0 self-start text-destructive hover:bg-destructive/10 hover:text-destructive sm:self-auto"
                  onClick={() => setLeaveDialogOpen(true)}
                  disabled={leavePending}
                >
                  <LogOutIcon aria-hidden="true" data-icon="inline-start" />
                  مغادرة النادي
                </Button>
              </div>

              {leaveError !== null ? (
                <Alert variant="destructive">
                  <TriangleAlertIcon aria-hidden="true" />
                  <AlertTitle>{leaveError}</AlertTitle>
                </Alert>
              ) : null}

              <div className="flex flex-col gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-sm font-semibold text-foreground">
                    دعوة الأصدقاء للانضمام
                  </span>
                  <span className="text-xs text-muted-foreground">
                    شارك الرابط أو الرمز عبر واتساب أو منصّة <bdi>X</bdi>
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="h-11 min-w-28 bg-background"
                    onClick={() => void handleCopy("code")}
                  >
                    {copiedType === "code" ? (
                      <CheckIcon aria-hidden="true" data-icon="inline-start" />
                    ) : (
                      <CopyIcon aria-hidden="true" data-icon="inline-start" />
                    )}
                    نسخ الرمز
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="h-11 min-w-28 bg-background"
                    onClick={() => void handleCopy("url")}
                  >
                    {copiedType === "url" ? (
                      <CheckIcon aria-hidden="true" data-icon="inline-start" />
                    ) : (
                      <CopyIcon aria-hidden="true" data-icon="inline-start" />
                    )}
                    نسخ الرابط
                  </Button>

                  <Button asChild size="lg" className="h-11 min-w-28">
                    <a
                      href={inviteMeta.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => trackLeagueInviteShared()}
                    >
                      <ExternalLinkIcon aria-hidden="true" data-icon="inline-start" />
                      واتساب
                    </a>
                  </Button>

                  <Button
                    asChild
                    variant="outline"
                    size="lg"
                    className="h-11 min-w-28 bg-background"
                  >
                    <a
                      href={inviteMeta.xUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => trackLeagueInviteShared()}
                    >
                      <ExternalLinkIcon aria-hidden="true" data-icon="inline-start" />
                      منصّة <bdi>X</bdi>
                    </a>
                  </Button>

                  <Button
                    type="button"
                    variant="ghost"
                    size="lg"
                    className="h-11 min-w-24"
                    onClick={() => void handleWebShare()}
                  >
                    <Share2Icon aria-hidden="true" data-icon="inline-start" />
                    مشاركة
                  </Button>
                </div>
              </div>

              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <h3 className="text-base font-semibold leading-snug text-foreground">
                    ترتيب أعضاء النادي
                  </h3>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-11 self-start text-xs sm:self-auto"
                    disabled={boardQuery.isFetching}
                    onClick={() => void boardQuery.refetch()}
                  >
                    <RefreshCwIcon
                      className={cn(
                        "size-3.5",
                        boardQuery.isFetching && "motion-safe:animate-spin",
                      )}
                      aria-hidden="true"
                      data-icon="inline-start"
                    />
                    تحديث الترتيب
                  </Button>
                </div>

                <div
                  role="tablist"
                  aria-label="لوحات ترتيب النادي"
                  className="grid w-full grid-cols-2 gap-1 rounded-lg bg-muted p-1 text-muted-foreground"
                >
                  {CLUB_BOARD_TABS.map((tab, index) => {
                    const isActive = activeBoardTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        ref={(node) => {
                          tabRefs.current[index] = node;
                        }}
                        type="button"
                        role="tab"
                        id={`${baseId}-club-tab-${tab.id}`}
                        aria-selected={isActive}
                        aria-controls={`${baseId}-club-panel-${tab.id}`}
                        tabIndex={isActive ? 0 : -1}
                        onClick={() => setActiveBoardTab(tab.id)}
                        onKeyDown={(event) => handleBoardTabKeyDown(event, index)}
                        className={cn(
                          "inline-flex min-h-11 touch-manipulation items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium outline-none motion-safe:transition-[background-color,color,box-shadow] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 sm:text-sm",
                          isActive
                            ? "bg-background text-foreground shadow-sm"
                            : "text-foreground/70 [@media(hover:hover)_and_(pointer:fine)]:hover:text-foreground",
                        )}
                      >
                        {tab.id === "speed_blitz" ? (
                          <ZapIcon
                            className="size-3.5 text-primary"
                            aria-hidden="true"
                          />
                        ) : (
                          <CalendarIcon
                            className="size-3.5 text-primary"
                            aria-hidden="true"
                          />
                        )}
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <div
                  role="tabpanel"
                  id={`${baseId}-club-panel-${activeBoardTab}`}
                  aria-labelledby={`${baseId}-club-tab-${activeBoardTab}`}
                  className="flex flex-col gap-3"
                >
                  {boardQuery.isPending ? (
                    <div className="flex flex-col gap-2" aria-busy="true">
                      <Skeleton className="h-12 w-full rounded-lg" />
                      <Skeleton className="h-12 w-full rounded-lg" />
                      <Skeleton className="h-12 w-full rounded-lg" />
                      <p className="sr-only">جارٍ تحميل ترتيب النادي…</p>
                    </div>
                  ) : boardQuery.isError ? (
                    <Alert variant="destructive">
                      <TriangleAlertIcon aria-hidden="true" />
                      <AlertTitle>
                        {boardQuery.error instanceof GamePostError
                          ? getGamePostMessage(boardQuery.error.code)
                          : getGamePostMessage("INTERNAL_ERROR")}
                      </AlertTitle>
                    </Alert>
                  ) : activeBoardTab === "speed_blitz" ? (
                    <ol className="flex flex-col gap-2">
                      {boardQuery.data.speedBlitz.map((row, index) => (
                        <li
                          key={`${row.displayName}-${index}`}
                          className={cn(
                            "flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-sm",
                            row.isSelf
                              ? "border-primary/30 bg-primary/8 font-medium"
                              : "border-border/70 bg-background",
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-semibold tabular-nums text-foreground">
                              {index + 1}
                            </span>
                            <span className="truncate text-foreground">
                              {row.displayName}
                            </span>
                            {row.isSelf ? (
                              <Badge variant="outline" className="shrink-0 text-[11px]">
                                أنت
                              </Badge>
                            ) : null}
                            {row.role === "owner" ? (
                              <CrownIcon
                                className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400"
                                aria-label="مؤسّس النادي"
                              />
                            ) : null}
                          </div>

                          <div className="shrink-0 text-end">
                            {row.score !== null ? (
                              <div className="flex flex-col items-end">
                                <span className="font-semibold text-foreground">
                                  <ArabicCount count={row.score} unit="point" />
                                </span>
                                {row.maxCombo !== null && row.maxCombo > 0 ? (
                                  <span className="text-[11px] text-muted-foreground">
                                    أعلى سلسلة:{" "}
                                    <bdi className="tabular-nums">{row.maxCombo}</bdi>
                                  </span>
                                ) : null}
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                لم يشارك هذا الأسبوع
                              </span>
                            )}
                          </div>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <ol className="flex flex-col gap-2">
                      {boardQuery.data.dailyPuzzle.map((row, index) => (
                        <li
                          key={`${row.displayName}-${index}`}
                          className={cn(
                            "flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-sm",
                            row.isSelf
                              ? "border-primary/30 bg-primary/8 font-medium"
                              : "border-border/70 bg-background",
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-semibold tabular-nums text-foreground">
                              {index + 1}
                            </span>
                            <span className="truncate text-foreground">
                              {row.displayName}
                            </span>
                            {row.isSelf ? (
                              <Badge variant="outline" className="shrink-0 text-[11px]">
                                أنت
                              </Badge>
                            ) : null}
                            {row.role === "owner" ? (
                              <CrownIcon
                                className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400"
                                aria-label="مؤسّس النادي"
                              />
                            ) : null}
                          </div>

                          <div className="shrink-0 text-end">
                            {row.played && row.stagesPassed !== null ? (
                              <div className="flex flex-col items-end">
                                <span className="font-semibold text-foreground">
                                  <bdi className="tabular-nums">
                                    {row.stagesPassed} / 6
                                  </bdi>{" "}
                                  مراحل
                                </span>
                                <span className="text-[11px] text-muted-foreground">
                                  <ArabicCount
                                    count={row.totalMistakes ?? 0}
                                    unit="mistake"
                                  />
                                  {row.elapsedMs !== null ? (
                                    <>
                                      {" "}
                                      ·{" "}
                                      <bdi dir="ltr" className="tabular-nums">
                                        {formatElapsedTime(row.elapsedMs)}
                                      </bdi>
                                    </>
                                  ) : null}
                                </span>
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                لم ينهِ لغز اليوم بعد
                              </span>
                            )}
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}

                  <div className="flex flex-wrap gap-2 pt-2">
                    <Button asChild variant="outline" size="sm" className="h-11">
                      <Link
                        href={
                          activeBoardTab === "speed_blitz" ? "/speed-blitz" : "/daily"
                        }
                        prefetch={false}
                      >
                        {activeBoardTab === "speed_blitz"
                          ? "العب التحدّي السريع"
                          : "العب لغز اليوم"}
                      </Link>
                    </Button>
                  </div>
                </div>
              </div>
            </section>
          ) : null}
        </div>
      )}

      <ConfirmActionDialog
        open={leaveDialogOpen}
        title="مغادرة النادي"
        description={
          displayedLeague !== null && displayedLeague.memberCount <= 1
            ? `أنت العضو الوحيد في نادي «${displayedLeague.name}». بمغادرتك سيُحذف النادي نهائيًا.`
            : `هل تريد مغادرة نادي «${displayedLeague?.name ?? ""}»؟ يمكنك العودة لاحقًا باستخدام رمز الدعوة نفسه ما دام في النادي أعضاء.`
        }
        confirmLabel={leavePending ? "جارٍ المغادرة…" : "نعم، مغادرة النادي"}
        cancelLabel="البقاء في النادي"
        confirmVariant="destructive"
        onOpenChange={setLeaveDialogOpen}
        onConfirm={() => void handleLeaveLeague()}
      />
    </div>
  );
}
