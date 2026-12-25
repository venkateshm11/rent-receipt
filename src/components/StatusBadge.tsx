import type { MonthlyRentStatus, PaymentStatus } from '../types';

export function RentStatusBadge({
  status,
  isOverdue = false,
}: {
  status: MonthlyRentStatus;
  isOverdue?: boolean;
}) {
  if (status === 'Paid') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B8DAC7] bg-[#E8F5EE] px-2.5 py-0.5 text-xs font-semibold text-[#1B4332]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#2D6A4F]" />
        Paid
      </span>
    );
  }
  if (status === 'Partially Paid') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BDD6EA] bg-[#EAF2F8] px-2.5 py-0.5 text-xs font-semibold text-[#1E4E79]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#2B6CB0]" />
        Partially Paid
      </span>
    );
  }
  if (status === 'Vacant') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D8DDD9] bg-[#F2F4F2] px-2.5 py-0.5 text-xs font-medium text-[#5A655E]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#8B958E]" />
        Vacant
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        isOverdue
          ? 'border-[#F1C4AE] bg-[#FDF1EA] text-[#9C3E11]'
          : 'border-[#F3D8B1] bg-[#FEF6E8] text-[#94560A]'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${isOverdue ? 'bg-[#C24F17]' : 'bg-[#C77A12]'}`} />
      Pending{isOverdue ? ' · Due' : ''}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  if (status === 'cancelled') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#F2C3C3] bg-[#FDECEC] px-2 py-0.5 text-[11px] font-semibold text-[#9B2C2C]">
        Cancelled
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#B8DAC7] bg-[#E8F5EE] px-2 py-0.5 text-[11px] font-semibold text-[#1B4332]">
      Valid
    </span>
  );
}
