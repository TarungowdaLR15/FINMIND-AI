import React from 'react';
import { ExternalLink } from 'lucide-react';
import type { Citation } from '../shared/types.ts';

export function Panel({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-xl border border-[#26364C] bg-[#101A2A] ${className}`}>
      {children}
    </div>
  );
}

export function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[#26364C]/80 pb-5">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-[#EDF4FF]">
          {title}
        </h1>
        {subtitle ? (
          <p className="max-w-2xl text-sm text-[#91A2B9]">{subtitle}</p>
        ) : null}
      </div>
      {action ? <div className="flex items-center gap-2.5 shrink-0">{action}</div> : null}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  secondaryAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryAction?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#26364C] bg-[#101A2A]/60 px-6 py-12 text-center">
      <h3 className="font-display text-base font-semibold text-[#EDF4FF]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-[#91A2B9]">{description}</p>
      {(actionLabel && onAction) || secondaryAction ? (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          {actionLabel && onAction ? (
            <button
              type="button"
              onClick={onAction}
              className="rounded-lg bg-[#35BFFF] px-4 py-2 text-xs font-semibold text-[#080D18] transition-colors hover:bg-[#5CCBFF] cursor-pointer whitespace-nowrap"
            >
              {actionLabel}
            </button>
          ) : null}
          {secondaryAction}
        </div>
      ) : null}
    </div>
  );
}

export function ErrorBanner({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-4 rounded-lg border border-[#FF5968]/40 bg-[#FF5968]/10 px-4 py-3 text-sm text-[#FFB4BC]"
    >
      <span>{message}</span>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          className="text-xs font-medium text-[#EDF4FF] underline underline-offset-2 cursor-pointer shrink-0"
        >
          Dismiss
        </button>
      ) : null}
    </div>
  );
}

export function CitationsStrip({ citations }: { citations: Citation[] }) {
  if (!citations || citations.length === 0) return null;
  return (
    <div className="mt-3 border-t border-[#26364C]/70 pt-3">
      <p className="text-xs font-medium text-[#91A2B9]">Verified sources</p>
      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1.5">
        {citations.map((c, idx) => (
          <a
            key={`${c.url}-${idx}`}
            href={c.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs text-[#35BFFF] hover:text-[#75D4FF] underline decoration-[#35BFFF]/30 underline-offset-2 max-w-[260px]"
          >
            <span className="truncate">{c.title || c.url}</span>
            <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
          </a>
        ))}
      </div>
    </div>
  );
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}
