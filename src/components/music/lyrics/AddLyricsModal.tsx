"use client";

import React, { useMemo, useRef, useState } from 'react';
import { attachEstimatedWordTimings, detectLyrics } from '@/lib/lyrics';
import { LyricsData, setCachedLyrics } from './useLyrics';
import { ResponsiveSheet, type ResponsiveSheetHeaderProps } from '@/components/ui/ResponsiveSheet';
import { CloseIcon, EditIcon, InfoIcon, WarningIcon, CheckIcon } from '../icons';

export interface AddLyricsModalProps {
  isOpen: boolean;
  onClose: () => void;
  trackId: string | null;
  trackName?: string;
  artistName?: string;
  durationMs?: number;
  initialLyrics?: string;
  sessionSecret: string;
  onSessionSecretChange: (secret: string) => void;
  onSaveSuccess: (data: LyricsData) => void;
}

export function AddLyricsModal({
  isOpen,
  onClose,
  trackId,
  trackName,
  artistName,
  durationMs,
  initialLyrics = '',
  sessionSecret,
  onSessionSecretChange,
  onSaveSuccess,
}: AddLyricsModalProps) {
  const [isSavingLyrics, setIsSavingLyrics] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const renderHeader = ({ Title, Close }: ResponsiveSheetHeaderProps) => (
    <div className="flex items-center justify-between gap-2">
      <div className="min-w-0">
        <Title className="font-pixel text-body font-bold text-[var(--color-dark)] flex items-center gap-2">
          <EditIcon size={16} /> ADD LYRICS (EDIT MODE)
        </Title>
        <p className="font-pixel text-caption text-[var(--color-text-muted)] truncate mt-0.5">
          {trackName} — {artistName}
        </p>
      </div>
      <Close
        disabled={isSavingLyrics}
        aria-label="Close modal"
        className="w-10 h-10 sm:w-7 sm:h-7 min-w-[40px] min-h-[40px] sm:min-w-[28px] sm:min-h-[28px] flex items-center justify-center rounded-full bg-white border border-[var(--color-muted)] hover:bg-[var(--color-vibrant)] hover:text-[var(--on-vibrant)] text-[var(--color-dark)] disabled:opacity-50 shrink-0"
      >
        <CloseIcon size={14} />
      </Close>
    </div>
  );

  return (
    <ResponsiveSheet
      open={isOpen}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      title="ADD LYRICS (EDIT MODE)"
      renderHeader={renderHeader}
      initialFocusNonTouch={textareaRef}
      dismissible={!isSavingLyrics}
      virtualKeyboard
      backdropClassName="bg-black/60 backdrop-blur-xs"
      popupClassName="bg-[var(--color-bg)] border-4 border-[var(--color-dark)] sm:rounded-2xl sm:max-w-lg shadow-[6px_6px_0_var(--color-dark)] text-[var(--color-dark)]"
      headerClassName="px-5 sm:px-6 pt-3 sm:pt-5 pb-3 border-b-2 border-[var(--color-muted)]"
      bodyClassName="p-5 sm:p-6 pt-4 flex flex-col gap-4"
    >
      <AddLyricsBody
        onClose={onClose}
        trackId={trackId}
        durationMs={durationMs}
        initialLyrics={initialLyrics}
        sessionSecret={sessionSecret}
        onSessionSecretChange={onSessionSecretChange}
        onSaveSuccess={onSaveSuccess}
        isSavingLyrics={isSavingLyrics}
        setIsSavingLyrics={setIsSavingLyrics}
        textareaRef={textareaRef}
      />
    </ResponsiveSheet>
  );
}

interface AddLyricsBodyProps {
  onClose: () => void;
  trackId: string | null;
  durationMs?: number;
  initialLyrics: string;
  sessionSecret: string;
  onSessionSecretChange: (secret: string) => void;
  onSaveSuccess: (data: LyricsData) => void;
  isSavingLyrics: boolean;
  setIsSavingLyrics: (saving: boolean) => void;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
}

