"use client";

export type MorphKind = "playlist" | "artist" | "album" | "vibe";

export interface ActiveMorph {
  morphId: string;
  kind: MorphKind;
  entityId: string;
  vtName: string;
}

const listeners = new Set<() => void>();
let activeMorph: ActiveMorph | null = null;
let morphSeq = 0;

function emit() {
  listeners.forEach((listener) => listener());
}

export function makeMorphId(
  kind: MorphKind,
  id: string,
  origin: string,
  index?: number
): string {
  return index !== undefined ? `${kind}:${id}:${origin}:${index}` : `${kind}:${id}:${origin}`;
}

export function parseMorphKind(morphId: string): MorphKind | null {
  const prefix = morphId.split(":")[0];
  if (prefix === "playlist" || prefix === "artist" || prefix === "album" || prefix === "vibe") {
    return prefix;
  }
  return null;
}

export function parseMorphEntityId(morphId: string): string | null {
  const parts = morphId.split(":");
  return parts.length >= 2 && parts[1] ? parts[1] : null;
}

export function toViewTransitionName(kind: MorphKind, seq?: number): string {
  return seq !== undefined ? `mw-morph-${kind}-${seq}` : `mw-morph-${kind}`;
}

export const morphStore = {
  getSnapshot(): ActiveMorph | null {
    return activeMorph;
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  setActive(
    morphId: string,
    kind: MorphKind,
    entityId: string,
    options?: { forceNewSequence?: boolean }
  ): void {
    if (
      !options?.forceNewSequence &&
      activeMorph &&
      activeMorph.morphId === morphId &&
      activeMorph.kind === kind &&
      activeMorph.entityId === entityId
    ) {
      return;
    }
    morphSeq += 1;
    activeMorph = {
      morphId,
      kind,
      entityId,
      vtName: toViewTransitionName(kind, morphSeq),
    };
    emit();
  },
  setActiveByMorphId(morphId: string | null): void {
    if (!morphId) {
      this.clear();
      return;
    }
    const kind = parseMorphKind(morphId);
    const entityId = parseMorphEntityId(morphId);
    if (!kind || !entityId) {
      this.clear();
      return;
    }
    this.setActive(morphId, kind, entityId, { forceNewSequence: true });
  },
  ensureActiveSync(morphId: string, kind: MorphKind, entityId: string): void {
    this.setActive(morphId, kind, entityId);
  },
  clear(): void {
    if (activeMorph === null) return;
    activeMorph = null;
    emit();
  },
};
