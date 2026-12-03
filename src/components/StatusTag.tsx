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
    classes: 'bg-[#A7F2D2]/60 text-[#003828] border border-[#1D6A51]/25',
    Icon: CheckCircle2,
  },
  accepted: {
    label: 'Accepted',
    classes: 'bg-[#A7F2D2]/60 text-[#003828] border border-[#1D6A51]/25',
    Icon: CheckCircle2,
  },
  active: {
    label: 'Active',
    classes: 'bg-[#A7F2D2]/60 text-[#003828] border border-[#1D6A51]/25',
    Icon: CheckCircle2,
  },
  completed: {
    label: 'Completed',
    classes: 'bg-[#CDE5FF]/70 text-[#001D32] border border-[#005887]/25',
    Icon: CheckCircle2,
  },
  reviewed: {
    label: 'Reviewed',
    classes: 'bg-[#CDE5FF]/70 text-[#001D32] border border-[#005887]/25',
    Icon: CheckCircle2,
  },
  pending: {
    label: 'Pending',
    classes: 'bg-[#FFE8CC] text-[#5C3000] border border-[#8F4E00]/25',
    Icon: Clock,
  },
  open: {
    label: 'Open',
    classes: 'bg-[#FFE8CC] text-[#5C3000] border border-[#8F4E00]/25',
    Icon: AlertTriangle,
  },
  paused: {
    label: 'Paused',
    classes: 'bg-[#EAE8E5] text-[#57423A] border border-[#8A7269]/25',
    Icon: PauseCircle,
  },
  rejected: {
    label: 'Rejected',
    classes: 'bg-[#FFDAD6] text-[#410002] border border-[#BA1A1A]/25',
    Icon: XCircle,
  },
  suspended: {
    label: 'Suspended',
    classes: 'bg-[#FFDAD6] text-[#410002] border border-[#BA1A1A]/25',
    Icon: Ban,
  },
  cancelled: {
    label: 'Cancelled',
    classes: 'bg-[#EAE8E5] text-[#57423A] border border-[#8A7269]/25',
    Icon: XCircle,
  },
  expired: {
    label: 'Expired',
    classes: 'bg-[#EAE8E5] text-[#57423A] border border-[#8A7269]/25',
    Icon: Clock,
  },
  closed: {
    label: 'Closed',
    classes: 'bg-[#EAE8E5] text-[#57423A] border border-[#8A7269]/25',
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
