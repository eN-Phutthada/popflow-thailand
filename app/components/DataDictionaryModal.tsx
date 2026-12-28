'use client';

import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useLocale } from '../i18n';

interface DataDictionaryModalProps {
  open?: boolean;
  onClose: () => void;
}

export default function DataDictionaryModal({
  open = true,
  onClose,
}: DataDictionaryModalProps) {
  const { t } = useLocale();
  const dd = t.dataDictionary;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="thin-scrollbar max-h-[85dvh] w-full max-w-md gap-0 overflow-y-auto rounded-2xl border border-zinc-200/85 bg-white p-5 text-sm text-zinc-800 shadow-2xl sm:max-w-md"
      >
        <DialogHeader className="flex-row items-start justify-between gap-2 border-b border-zinc-200 pb-3 text-left">
          <div className="space-y-0.5">
            <DialogTitle className="text-base font-bold text-zinc-900">
              {dd.title}
            </DialogTitle>
            <DialogDescription className="text-xs text-zinc-600">
              {dd.subtitle}
            </DialogDescription>
          </div>
          <DialogClose asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={dd.closeAriaLabel}
              className="flex h-8 w-8 shrink-0 text-zinc-600 hover:bg-zinc-200 hover:text-zinc-900"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </DialogClose>
        </DialogHeader>

        <div className="mt-3.5 space-y-3 text-xs leading-relaxed text-zinc-700">
          <div className="rounded-lg bg-zinc-50 p-3">
            <div className="font-semibold text-zinc-900">
              {dd.section1Title}
            </div>
            <p className="mt-0.5 text-zinc-600">
              {dd.section1BodyBefore}
              <strong>{dd.section1BodyStrong}</strong>
              {dd.section1BodyAfter}
            </p>
          </div>

          <div className="rounded-lg bg-zinc-50 p-3">
            <div className="font-semibold text-zinc-900">
              {dd.section2Title}
            </div>
            <p className="mt-0.5 text-zinc-600">
              {dd.section2BodyBefore}
              <strong>{dd.section2BodyStrong}</strong>
              {dd.section2BodyAfter}
            </p>
          </div>

          <div className="rounded-lg bg-zinc-50 p-3">
            <div className="font-semibold text-zinc-900">
              {dd.section3Title}
            </div>
            <p className="mt-0.5 text-zinc-600">{dd.section3Body}</p>
          </div>

          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3">
            <div className="font-semibold text-emerald-950">
              {dd.section4Title}
            </div>
            <p className="mt-0.5 text-emerald-900/90">
              {dd.section4BodyBefore}
              <strong>{dd.section4BodyStrong}</strong>
              {dd.section4BodyAfter}
            </p>
          </div>

          <p className="rounded-lg border border-violet-200/80 bg-violet-50/60 px-3 py-2 text-[11px] font-medium text-violet-950">
            {dd.tipText}
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
