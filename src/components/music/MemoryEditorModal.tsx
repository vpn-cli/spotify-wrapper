"use client";

import React, { useMemo, useRef, useState } from 'react';
import { useMemoriesStore, type Memory } from '@/store/useMemoriesStore';
import { useRetainedValue } from '@/hooks/useRetainedValue';
import { ResponsiveSheet } from '@/components/ui/ResponsiveSheet';
import { haptic } from '@/lib/haptics';
import { CloseIcon, WarningIcon, MusicNoteIcon } from './icons';
import './pages.css';

interface MemoryEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  entity: any | null;
  entityType: 'track' | 'artist' | 'playlist' | null;
  memoryId?: string | null;
}

interface MemoryTarget {
  entity: any | null;
  entityType: 'track' | 'artist' | 'playlist' | null;
  memoryId?: string | null;
}

export function MemoryEditorModal({
  isOpen,
  onClose,
  entity,
  entityType,
  memoryId,
}: MemoryEditorModalProps) {
  const memories = useMemoriesStore((state) => state.memories);
  const noteRef = useRef<HTMLTextAreaElement>(null);

  const target = useMemo<MemoryTarget | null>(
    () => (isOpen && (entity || memoryId) ? { entity, entityType, memoryId } : null),
    [isOpen, entity, entityType, memoryId]
  );

  const { open, value: retainedTarget, onOpenChangeComplete } = useRetainedValue(target);

  const activeEntity = retainedTarget?.entity ?? null;
  const activeEntityType = retainedTarget?.entityType ?? null;
  const activeMemoryId = retainedTarget?.memoryId ?? null;

  const existingMemory = activeMemoryId
    ? memories.find((m) => m.id === activeMemoryId) ?? null
    : activeEntity
    ? memories.find((m) => m.spotifyUri === activeEntity.uri) ?? null
    : null;

  const hasRenderableTarget = Boolean(activeEntity || existingMemory);
  const displayTitle = existingMemory ? 'EDIT MEMORY' : 'ADD MEMORY';

  return (
    <ResponsiveSheet
      open={open && hasRenderableTarget}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      onOpenChangeComplete={onOpenChangeComplete}
      title={displayTitle}
      initialFocusNonTouch={noteRef}
      virtualKeyboard
      backdropClassName="bg-[var(--color-light)]/80 backdrop-blur-sm"
      popupClassName="bg-white border-4 border-[var(--color-muted)] sm:rounded-3xl sm:max-w-sm shadow-[0_10px_40px_rgba(255,105,180,0.4)]"
      headerClassName="px-5 sm:px-6 pt-3 pb-2 border-b-2 border-[var(--color-light)]"
      titleClassName="font-pixel text-body font-bold text-[var(--color-dark)]"
      bodyClassName="p-5 sm:p-6 pt-4 flex flex-col gap-4"
    >
      {hasRenderableTarget && (
        <MemoryEditorBody
          entity={activeEntity}
          entityType={activeEntityType}
          existingMemory={existingMemory}
          onClose={onClose}
          noteRef={noteRef}
        />
      )}
    </ResponsiveSheet>
  );
}

interface MemoryEditorBodyProps {
  entity: any | null;
  entityType: 'track' | 'artist' | 'playlist' | null;
  existingMemory: Memory | null;
  onClose: () => void;
  noteRef: React.RefObject<HTMLTextAreaElement | null>;
}

