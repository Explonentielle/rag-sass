import { Icon } from '@/components/icons';

// Pictogrammes de la page Actions, au trait comme le reste de components/icons.tsx.

export function CalendarIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <Icon className={className}>
      <rect x="3.5" y="5" width="17" height="15" rx="2" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </Icon>
  );
}

export function BellIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <Icon className={className}>
      <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </Icon>
  );
}

export function FlagIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <Icon className={className}>
      <path d="M5 21V4M5 4h11l-2 4 2 4H5" />
    </Icon>
  );
}

export function PencilIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <Icon className={className}>
      <path d="M4 20h4L19 9l-4-4L4 16z" />
      <path d="M13.5 6.5l4 4" />
    </Icon>
  );
}

export function TrashIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <Icon className={className}>
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
    </Icon>
  );
}

export function MicIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <Icon className={className}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </Icon>
  );
}

export function RecordingIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" />
    </svg>
  );
}

export function SourceIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <Icon className={className}>
      <path d="M8 4h8l4 4v12H8z" />
      <path d="M4 8v12h4" />
    </Icon>
  );
}
