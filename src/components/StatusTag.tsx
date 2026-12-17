import React from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  PauseCircle,
  XCircle,
} from 'lucide-react';

export type SemanticStatus =
  | 'approved'
  | 'accepted'
  | 'active'
  | 'pending'
  | 'rejected'
  | 'cancelled'
  | 'expired'
  | 'paused'
  | 'suspended'
  | 'open'
  | 'reviewed'
  | 'closed'
  | 'completed';

const STATUS_MAP: Record<
  SemanticStatus,
  { label: string; classes: string; Icon: React.FC<{ className?: string }> }
> = {
  approved: {
    label: 'Approved',
    classes: 'bg-[#ECFDF5] text-[#065F46] border border-[#059669]/25',
    Icon: CheckCircle2,
  },
  accepted: {
    label: 'Accepted',
    classes: 'bg-[#ECFDF5] text-[#065F46] border border-[#059669]/25',
    Icon: CheckCircle2,
  },
  active: {
    label: 'Active',
    classes: 'bg-[#ECFDF5] text-[#065F46] border border-[#059669]/25',
    Icon: CheckCircle2,
  },
  completed: {
    label: 'Completed',
    classes: 'bg-[#EFF6FF] text-[#1E3A8A] border border-[#1D4ED8]/25',
    Icon: CheckCircle2,
  },
  reviewed: {
    label: 'Reviewed',
    classes: 'bg-[#EFF6FF] text-[#1E3A8A] border border-[#1D4ED8]/25',
    Icon: CheckCircle2,
  },
  pending: {
    label: 'Pending',
    classes: 'bg-[#FFF7ED] text-[#9A3412] border border-[#EA580C]/25',
    Icon: Clock,
  },
  open: {
    label: 'Open',
    classes: 'bg-[#FFF7ED] text-[#9A3412] border border-[#EA580C]/25',
    Icon: AlertTriangle,
  },
  paused: {
    label: 'Paused',
    classes: 'bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1]',
    Icon: PauseCircle,
  },
  rejected: {
    label: 'Rejected',
    classes: 'bg-[#FEF2F2] text-[#7F1D1D] border border-[#DC2626]/25',
    Icon: XCircle,
  },
  suspended: {
    label: 'Suspended',
    classes: 'bg-[#FEF2F2] text-[#7F1D1D] border border-[#DC2626]/25',
    Icon: Ban,
  },
  cancelled: {
    label: 'Cancelled',
    classes: 'bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1]',
    Icon: XCircle,
  },
  expired: {
    label: 'Expired',
    classes: 'bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1]',
    Icon: Clock,
  },
  closed: {
    label: 'Closed',
    classes: 'bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1]',
    Icon: CheckCircle2,
  },
};

export const StatusTag: React.FC<{ status: SemanticStatus; labelOverride?: string }> = ({
  status,
  labelOverride,
}) => {
  const cfg = STATUS_MAP[status] || STATUS_MAP.pending;
  const Icon = cfg.Icon;
  return (
    <span
      role="status"
      className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap shrink-0 ${cfg.classes}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{labelOverride || cfg.label}</span>
    </span>
  );
};