function MemoryEditorBody({
  entity,
  entityType,
  existingMemory,
  onClose,
  noteRef,
}: MemoryEditorBodyProps) {
  const addMemory = useMemoriesStore((state) => state.addMemory);
  const updateMemory = useMemoriesStore((state) => state.updateMemory);
  const error = useMemoriesStore((state) => state.error);
  const clearError = useMemoriesStore((state) => state.clearError);

  const [note, setNote] = useState(existingMemory?.note || '');
  const [category, setCategory] = useState(existingMemory?.category || '');
  const [dateLabel, setDateLabel] = useState(existingMemory?.dateLabel || '');

  const handleSave = () => {
    if (!note.trim()) return;

    if (existingMemory) {
      updateMemory(existingMemory.id, {
        note: note.trim(),
        category: category.trim() || undefined,
        dateLabel: dateLabel.trim() || undefined,
      });
    } else if (entity && entityType) {
      addMemory({
        spotifyUri: entity.uri,
        entityType,
        note: note.trim(),
        category: category.trim() || undefined,
        dateLabel: dateLabel.trim() || undefined,
      });
    }

    haptic('success');
    onClose();
  };

  const displayType = entityType || existingMemory?.entityType || 'UNKNOWN';
  const displayName = entity?.name || 'UNKNOWN ENTITY';
  const imageSrc = entity?.album?.images?.[0]?.url || entity?.images?.[0]?.url;

  return (
    <>
      {error && (
        <div className="pg-message bg-[var(--color-light)] border border-[var(--color-vibrant)] text-[var(--color-vibrant)] p-2.5 rounded-xl font-pixel text-caption flex items-center justify-between font-bold shadow-2xs">
          <span className="flex items-center gap-1.5">
            <WarningIcon size={14} className="shrink-0 text-[var(--color-vibrant)]" />
            {error}
          </span>
          <button
            type="button"
            onClick={clearError}
            className="text-[var(--color-dark)] hover:opacity-75 w-6 h-6 min-w-[24px] min-h-[24px] rounded flex items-center justify-center"
            aria-label="Clear error"
          >
            <CloseIcon size={12} />
          </button>
        </div>
      )}

      <div className="flex items-center gap-3 bg-[var(--color-light)] border border-[var(--color-muted)] p-2.5 rounded-xl">
        {imageSrc ? (
          <img src={imageSrc} className="w-10 h-10 rounded-lg object-cover border border-[var(--color-muted)]" alt="" />
        ) : (
          <div className="w-10 h-10 rounded-lg bg-[var(--color-light)] flex items-center justify-center text-[var(--color-dark)]">
            <MusicNoteIcon size={18} />
          </div>
        )}
        <div className="flex flex-col min-w-0">
          <span className="font-pixel text-caption font-bold text-[var(--color-dark)] truncate">{displayName}</span>
          <span className="font-pixel text-caption text-[var(--color-dark)] uppercase font-bold">{displayType}</span>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="memory-note"
          className="font-pixel text-caption font-bold uppercase tracking-wider text-[var(--color-dark)]"
        >
          PERSONAL NOTE (REQUIRED)
        </label>
        <textarea
          id="memory-note"
          ref={noteRef}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="w-full bg-[var(--color-light)] border-2 border-[var(--color-muted)] rounded-xl p-2.5 font-pixel text-meta max-sm:text-base pointer-coarse:text-base text-[var(--color-dark)] placeholder:text-[var(--color-dark)]/80 focus:border-[var(--color-vibrant)] focus:ring-2 focus:ring-[var(--color-vibrant)]/20 outline-none min-h-[80px] resize-none"
          placeholder="Why is this special to you?"
          maxLength={500}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="memory-category"
          className="font-pixel text-caption font-bold uppercase tracking-wider text-[var(--color-dark)]"
        >
          CATEGORY (OPTIONAL)
        </label>
        <input
          id="memory-category"
          type="text"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="w-full bg-[var(--color-light)] border-2 border-[var(--color-muted)] rounded-xl px-3 py-2 font-pixel text-meta max-sm:text-base pointer-coarse:text-base text-[var(--color-dark)] placeholder:text-[var(--color-dark)]/80 focus:border-[var(--color-vibrant)] focus:ring-2 focus:ring-[var(--color-vibrant)]/20 outline-none"
          placeholder="e.g. Favorite, Discovery"
          maxLength={30}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="memory-date-label"
          className="font-pixel text-caption font-bold uppercase tracking-wider text-[var(--color-dark)]"
        >
          DATE LABEL (OPTIONAL)
        </label>
        <input
          id="memory-date-label"
          type="text"
          value={dateLabel}
          onChange={(e) => setDateLabel(e.target.value)}
          className="w-full bg-[var(--color-light)] border-2 border-[var(--color-muted)] rounded-xl px-3 py-2 font-pixel text-meta max-sm:text-base pointer-coarse:text-base text-[var(--color-dark)] placeholder:text-[var(--color-dark)]/80 focus:border-[var(--color-vibrant)] focus:ring-2 focus:ring-[var(--color-vibrant)]/20 outline-none"
          placeholder="e.g. Summer 2021"
          maxLength={30}
        />
      </div>

      <div className="flex gap-2 mt-2">
        <button
          type="button"
          onClick={onClose}
          className="flex-1 bg-white text-[var(--color-dark)] border-2 border-[var(--color-muted)] py-2.5 rounded-xl font-pixel text-caption font-bold hover:bg-[var(--color-light)] active:scale-95 transition-[background-color,scale]"
        >
          CANCEL
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={!note.trim()}
          className="flex-1 bg-[var(--color-vibrant)] hover:bg-[var(--color-vibrant)] text-[var(--on-vibrant)] py-2.5 rounded-xl font-pixel text-caption font-bold hover:scale-105 active:scale-95 motion-reduce:hover:scale-100 motion-reduce:active:scale-100 disabled:opacity-50 disabled:cursor-not-allowed transition-[transform,scale,opacity,background-color,color,box-shadow] duration-150 ease-in-out shadow-xs"
        >
          SAVE
        </button>
      </div>
    </>
  );
}
