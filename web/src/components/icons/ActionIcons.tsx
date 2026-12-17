import React from 'react';
import { IconProps } from './Icons';

const baseSvg = (size: number, style?: React.CSSProperties): React.SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  style: { flexShrink: 0, verticalAlign: 'middle', ...style },
});

export const IconCheck: React.FC<IconProps> = ({ size = 15, className, style }) => (
  <svg {...baseSvg(size, style)} className={className}>
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

export const IconCheckCircle: React.FC<IconProps> = ({ size = 16, className, style }) => (
  <svg {...baseSvg(size, style)} className={className}>
    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
    <polyline points="22 4 12 14.01 9 11.01" />
  </svg>
);

export const IconLock: React.FC<IconProps> = ({ size = 15, className, style }) => (
  <svg {...baseSvg(size, style)} className={className}>
    <rect x="3" y="11" width="18" height="11" rx="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
);

export const IconCamera: React.FC<IconProps> = ({ size = 16, className, style }) => (
  <svg {...baseSvg(size, style)} className={className}>
    <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
    <circle cx="12" cy="13" r="3" />
  </svg>
);

export const IconRefresh: React.FC<IconProps> = ({ size = 15, className, style }) => (
  <svg {...baseSvg(size, style)} className={className}>
    <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
    <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
    <path d="M16 16h5v5" />
  </svg>
);

export const IconPlus: React.FC<IconProps> = ({ size = 15, className, style }) => (
  <svg {...baseSvg(size, style)} className={className}>
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

export const IconEdit: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg {...baseSvg(size, style)} className={className}>
    <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
  </svg>
);

export const IconTrash: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg {...baseSvg(size, style)} className={className}>
    <path d="M3 6h18" />
    <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
    <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
  </svg>
);

export const IconSearch: React.FC<IconProps> = ({ size = 15, className, style }) => (
  <svg {...baseSvg(size, style)} className={className}>
    <circle cx="11" cy="11" r="8" />
    <path d="m21 21-4.3-4.3" />
  </svg>
);

export const IconGrid: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg {...baseSvg(size, style)} className={className}>
    <line x1="8" y1="6" x2="21" y2="6" />
    <line x1="8" y1="12" x2="21" y2="12" />
    <line x1="8" y1="18" x2="21" y2="18" />
    <line x1="3" y1="6" x2="3.01" y2="6" />
    <line x1="3" y1="12" x2="3.01" y2="12" />
    <line x1="3" y1="18" x2="3.01" y2="18" />
  </svg>
);

export const IconCards: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg {...baseSvg(size, style)} className={className}>
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="14" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
  </svg>
);

export const IconShield: React.FC<IconProps> = ({ size = 16, className, style }) => (
  <svg {...baseSvg(size, style)} className={className}>
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
  </svg>
);

export const IconAlert: React.FC<IconProps> = ({ size = 15, className, style }) => (
  <svg {...baseSvg(size, style)} className={className}>
    <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
    <line x1="12" y1="9" x2="12" y2="13" />
    <line x1="12" y1="17" x2="12.01" y2="17" />
  </svg>
);

export const IconArrowLeft: React.FC<IconProps> = ({ size = 16, className, style }) => (
  <svg {...baseSvg(size, style)} className={`dg-rtl-flip ${className ?? ''}`.trim()}>
    <path d="m15 18-6-6 6-6" />
  </svg>
);

export const IconPackage: React.FC<IconProps> = ({ size = 16, className, style }) => (
  <svg {...baseSvg(size, style)} className={className}>
    <path d="m7.5 4.27 9 5.15" />
    <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
    <path d="m3.3 7 8.7 5 8.7-5" />
    <path d="M12 22V12" />
  </svg>
);

export const IconX: React.FC<IconProps> = ({ size = 15, className, style }) => (
  <svg {...baseSvg(size, style)} className={className}>
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

export const IconChevronDown: React.FC<IconProps> = ({ size = 15, className, style }) => (
  <svg {...baseSvg(size, style)} className={className}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);

export const IconKeyboard: React.FC<IconProps> = ({ size = 15, className, style }) => (
  <svg {...baseSvg(size, style)} className={className}>
    <rect x="2" y="4" width="20" height="16" rx="2" />
    <path d="M6 8h.01M10 8h.01M14 8h.01M18 8h.01M6 12h.01M10 12h.01M14 12h.01M18 12h.01M7 16h10" />
  </svg>
);
