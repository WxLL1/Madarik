"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { postGameJson } from "@/lib/api/game-post";
import {
  blitzFinishResponseSchema,
  blitzGuestAnswerResponseSchema,
  blitzGuestStartResponseSchema,
  blitzStartResponseSchema,
  type BlitzFinishResponse,
} from "@/lib/api/speed-blitz";
import {
  blitzAnswerAckSchema,
  type BlitzAnswerAck,
  type BlitzIssuedQuestion,
  type BlitzRunMode,
} from "@/lib/game/speed-blitz-run";
import { invalidateGameLeaderboards } from "@/lib/leaderboards/invalidate-leaderboards";
import { ME_QUERY_KEY } from "@/lib/query-keys";
import { BLITZ_STATE_QUERY_KEY } from "./use-blitz-state";

export interface StartedBlitzRun {
  readonly mode: BlitzRunMode;
  readonly runId: string;
  readonly guestToken: string | null;
  readonly questions: readonly BlitzIssuedQuestion[];
}

export interface BlitzAnswerSubmission {
  readonly signedIn: boolean;
  readonly runId: string;
  readonly guestToken: string | null;
  readonly questionId: number;
  readonly answer: string;
}

export interface BlitzAnswerOutcome {
  readonly ack: BlitzAnswerAck;
  readonly nextGuestToken: string | null;
}

/**
 * Starts a Speed Blitz run: signed-in players create a server-side `blitz_runs`
 * row (`POST /api/games/speed-blitz/start`), while guests receive a stateless
 * HMAC-signed run from `POST /api/games/speed-blitz/guest/start`.
 */
export function useBlitzStart() {
  return useMutation({
    mutationFn: async (input: {
      readonly signedIn: boolean;
      readonly challengeCode?: string;
    }): Promise<StartedBlitzRun> => {
      const payload =
        input.challengeCode !== undefined ? { challengeCode: input.challengeCode } : {};

      if (input.signedIn) {
        const response = await postGameJson(
          "/api/games/speed-blitz/start",
          payload,
          blitzStartResponseSchema,
        );
        return {
          mode: "signed_in",
          runId: response.run_id,
          guestToken: null,
          questions: response.questions,
        };
      }

      const response = await postGameJson(
        "/api/games/speed-blitz/guest/start",
        payload,
        blitzGuestStartResponseSchema,
      );
      return {
        mode: "guest",
        runId: "guest",
        guestToken: response.guest_token,
        questions: response.questions,
      };
    },
    retry: false,
  });
}

/**
 * Submits one Speed Blitz answer for server validation and instant combo/score
 * acknowledgment (`POST /answer` or `POST /guest/answer`).
 */
export function useBlitzAnswer() {
  return useMutation({
    mutationFn: async (input: BlitzAnswerSubmission): Promise<BlitzAnswerOutcome> => {
      if (input.signedIn) {
        const ack = await postGameJson(
          "/api/games/speed-blitz/answer",
          {
            run_id: input.runId,
            question_id: input.questionId,
            answer: input.answer,
          },
          blitzAnswerAckSchema,
        );
        return { ack, nextGuestToken: null };
      }

      const response = await postGameJson(
        "/api/games/speed-blitz/guest/answer",
        {
          guest_token: input.guestToken ?? "",
          question_id: input.questionId,
          answer: input.answer,
        },
        blitzGuestAnswerResponseSchema,
      );
      return {
        ack: {
          correct: response.correct,
          points: response.points,
          score: response.score,
          combo: response.combo,
          max_combo: response.max_combo,
        },
        nextGuestToken: response.guest_token,
      };
    },
    retry: false,
  });
}

/**
 * Closes a signed-in Speed Blitz run (`POST /api/games/speed-blitz/finish`)
 * and invalidates profile stats, Blitz state, and the weekly leaderboard.
 */
export function useBlitzFinish() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: { readonly runId: string }): Promise<BlitzFinishResponse> =>
      postGameJson(
        "/api/games/speed-blitz/finish",
        { run_id: input.runId },
        blitzFinishResponseSchema,
      ),
    retry: false,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [ME_QUERY_KEY] });
      void queryClient.invalidateQueries({ queryKey: [BLITZ_STATE_QUERY_KEY] });
      invalidateGameLeaderboards(queryClient, { includeSpeedBlitz: true });
    },
  });
}
