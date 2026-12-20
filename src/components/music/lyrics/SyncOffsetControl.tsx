import React, { useRef, useState } from 'react';
import { ResponsiveSheet } from '@/components/ui/ResponsiveSheet';
import { CheckIcon, LockIcon } from '../icons';

export interface SyncOffsetControlProps {
  trackId: string | null;
  offsetMs: number;
  onOffsetChange: (newOffset: number) => void;
  onResync: () => void;
  sessionSecret: string;
  onSessionSecretChange: (secret: string) => void;
}

export function SyncOffsetControl({
  trackId,
  offsetMs,
  onOffsetChange,
  onResync,
  sessionSecret,
  onSessionSecretChange,
}: SyncOffsetControlProps) {
  const [isSecretModalOpen, setIsSecretModalOpen] = useState<boolean>(false);
  const [secretInput, setSecretInput] = useState<string>('');
  const [secretError, setSecretError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);
  const secretInputRef = useRef<HTMLInputElement>(null);

  const handleDecrease = () => {
    const next = Math.max(-5000, offsetMs - 100);
    onOffsetChange(next);
    onResync();
  };

  const handleIncrease = () => {
    const next = Math.min(5000, offsetMs + 100);
    onOffsetChange(next);
    onResync();
  };

  const saveOffsetWithSecret = async (secret: string) => {
    if (!trackId) return;
    setIsSaving(true);
    setSecretError(null);

    try {
      const res = await fetch('/api/lyrics', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-scrapbook-secret': secret,
        },
        body: JSON.stringify({
          trackId,
          offsetMs,
        }),
      });

      if (res.status === 401) {
        setSecretError('Invalid Admin Secret.');
        setIsSecretModalOpen(true);
        setIsSaving(false);
        return;
      }

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setSecretError(errData.error || 'Failed to save offset.');
        setIsSaving(false);
        return;
      }

      onSessionSecretChange(secret);
      setIsSecretModalOpen(false);
      setSecretInput('');
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2000);
    } catch (e: unknown) {
      setSecretError(e instanceof Error ? e.message : 'Network error.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveClick = () => {
    if (!trackId) return;
    if (sessionSecret) {
      saveOffsetWithSecret(sessionSecret);
    } else {
      setSecretError(null);
      setIsSecretModalOpen(true);
    }
  };

  return (
    <>
      <div
        data-precision="true"
        className="flex items-center gap-1.5 bg-white/90 border border-[var(--color-dark)]/40 rounded-full px-2.5 py-1 min-h-[36px] shadow-xs"
      >
        <button
          type="button"
          data-cursor="music"
          onClick={handleDecrease}
          disabled={offsetMs <= -5000}
          className="font-pixel text-meta font-bold min-h-[28px] py-1 px-2.5 flex items-center justify-center rounded hover:bg-[var(--color-light)] text-[var(--color-dark)] transition-[color,background-color,border-color,scale] active:scale-95 disabled:opacity-40"
          title="Minus 100ms"
        >
          -100ms
        </button>
        <span
          className="font-mono text-meta font-bold text-[var(--color-dark)] min-w-[68px] text-center select-none"
          title="Current lyric offset"
        >
          {offsetMs > 0 ? `+${offsetMs}ms` : `${offsetMs}ms`}
        </span>
        <button
          type="button"
          data-cursor="music"
          onClick={handleIncrease}
          disabled={offsetMs >= 5000}
          className="font-pixel text-meta font-bold min-h-[28px] py-1 px-2.5 flex items-center justify-center rounded hover:bg-[var(--color-light)] text-[var(--color-dark)] transition-[color,background-color,border-color,scale] active:scale-95 disabled:opacity-40"
          title="Plus 100ms"
        >
          +100ms
        </button>
        <button
          type="button"
          data-cursor="music"
          onClick={handleSaveClick}
          disabled={isSaving}
          className="font-pixel text-meta font-bold min-h-[28px] py-1 px-3 ml-1 rounded-full border border-[var(--color-dark)] bg-[var(--color-light)] text-[var(--color-dark)] hover:bg-[var(--color-muted)]/40 transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center"
          title="Save sync offset to database"
        >
          {isSaving ? '…' : saveSuccess ? <CheckIcon size={14} /> : 'Save'}
        </button>
      </div>

      <ResponsiveSheet
        open={isSecretModalOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setIsSecretModalOpen(false);
            setSecretError(null);
          }
        }}
        title={
          <span className="flex items-center gap-1.5">
            <LockIcon size={14} /> ADMIN SECRET
          </span>
        }
        initialFocusNonTouch={secretInputRef}
        dismissible={!isSaving}
        virtualKeyboard
        backdropClassName="bg-black/60 backdrop-blur-xs"
        popupClassName="bg-[var(--color-bg)] border-4 border-[var(--color-dark)] sm:rounded-2xl sm:max-w-sm shadow-[6px_6px_0_var(--color-dark)] text-[var(--color-dark)]"
        headerClassName="px-5 pt-3 sm:pt-4 pb-2 border-b-2 border-[var(--color-muted)]"
        titleClassName="font-pixel text-body font-bold text-[var(--color-dark)]"
        bodyClassName="p-5 flex flex-col gap-3"
      >
        <p className="font-pixel text-meta text-[var(--color-text-muted)]">
          Enter admin secret to save offset ({offsetMs > 0 ? `+${offsetMs}ms` : `${offsetMs}ms`}).
        </p>

        <input
          ref={secretInputRef}
          type="password"
          placeholder="Enter admin secret..."
          value={secretInput}
          onChange={(e) => setSecretInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && secretInput) saveOffsetWithSecret(secretInput);
          }}
          className="w-full font-pixel text-meta max-sm:text-base pointer-coarse:text-base p-2.5 border-2 border-[var(--color-dark)] rounded-xl outline-none focus:bg-[var(--color-light)]"
        />

        {secretError && (
          <div className="font-pixel text-meta text-red-600 bg-red-50 border border-red-200 p-2 rounded-lg">
            {secretError}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              setIsSecretModalOpen(false);
              setSecretError(null);
            }}
            disabled={isSaving}
            className="font-pixel text-meta min-h-[32px] px-3 py-1.5 rounded-xl border-2 border-[var(--color-dark)] bg-white text-[var(--color-dark)] hover:bg-gray-50 active:scale-95 transition-[translate,scale] duration-(--motion-fast) ease-(--ease-out) motion-reduce:transition-none inline-flex items-center justify-center disabled:opacity-50"
          >
            CANCEL
          </button>
          <button
            type="button"
            onClick={() => saveOffsetWithSecret(secretInput)}
            disabled={isSaving || !secretInput}
            className="font-pixel text-meta min-h-[32px] px-4 py-1.5 rounded-xl border-2 border-[var(--color-dark)] bg-[var(--color-light)] text-[var(--color-dark)] font-bold shadow-[2px_2px_0_var(--color-dark)] hover:-translate-y-0.5 active:scale-95 transition-[translate,scale] duration-(--motion-fast) ease-(--ease-out) motion-reduce:transition-none disabled:opacity-50 inline-flex items-center justify-center gap-1"
          >
            {isSaving ? 'SAVING…' : (<><CheckIcon size={13} /> SAVE</>)}
          </button>
        </div>
      </ResponsiveSheet>
    </>
  );
}
