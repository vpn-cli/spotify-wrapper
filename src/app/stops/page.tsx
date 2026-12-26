import type { Metadata } from 'next';
import { StopList } from './StopList';

export const metadata: Metadata = { title: 'Why the music stopped', robots: { index: false } };

export default function StopsPage() {
  return <StopList />;
}
