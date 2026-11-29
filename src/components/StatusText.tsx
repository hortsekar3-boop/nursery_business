import { DocumentStatus } from '../types';

interface StatusBadgeProps {
  status: DocumentStatus;
}

const STATUS_STYLES: Record<DocumentStatus, string> = {
  Draft: 'text-[#52635A] bg-[#EEF3F0]',
  Sent: 'text-[#B45309] bg-[#FEF3C7]',
  Accepted: 'text-[#1B4332] bg-[#DCFCE7]',
  Converted: 'text-[#2D6A4F] bg-[#E6F4EC]',
  Paid: 'text-[#1B4332] bg-[#DCFCE7]',
  Unpaid: 'text-[#B45309] bg-[#FEF3C7]',
};

export function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold tracking-tight whitespace-nowrap shrink-0 ${STATUS_STYLES[status]}`}
    >
      {status}
    </span>
  );
}