function AddLyricsBody({
  onClose,
  trackId,
  durationMs,
  initialLyrics,
  sessionSecret,
  onSessionSecretChange,
  onSaveSuccess,
  isSavingLyrics,
  setIsSavingLyrics,
  textareaRef,
}: AddLyricsBodyProps) {
  const [manualLyricsInput, setManualLyricsInput] = useState<string>(initialLyrics);
  const [manualSecretInput, setManualSecretInput] = useState<string>('');
  const [saveLyricsError, setSaveLyricsError] = useState<string | null>(null);

  const detection = useMemo(() => {
    return detectLyrics(manualLyricsInput, durationMs);
  }, [manualLyricsInput, durationMs]);

  const handleSaveManualLyrics = async (options?: { forcePlain?: boolean }) => {
    if (!trackId) return;
    const forcePlain = Boolean(options?.forcePlain);
    const secretToUse = sessionSecret || manualSecretInput;
    if (!secretToUse) {
      setSaveLyricsError('Admin Secret is required.');
      return;
    }
    if (!manualLyricsInput.trim()) {
      setSaveLyricsError('Please paste some lyrics.');
      return;
    }

    setIsSavingLyrics(true);
    setSaveLyricsError(null);

    try {
      const res = await fetch('/api/lyrics', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-scrapbook-secret': secretToUse,
        },
        body: JSON.stringify({
          trackId,
          lyrics: manualLyricsInput,
          durationMs,
          forcePlain,
        }),
      });

      if (res.status === 401) {
        setSaveLyricsError('Invalid Admin Secret.');
        setIsSavingLyrics(false);
        return;
      }

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setSaveLyricsError(errData.error || 'Failed to save lyrics.');
        setIsSavingLyrics(false);
        return;
      }

      const data: LyricsData = await res.json();
      onSessionSecretChange(secretToUse);

      if (data.synced) {
        data.synced = attachEstimatedWordTimings(data.synced);
      }
      setCachedLyrics(trackId, data);
      onSaveSuccess(data);
      onClose();
      setManualLyricsInput('');
    } catch (e: unknown) {
      setSaveLyricsError(e instanceof Error ? e.message : 'An error occurred.');
    } finally {
      setIsSavingLyrics(false);
    }
  };

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="manual-lyrics-input"
          className="font-pixel text-caption font-bold text-[var(--color-dark)]"
        >
          Lyrics (Paste time-ranges, LRC with timestamps, or plain text):
        </label>
        <textarea
          id="manual-lyrics-input"
          ref={textareaRef}
          rows={8}
          value={manualLyricsInput}
          onChange={(e) => setManualLyricsInput(e.target.value)}
          placeholder={`• 0:19 – 0:35 | first line\nsecond line\n\n...or standard LRC [00:12.34], or plain lyrics.`}
          className="w-full font-mono text-caption max-sm:text-base pointer-coarse:text-base p-3 border-2 border-[var(--color-dark)] rounded-xl outline-none focus:bg-[var(--color-light)] resize-y"
        />
      </div>

      {/* Format Preview */}
      {manualLyricsInput.trim() && (
        <div className="font-pixel text-caption px-3 py-2 rounded-xl bg-[var(--color-light)] border-2 border-[var(--color-dark)] text-[var(--color-dark)] flex items-center justify-between gap-2">
          <span className="font-bold flex items-center gap-1.5 truncate">
            <span className="text-[var(--color-vibrant)] inline-flex items-center"><InfoIcon size={14} /></span>
            {detection.previewText}
          </span>
          {detection.isValid && detection.type !== 'plain' && (
            <span className="text-meta text-[var(--color-text-muted)] shrink-0 font-bold">
              {detection.type === 'synced_range' ? 'Time-range paste' : 'LRC'}
            </span>
          )}
        </div>
      )}

      {detection.validationError && manualLyricsInput.trim() && (
        <div className="font-pixel text-caption text-amber-900 bg-amber-100 border border-amber-300 p-2.5 rounded-xl">
          <span className="inline-flex items-center gap-1"><WarningIcon size={14} /> {detection.validationError}</span>
          <br />
          Saving will preserve this text as plain lyrics.
        </div>
      )}

      {!sessionSecret && (
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="manual-lyrics-secret"
            className="font-pixel text-caption font-bold text-[var(--color-dark)]"
          >
            Admin Secret:
          </label>
          <input
            id="manual-lyrics-secret"
            type="password"
            placeholder="Enter admin secret..."
            value={manualSecretInput}
            onChange={(e) => setManualSecretInput(e.target.value)}
            className="w-full font-pixel text-caption max-sm:text-base pointer-coarse:text-base p-2.5 border-2 border-[var(--color-dark)] rounded-xl outline-none focus:bg-[var(--color-light)]"
          />
        </div>
      )}

      {saveLyricsError && (
        <div className="font-pixel text-caption text-red-600 bg-red-50 border border-red-200 p-2.5 rounded-lg">
          {saveLyricsError}
        </div>
      )}

      <div className="flex items-center justify-between gap-3 pt-2">
        {detection.type !== 'plain' && detection.isValid ? (
          <button
            type="button"
            onClick={() => handleSaveManualLyrics({ forcePlain: true })}
            disabled={isSavingLyrics}
            className="font-pixel text-caption px-3 py-2 rounded-xl border-2 border-[var(--color-dark)] bg-white text-[var(--color-dark)] hover:bg-gray-100 active:scale-95 transition-all disabled:opacity-50"
          >
            Save as plain instead
          </button>
        ) : (
          <div />
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="font-pixel text-caption px-4 py-2 rounded-xl border-2 border-[var(--color-dark)] bg-white text-[var(--color-dark)] hover:bg-gray-50 active:scale-95 transition-[translate,scale] duration-(--motion-fast) ease-(--ease-out) motion-reduce:transition-none"
          >
            CANCEL
          </button>
          <button
            type="button"
            onClick={() => handleSaveManualLyrics({ forcePlain: false })}
            disabled={isSavingLyrics}
            className="font-pixel text-caption px-5 py-2 rounded-xl border-2 border-[var(--color-dark)] bg-[var(--color-light)] text-[var(--color-dark)] font-bold shadow-[2px_2px_0_var(--color-dark)] hover:-translate-y-0.5 active:scale-95 transition-[translate,scale] duration-(--motion-fast) ease-(--ease-out) motion-reduce:transition-none disabled:opacity-50 inline-flex items-center gap-1.5"
          >
            {isSavingLyrics ? 'SAVING…' : (<><CheckIcon size={14} /> SAVE LYRICS</>)}
          </button>
        </div>
      </div>
    </>
  );
}
