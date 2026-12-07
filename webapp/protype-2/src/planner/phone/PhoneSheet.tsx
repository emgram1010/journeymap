/**
 * MOB-1 — one sheet for every phone dialog: full width, slides up from the
 * bottom, title + 44px close at the top, an optional sticky footer that stays
 * above the phone keyboard (the sheet is capped at the visible height).
 */
import type React from 'react';
import {useEffect} from 'react';
import {X} from 'lucide-react';

interface PhoneSheetProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Full height (forms) vs. sized to content (menus). */
  tall?: boolean;
  testId?: string;
}

export function PhoneSheet({title, onClose, children, footer, tall, testId}: PhoneSheetProps) {
  // Stop the page behind from scrolling while a sheet is open.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  return (
    <div className="fixed inset-0 z-[45] flex flex-col justify-end bg-neutral-950/40" onClick={onClose}>
      <div
        role="dialog"
        aria-label={title}
        data-testid={testId}
        className={`bg-white rounded-t-2xl shadow-xl flex flex-col w-full ${tall ? 'h-[92dvh]' : 'max-h-[85dvh]'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 pl-4 pr-1 h-14 border-b border-neutral-200 shrink-0">
          <h2 className="text-base font-semibold text-neutral-900 truncate">{title}</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="w-11 h-11 flex items-center justify-center rounded-full text-neutral-600 active:bg-neutral-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">{children}</div>
        {footer && (
          <div className="shrink-0 border-t border-neutral-200 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-white">{footer}</div>
        )}
      </div>
    </div>
  );
}

/** A full-width 52px menu row. */
export function SheetRow({
  icon,
  label,
  hint,
  onClick,
  disabled,
  danger,
  testId,
}: {
  icon?: React.ReactNode;
  label: string;
  hint?: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  testId?: string;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      disabled={disabled}
      className={`w-full min-h-[52px] flex items-center gap-3 px-4 py-2 text-left active:bg-neutral-100 disabled:opacity-40 ${
        danger ? 'text-red-700' : 'text-neutral-900'
      }`}
    >
      {icon && <span className="w-5 h-5 shrink-0 flex items-center justify-center text-neutral-500">{icon}</span>}
      <span className="flex-1 min-w-0">
        <span className="block text-[15px] font-medium">{label}</span>
        {hint && <span className="block text-xs text-neutral-500 mt-0.5">{hint}</span>}
      </span>
    </button>
  );
}
