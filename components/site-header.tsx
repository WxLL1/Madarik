import Link from "next/link";

import { AccountMenu } from "@/components/auth/account-menu";
import { MadarikMark } from "@/components/madarik-mark";

export function SiteHeader() {
  return (
    <header className="pt-safe border-b border-border/70">
      <div className="mx-auto flex h-14 w-full max-w-3xl items-center px-4">
        <Link
          href="/"
          className="flex items-center gap-2 rounded-md py-3 text-foreground outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <MadarikMark className="size-6" />
          <span className="text-lg font-bold leading-snug">مدارك</span>
        </Link>
        <Link
          href="/about"
          className="ms-auto rounded-md py-3 text-sm text-muted-foreground outline-offset-2 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          عن مدارك
        </Link>
        <div className="ms-2 flex items-center">
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}
