'use client';

import React, { useEffect } from 'react';
import { StatusCard, statusCardPrimaryAction, statusCardSecondaryAction } from '@/components/StatusCard';
import { reportCrash } from '@/lib/crashReport';

export interface ErrorCardProps {
  error: unknown;
  retry: () => void;
}

export function ErrorCard({ error, retry }: ErrorCardProps) {
  useEffect(() => {
    reportCrash(error);
  }, [error]);

  return (
    <StatusCard title="Something went wrong" text="This page stopped working. Try again, or start over.">
      <button type="button" onClick={retry} className={statusCardPrimaryAction}>
        Try again
      </button>
      <button type="button" onClick={() => window.location.assign('/')} className={statusCardSecondaryAction}>
        Start over
      </button>
    </StatusCard>
  );
}
