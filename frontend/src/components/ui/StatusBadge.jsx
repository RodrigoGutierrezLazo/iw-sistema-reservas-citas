import { CheckCheck, CheckCircle2, Clock, UserX, XCircle } from 'lucide-react';
import { STATUS_META } from '../../utils/formatters.js';

const ICON_MAP = {
  programada: Clock,
  confirmada: CheckCircle2,
  completada: CheckCheck,
  cancelada: XCircle,
  no_asistio: UserX,
};

export function StatusBadge({ status }) {
  const meta = STATUS_META[status] || { label: status, className: 'status-programada' };
  const Icon = ICON_MAP[status] || Clock;

  return (
    <span className={`status-badge ${meta.className}`}>
      <Icon size={13} aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}
