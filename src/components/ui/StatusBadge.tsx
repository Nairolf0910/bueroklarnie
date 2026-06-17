import { Clock, Loader2, AlertCircle, CheckCircle } from 'lucide-react';

const statusConfig = {
  Eingegangen: { color: 'bg-blue-100 text-blue-700', icon: Clock },
  'In Prüfung': { color: 'bg-yellow-100 text-yellow-700', icon: Loader2 },
  Rückfrage: { color: 'bg-orange-100 text-orange-700', icon: AlertCircle },
  Abgeschlossen: { color: 'bg-green-100 text-green-700', icon: CheckCircle },
} as const;

const taskStatusConfig = {
  offen: { color: 'bg-blue-100 text-blue-700', icon: Clock },
  in_bearbeitung: { color: 'bg-yellow-100 text-yellow-700', icon: Loader2 },
  erledigt: { color: 'bg-green-100 text-green-700', icon: CheckCircle },
} as const;

const contactStatusConfig = {
  unread: { color: 'bg-blue-100 text-blue-700', label: 'Neu' },
  read: { color: 'bg-anthracite-100 text-anthracite-700', label: 'Gelesen' },
  responded: { color: 'bg-green-100 text-green-700', label: 'Beantwortet' },
  archived: { color: 'bg-anthracite-200 text-anthracite-600', label: 'Archiviert' },
} as const;

type RequestStatus = keyof typeof statusConfig;
type TaskStatus = keyof typeof taskStatusConfig;
type ContactStatus = keyof typeof contactStatusConfig;

interface RequestStatusBadgeProps {
  status: RequestStatus;
  showIcon?: boolean;
  size?: 'sm' | 'md';
}

export function RequestStatusBadge({ status, showIcon = true, size = 'md' }: RequestStatusBadgeProps) {
  const config = statusConfig[status];
  const Icon = config.icon;
  const iconSize = size === 'sm' ? 'w-3 h-3' : 'w-4 h-4';
  const padding = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-sm';

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full font-medium ${config.color} ${padding}`}>
      {showIcon && <Icon className={`${iconSize} ${status === 'In Prüfung' ? 'animate-spin' : ''}`} />}
      {status}
    </span>
  );
}

interface TaskStatusBadgeProps {
  status: TaskStatus;
  size?: 'sm' | 'md';
}

export function TaskStatusBadge({ status, size = 'md' }: TaskStatusBadgeProps) {
  const config = taskStatusConfig[status];
  const Icon = config.icon;
  const iconSize = size === 'sm' ? 'w-3 h-3' : 'w-4 h-4';
  const padding = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-sm';
  const label = status === 'in_bearbeitung' ? 'In Bearbeitung' : status.charAt(0).toUpperCase() + status.slice(1);

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full font-medium ${config.color} ${padding}`}>
      <Icon className={`${iconSize} ${status === 'in_bearbeitung' ? 'animate-spin' : ''}`} />
      {label}
    </span>
  );
}

interface ContactStatusBadgeProps {
  status: ContactStatus;
  size?: 'sm' | 'md';
}

export function ContactStatusBadge({ status, size = 'md' }: ContactStatusBadgeProps) {
  const config = contactStatusConfig[status];
  const padding = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-sm';

  return (
    <span className={`inline-flex items-center rounded-full font-medium ${config.color} ${padding}`}>
      {config.label}
    </span>
  );
}
