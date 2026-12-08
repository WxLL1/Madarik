"use client";

import { useSyncExternalStore } from "react";
import { MonitorIcon, MoonIcon, SunIcon, SunMoonIcon } from "lucide-react";
import { useTheme } from "next-themes";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

function subscribeNoop(onStoreChange: () => void): () => void {
  void onStoreChange;
  return () => undefined;
}

function ActiveThemeIcon({
  mounted,
  theme,
}: {
  readonly mounted: boolean;
  readonly theme: string | undefined;
}) {
  if (!mounted) {
    return <SunMoonIcon aria-hidden="true" />;
  }
  if (theme === "light") {
    return <SunIcon aria-hidden="true" />;
  }
  if (theme === "dark") {
    return <MoonIcon aria-hidden="true" />;
  }
  return <MonitorIcon aria-hidden="true" />;
}

/**
 * Accessible RTL theme selector (light / dark / system) aligned with
 * `ThemeProvider` (`attribute="data-scheme"`) and `≥ 44px` touch targets.
 */
export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );

  const selectedTheme = mounted ? (theme ?? "system") : "system";

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 shrink-0 rounded-full"
          aria-label="تبديل المظهر"
          title="تبديل المظهر"
        >
          <ActiveThemeIcon mounted={mounted} theme={theme} />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuLabel>المظهر</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup value={selectedTheme} onValueChange={setTheme}>
          <DropdownMenuRadioItem value="light" className="min-h-11">
            <SunIcon aria-hidden="true" />
            فاتح
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark" className="min-h-11">
            <MoonIcon aria-hidden="true" />
            داكن
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system" className="min-h-11">
            <MonitorIcon aria-hidden="true" />
            تلقائي (النظام)
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
