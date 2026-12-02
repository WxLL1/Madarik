"use client";

import { useSyncExternalStore } from "react";

export interface SessionHintUser {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly emailVerified: boolean;
  readonly image?: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

interface ServerSessionHint {
  readonly resolved: boolean;
  readonly user: SessionHintUser | null;
}

const INITIAL_HINT: ServerSessionHint = {
  resolved: false,
  user: null,
};

let currentHint: ServerSessionHint = INITIAL_HINT;
const listeners = new Set<() => void>();

function emitHint(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function setServerSessionHint(user: SessionHintUser | null): void {
  if (currentHint.resolved && currentHint.user?.id === user?.id) {
    return;
  }
  currentHint = { resolved: true, user };
  emitHint();
}

export function clearServerSessionHint(): void {
  currentHint = { resolved: true, user: null };
  emitHint();
}

function subscribeHint(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getClientHint = (): ServerSessionHint => currentHint;
const getServerHint = (): ServerSessionHint => INITIAL_HINT;

export function useServerSessionHint(): ServerSessionHint {
  return useSyncExternalStore(subscribeHint, getClientHint, getServerHint);
}
