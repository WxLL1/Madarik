export const PWA_INSTALL_DISMISSED_KEY = "madarik:pwa-install-dismissed";

export type PwaPlatform =
  | "standalone"
  | "android-prompt"
  | "ios-safari"
  | "ios-browser"
  | "android-manual"
  | "unsupported";

export interface DetectPwaPlatformInput {
  readonly userAgent: string;
  readonly isStandalone: boolean;
  readonly hasInstallPrompt: boolean;
  readonly maxTouchPoints?: number;
}

const IOS_DEVICE_PATTERN = /iPad|iPhone|iPod/i;
const IOS_NON_SAFARI_PATTERN = /(CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo)/i;
const MOBILE_ANDROID_PATTERN = /Android|Mobile/i;

export function detectPwaPlatform({
  userAgent,
  isStandalone,
  hasInstallPrompt,
  maxTouchPoints = 0,
}: DetectPwaPlatformInput): PwaPlatform {
  if (isStandalone) {
    return "standalone";
  }

  if (hasInstallPrompt) {
    return "android-prompt";
  }

  const isIosTouchDevice =
    IOS_DEVICE_PATTERN.test(userAgent) ||
    (/Macintosh/i.test(userAgent) && maxTouchPoints > 1);

  if (isIosTouchDevice) {
    return IOS_NON_SAFARI_PATTERN.test(userAgent) ? "ios-browser" : "ios-safari";
  }

  if (MOBILE_ANDROID_PATTERN.test(userAgent)) {
    return "android-manual";
  }

  return "unsupported";
}

export function readInstallDismissed(
  storage: Pick<Storage, "getItem"> | undefined,
): boolean {
  if (!storage) {
    return false;
  }

  try {
    return storage.getItem(PWA_INSTALL_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeInstallDismissed(
  storage: Pick<Storage, "setItem"> | undefined,
): void {
  if (!storage) {
    return;
  }

  try {
    storage.setItem(PWA_INSTALL_DISMISSED_KEY, "1");
  } catch {
    // Ignore storage quota or private-browsing write errors.
  }
}
