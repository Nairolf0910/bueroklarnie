import { Clock, Loader2, AlertCircle, CheckCircle } from 'lucide-react';

type Status = 'Eingegangen' | 'In Prüfung' | 'Rückfrage' | 'Abgeschlossen' | string;

interface StatusBadgeProps {
  status: Status;
  size?: 'sm' | 'md';
}

const statusConfig: Record<string, {
  color: string;
  bgColor: string;
  icon: React.ReactNode;
  label: string;
}> = {
  Eingegangen: {
    color: 'text-blue-700',
    bgColor: 'bg-blue-100',
    icon: <Clock className="w-3.5 h-3.5" />,
    label: 'Eingegangen',
  },
  'In Prüfung': {
    color: 'text-yellow-700',
    bgColor: 'bg-yellow-100',
    icon: <Loader2 className="w-3.5 h-3.5 animate-spin" />,
    label: 'In Prüfung',
  },
  Rückfrage: {
    color: 'text-orange-700',
    bgColor: 'bg-orange-100',
    icon: <AlertCircle className="w-3.5 h-3.5" />,
    label: 'Rückfrage',
  },
  Abgeschlossen: {
    color: 'text-green-700',
    bgColor: 'bg-green-100',
    icon: <CheckCircle className="w-3.5 h-3.5" />,
    label: 'Abgeschlossen',
  },
};

export function RequestStatusBadge({ status, size = 'md' }: StatusBadgeProps) {
  const config = statusConfig[status] ?? {
    color: 'text-anthracite-700',
    bgColor: 'bg-anthracite-100',
    icon: <Clock className="w-3.5 h-3.5" />,
    label: status,
  };

  const sizeClasses = size === 'sm'
    ? 'px-2 py-0.5 text-xs gap-1'
    : 'px-3 py-1.5 text-sm gap-1.5';

  return (
    <span
      className={`inline-flex items-center font-medium rounded-full whitespace-nowrap ${sizeClasses} ${config.bgColor} ${config.color}`}
    >
      {config.icon}
      {config.label}
    </span>
  );
}
