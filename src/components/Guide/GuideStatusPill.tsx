import type { ReactNode } from 'react';
import type { HdvStatusTone } from '@/constants/hdvLabels';

export function GuideStatusPill({
  tone = 'neutral',
  children,
  showDot = true,
}: {
  tone?: HdvStatusTone;
  children: ReactNode;
  showDot?: boolean;
}) {
  return (
    <span className="gc-pill" data-tone={tone}>
      {showDot && <span className="gc-pill-dot" aria-hidden="true" />}
      <span>{children}</span>
    </span>
  );
}
