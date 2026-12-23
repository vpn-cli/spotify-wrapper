'use client';

import { ErrorCard, type ErrorCardProps } from '@/components/ErrorCard';

export default function ErrorPage({ error, retry }: ErrorCardProps) {
  return <ErrorCard error={error} retry={retry} />;
}
