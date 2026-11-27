import React, { useState } from 'react';
import { X, AlertOctagon, FastForward, Check } from 'lucide-react';
import { STANDARD_BLOCKED_REASONS, STANDARD_SKIP_REASONS } from '../data/initialJobs';

interface ReasonSheetProps {
  type: 'blocked' | 'skip';
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (reason: string) => void;
  onSkipWithoutReason?: () => void;
}

export const ReasonSheet: React.FC<ReasonSheetProps> = ({
  type,
  isOpen,
  onClose,
  onSubmit,
  onSkipWithoutReason,
}) => {
  const [selectedReason, setSelectedReason] = useState<string>('');
  const [otherText, setOtherText] = useState<string>('');
  const [showOtherInput, setShowOtherInput] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string>('');

  if (!isOpen) return null;

  const isBlocked = type === 'blocked';
  const standardOptions = isBlocked ? STANDARD_BLOCKED_REASONS : STANDARD_SKIP_REASONS;

  const handleSelectOption = (option: string) => {
    setSelectedReason(option);
    setShowOtherInput(false);
    setValidationError('');
  };

  const handleSelectOther = () => {
    setSelectedReason('Other');
    setShowOtherInput(true);
    setValidationError('');
  };

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    let finalReason = selectedReason;
    if (selectedReason === 'Other') {
      finalReason = otherText.trim();
    }

    if (isBlocked && (!finalReason || finalReason.length === 0)) {
      setValidationError('Please select or specify a reason why this step is blocked.');
      return;
    }

    onSubmit(finalReason || (isBlocked ? 'Blocked' : 'Skipped'));
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs transition-opacity animate-in fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reason-sheet-title"
    >
      {/* Backdrop tap to close */}
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />

      {/* Sheet Content */}
      <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-5 sm:p-6 z-10 max-h-[90vh] flex flex-col animate-in slide-in-from-bottom duration-200">
        {/* Grab Handle */}
        <div className="w-12 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-4 sm:hidden" />

        {/* Header */}
        <div className="flex items-start justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isBlocked
                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-400'
                  : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
              }`}
            >
              {isBlocked ? (
                <AlertOctagon className="w-5 h-5" aria-hidden="true" />
              ) : (
                <FastForward className="w-5 h-5" aria-hidden="true" />
              )}
            </div>
            <div>
              <h2 id="reason-sheet-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {isBlocked ? 'Why is this blocked?' : 'Why are you skipping this?'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isBlocked ? 'A reason is required to notify dispatch.' : '(optional)'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-11 h-11 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body / Options */}
        <div className="py-4 space-y-2.5 overflow-y-auto flex-1">
          {standardOptions.map((opt) => {
            const isSelected = selectedReason === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => handleSelectOption(opt)}
                className={`w-full min-h-[52px] px-4 py-3 rounded-xl text-left text-sm sm:text-base font-medium flex items-center justify-between border transition-all ${
                  isSelected
                    ? isBlocked
                      ? 'border-rose-500 bg-rose-50 text-rose-900 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-700 ring-2 ring-rose-500/20'
                      : 'border-slate-800 bg-slate-50 text-slate-900 dark:bg-slate-800/60 dark:text-slate-100 dark:border-slate-600 ring-2 ring-slate-400/20'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <span>{opt}</span>
                {isSelected && (
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                      isBlocked
                        ? 'bg-rose-600 text-white'
                        : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </div>
                )}
              </button>
            );
          })}

          {/* Other option */}
          <button
            type="button"
            onClick={handleSelectOther}
            className={`w-full min-h-[52px] px-4 py-3 rounded-xl text-left text-sm sm:text-base font-medium flex items-center justify-between border transition-all ${
              selectedReason === 'Other'
                ? isBlocked
                  ? 'border-rose-500 bg-rose-50 text-rose-900 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-700 ring-2 ring-rose-500/20'
                  : 'border-slate-800 bg-slate-50 text-slate-900 dark:bg-slate-800/60 dark:text-slate-100 dark:border-slate-600 ring-2 ring-slate-400/20'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/50'
            }`}
          >
            <span>Other reason…</span>
            {selectedReason === 'Other' && (
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                  isBlocked
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
              </div>
            )}
          </button>

          {/* Other Free Text Input */}
          {showOtherInput && (
            <div className="pt-2 animate-in fade-in">
              <label htmlFor="other-reason-text" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Describe the specific issue:
              </label>
              <textarea
                id="other-reason-text"
                rows={3}
                value={otherText}
                onChange={(e) => {
                  setOtherText(e.target.value);
                  if (validationError) setValidationError('');
                }}
                placeholder={isBlocked ? "e.g. Part barcode missing from inventory pallet..." : "e.g. Step superseded by pre-assembled kit..."}
                className="w-full p-3 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-100"
                autoFocus
              />
            </div>
          )}

          {validationError && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400 pt-1" role="alert">
              {validationError}
            </p>
          )}
        </div>

        {/* Footer Actions */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => handleSubmit()}
            className={`w-full min-h-[48px] rounded-xl font-bold text-sm sm:text-base flex items-center justify-center transition-transform active:scale-[0.98] ${
              isBlocked
                ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-md shadow-rose-600/20'
                : 'bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900'
            }`}
          >
            {isBlocked ? 'Confirm & Mark Blocked' : 'Confirm Skip'}
          </button>

          {!isBlocked && onSkipWithoutReason && (
            <button
              type="button"
              onClick={() => {
                onSkipWithoutReason();
                onClose();
              }}
              className="w-full min-h-[44px] text-center text-xs sm:text-sm font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 underline underline-offset-4 transition-colors"
            >
              Skip without a reason
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
