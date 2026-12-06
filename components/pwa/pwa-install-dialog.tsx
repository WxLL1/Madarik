"use client";

import {
  DownloadIcon,
  EllipsisVerticalIcon,
  PlusSquareIcon,
  ShareIcon,
  SmartphoneIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type PwaGuideVariant = "ios-safari" | "ios-browser" | "android-manual";

interface PwaInstallDialogProps {
  readonly open: boolean;
  readonly variant: PwaGuideVariant;
  readonly onOpenChange: (open: boolean) => void;
}

export function PwaInstallDialog({
  open,
  variant,
  onOpenChange,
}: PwaInstallDialogProps) {
  const isAndroid = variant === "android-manual";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>تثبيت مدارك على جهازك</DialogTitle>
          <DialogDescription>
            {isAndroid
              ? "اتّبع الخطوات الآتية في متصفح الجوال لفتح مدارك كتطبيق مستقل:"
              : variant === "ios-browser"
                ? "يفضّل فتح الموقع في متصفح سفاري، ثم اتّباع الخطوات الآتية لإضافة مدارك:"
                : "اتّبع الخطوات الآتية في متصفح سفاري لفتح مدارك كتطبيق مستقل على شاشتك الرئيسية:"}
          </DialogDescription>
        </DialogHeader>

        {isAndroid ? (
          <ol className="flex flex-col gap-3 py-1 text-sm leading-relaxed text-foreground">
            <li className="flex items-start gap-2.5 rounded-lg border bg-card p-3">
              <EllipsisVerticalIcon
                className="mt-0.5 size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span>
                <bdi className="font-semibold tabular-nums">1.</bdi> افتح قائمة المتصفح
                في الزاوية العلوية من الشاشة.
              </span>
            </li>
            <li className="flex items-start gap-2.5 rounded-lg border bg-card p-3">
              <DownloadIcon
                className="mt-0.5 size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span>
                <bdi className="font-semibold tabular-nums">2.</bdi> اختر «تثبيت
                التطبيق» أو «الإضافة إلى الشاشة الرئيسية».
              </span>
            </li>
            <li className="flex items-start gap-2.5 rounded-lg border bg-card p-3">
              <SmartphoneIcon
                className="mt-0.5 size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span>
                <bdi className="font-semibold tabular-nums">3.</bdi> أكّد التثبيت لتظهر
                أيقونة مدارك على شاشة جوالك الرئيسية.
              </span>
            </li>
          </ol>
        ) : (
          <ol className="flex flex-col gap-3 py-1 text-sm leading-relaxed text-foreground">
            <li className="flex items-start gap-2.5 rounded-lg border bg-card p-3">
              <ShareIcon
                className="mt-0.5 size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span>
                <bdi className="font-semibold tabular-nums">1.</bdi> اضغط على زر
                المشاركة في أسفل شاشة المتصفح.
              </span>
            </li>
            <li className="flex items-start gap-2.5 rounded-lg border bg-card p-3">
              <PlusSquareIcon
                className="mt-0.5 size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span>
                <bdi className="font-semibold tabular-nums">2.</bdi> اختر «إضافة إلى
                الصفحة الرئيسية» من القائمة.
              </span>
            </li>
            <li className="flex items-start gap-2.5 rounded-lg border bg-card p-3">
              <span
                aria-hidden="true"
                className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded bg-primary/15 text-xs font-bold text-primary"
              >
                +
              </span>
              <span>
                <bdi className="font-semibold tabular-nums">3.</bdi> اضغط «إضافة» في
                أعلى الشاشة لإظهار أيقونة مدارك.
              </span>
            </li>
          </ol>
        )}

        <DialogFooter>
          <Button
            type="button"
            className="h-11 w-full sm:w-auto"
            onClick={() => onOpenChange(false)}
          >
            حسنًا
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
