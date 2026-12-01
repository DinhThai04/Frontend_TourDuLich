import { PHASE_LABELS, type DeparturePhase, type HdvLabelMeta } from '@/constants/hdvLabels';
import type { GuideScheduleItem } from '@/services/departureManifest';
import type { ITourDeparture } from '@/types/Tour';
import { isDepartureSalesClosed } from '@/utils/tourSchedule';

const salesLabels = {
  draft: { label: 'Nháp', tone: 'neutral' },
  hidden: { label: 'Tạm ẩn', tone: 'neutral' },
  closed: { label: 'Đóng đặt chỗ', tone: 'neutral' },
  soldOut: { label: 'Hết chỗ', tone: 'warning' },
  open: { label: 'Mở bán', tone: 'success' },
} as const satisfies Record<string, HdvLabelMeta>;

export const departureStatusOptions = [...Object.values(salesLabels),
  ...Object.entries(PHASE_LABELS).filter(([key]) => key !== 'SCHEDULED').map(([, phase]) => phase),
].map(({ label }) => ({ value: label, label }));

export function departureListStatus(row: ITourDeparture, phase?: DeparturePhase): HdvLabelMeta {
  if (phase && phase !== 'SCHEDULED') return PHASE_LABELS[phase];
  if (row.operationalStatus === 'DRAFT') return salesLabels.draft;
  if (row.operationalStatus === 'CANCELLED') return PHASE_LABELS.CANCELLED;
  if (row.operationalStatus === 'SUSPENDED') return PHASE_LABELS.INCIDENT;
  if (row.operationalStatus === 'REPLACEMENT_ONLY') return salesLabels.hidden;
  if (isDepartureSalesClosed(row)) return salesLabels.closed;
  if (row.availableSeats <= 0) return salesLabels.soldOut;
  return salesLabels.open;
}

export function guideFilterFor(info?: GuideScheduleItem) {
  if (!(info?.guideId ?? info?.guideAccountId)) return 'missing';
  if (info.assignmentStatus === 'DECLINED') return 'declined';
}
