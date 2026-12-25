import Link from 'next/link';
import { StatusCard, statusCardPrimaryAction } from '@/components/StatusCard';

export default function SongNotFound() {
  return (
    <StatusCard
      title="This song link doesn't exist"
      text="A part of the link may be missing, or the link is too old. Ask your friend to send it again."
    >
      <Link href="/" className={statusCardPrimaryAction}>
        Open punkrose
      </Link>
    </StatusCard>
  );
}
