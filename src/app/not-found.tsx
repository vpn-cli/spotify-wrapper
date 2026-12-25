import Link from 'next/link';
import { StatusCard, statusCardPrimaryAction } from '@/components/StatusCard';

export default function NotFound() {
  return (
    <StatusCard title="Page not found" text="There's nothing at this address.">
      <Link href="/" className={statusCardPrimaryAction}>
        Back to the music
      </Link>
    </StatusCard>
  );
}
