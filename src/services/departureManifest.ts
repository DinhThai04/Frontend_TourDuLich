import axiosClient from '@/api/axios';
import type { ApiResponse } from '@/types/api';
import {
  PHASE_LABELS,
  type AttendanceStatus,
  type DepartureAlertIssue,
  type DeparturePhase,
  type GuideAssignmentStatus,
  type IncidentCategory,
  type IncidentSeverity,
  type IncidentStatus,
  type TripReportStatus,
} from '@/constants/hdvLabels';

export type Attendance = AttendanceStatus;
export type PickupStatus = 'MISSING' | 'CONFIRMED' | 'NEEDS_RECONFIRMATION';
export type ManifestPassenger = {
  customerId: number;
  bookingId: number;
  name: string;
  status: Attendance;
  note?: string;
  meetingPointName?: string;
  pickupTime?: string;
  accountId: number;
  guardianNote?: string;
  pickupStatus: PickupStatus;
  method?: 'QR' | 'MANUAL';
};

export type Manifest = {
  phase: DeparturePhase;
  completedAt?: string;
  actualDepartureAt?: string;
  confirmedBy?: number;
  outcome?: string;
  completedBy?: number;
  closeoutNote?: string;
  passengers: ManifestPassenger[];
  guideAccountId?: number | null;
  guideAssignmentStatus?: GuideAssignmentStatus | null;
  guideRespondedAt?: string | null;
  guideDeclineReason?: string | null;
  passengerDetailsRestricted?: boolean;
};

export type Progress = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | 'DELAYED' | 'SKIPPED';
export type Checkpoint = { id: number; day: number; title: string; status: Progress; actualTime?: string; note?: string };
export type TripReport = {
  guideId: number;
  status: TripReportStatus;
  summary: string;
  incidentNote?: string;
  handoverNote?: string;
  adminComment?: string;
};

export type AssignedDepartureScope = 'all' | 'upcoming' | 'active' | 'awaiting' | 'completed';

export type AssignedDepartureSummary = {
  departureId: number;
  tourId?: number;
  tourCode?: string;
  tourName?: string;
  startAt?: string;
  endAt?: string;
  phase: DeparturePhase;
  assignmentStatus?: GuideAssignmentStatus;
  passengerCount: number;
  reportStatus?: TripReportStatus | null;
  vehicle?: { vehicleId?: string; vehicleType?: string; vehicleCapacity?: number } | null;
  primaryMeetingPoint?: {
    address?: string;
    landmark?: string;
    gatherTime?: string;
    arrivalTime?: string;
    mapsUrl?: string;
    directionsUrl?: string;
  } | null;
};

export type AssignedDepartureSummaryPage = {
  items: AssignedDepartureSummary[];
  total: number;
  page: number;
  size: number;
  hasNext?: boolean;
};

export type DepartureIncident = {
  id: number;
  departureId: number;
  reportedBy?: number;
  reportedByName?: string;
  severity: IncidentSeverity;
  category?: IncidentCategory | string;
  title: string;
  description?: string;
  status: IncidentStatus;
  resolvedBy?: number | null;
  resolvedAt?: string | null;
  resolutionNote?: string | null;
  createdAt?: string;
};

export type QrResolveResult = {
  bookingId: number;
  departureId: number;
  contactName?: string;
  contactPhone?: string;
  pickupName?: string;
  passengers: ManifestPassenger[];
};

export type GuideScheduleItem = {
  departureId: number;
  guideId?: number | null;
  guideAccountId?: number | null;
  tourId?: number;
  tourCode?: string;
  tourName?: string;
  startAt?: string;
  endAt?: string;
  phase?: DeparturePhase;
  guideName?: string | null;
  guideCode?: string | null;
  assignmentStatus?: GuideAssignmentStatus | null;
  openIncidents?: number;
  totalPassengers?: number;
  capacity?: number;
};

export type GuideStatsItem = {
  guideId?: number;
  guideAccountId?: number;
  guideName?: string;
  guideCode?: string;
  totalAssigned?: number;
  totalTrips?: number;
  completedCount?: number;
  completedTrips?: number;
  acknowledgedCount?: number;
  declinedCount?: number;
  reportSubmittedCount?: number;
  onTimeReportRate?: number;
  incidentCount?: number;
};

export type DepartureAlert = {
  departureId: number;
  tourId: number;
  code: string;
  title: string;
  departure: string;
  issue: DepartureAlertIssue;
  bookingId?: number | null;
  passengers?: number;
  vehicleCapacity?: number;
};

const legacyPath = (departureId: number) => `/booking/operations/departures/${departureId}/manifest`;
const opsPath = (departureId: number) => `/operations/departures/${departureId}/manifest`;

export const departureManifest = {
  alerts: (page: number, size: number, bookingId?: number, day?: string):
    Promise<ApiResponse<{ items: DepartureAlert[]; total: number; hasNext: boolean }>> =>
    axiosClient.get('/booking/operations/departures/alerts', { params: { page, size, bookingId, day } }),
  assigned: (): Promise<ApiResponse<number[]>> => axiosClient.get('/booking/operations/departures/assigned'),
  assignedSummary: (scope: AssignedDepartureScope, page = 0, size = 20, signal?: AbortSignal):
    Promise<ApiResponse<AssignedDepartureSummaryPage>> =>
    axiosClient.get('/operations/departures/assigned/summary', { params: { scope, page, size }, signal }),
  acknowledgeGuide: (departureId: number): Promise<ApiResponse<Manifest>> =>
    axiosClient.post(`${opsPath(departureId)}/guide/acknowledge`),
  declineGuide: (departureId: number, reason: string): Promise<ApiResponse<Manifest>> =>
    axiosClient.post(`${opsPath(departureId)}/guide/decline`, { reason }),
  guideSchedule: (from?: string, to?: string, signal?: AbortSignal): Promise<ApiResponse<GuideScheduleItem[]>> =>
    axiosClient.get('/operations/guides/schedule', { params: { from, to }, signal }),
  guideStats: (from?: string, to?: string, signal?: AbortSignal): Promise<ApiResponse<GuideStatsItem[]>> =>
    axiosClient.get('/operations/guides/stats', { params: { from, to }, signal }),
  incidents: (departureId: number, signal?: AbortSignal): Promise<ApiResponse<DepartureIncident[]>> =>
    axiosClient.get(`${opsPath(departureId)}/incidents`, { signal }),
  createIncident: (
    departureId: number,
    body: { severity: IncidentSeverity; category?: IncidentCategory; title: string; description: string },
  ): Promise<ApiResponse<DepartureIncident>> =>
    axiosClient.post(`${opsPath(departureId)}/incidents`, body),
  updateIncident: (
    departureId: number,
    incidentId: number,
    body: { status: 'ACKNOWLEDGED' | 'RESOLVED'; resolutionNote?: string },
  ): Promise<ApiResponse<DepartureIncident>> =>
    axiosClient.patch(`${opsPath(departureId)}/incidents/${incidentId}`, body),
  qrResolve: (departureId: number, token: string): Promise<ApiResponse<QrResolveResult>> =>
    axiosClient.post(`${opsPath(departureId)}/qr-resolve`, { token }),
  batchMark: (
    departureId: number,
    body: { bookingId: number; customerIds: number[]; status: Attendance; method: 'QR' | 'MANUAL' },
  ): Promise<ApiResponse<Manifest>> =>
    axiosClient.put(`${opsPath(departureId)}/passengers/batch`, body),
  exportCsv: (departureId: number): Promise<Blob> =>
    axiosClient.get(`${opsPath(departureId)}/export`, {
      params: { format: 'csv' },
      responseType: 'blob',
    }),
  assign: (id: number, accountId: number | null, forceOverride = false, reason?: string): Promise<ApiResponse<Manifest>> =>
    axiosClient.put(`${legacyPath(id)}/guide`, { accountId, forceOverride, reason }),
  get: (id: number, signal?: AbortSignal): Promise<ApiResponse<Manifest>> => axiosClient.get(legacyPath(id), { signal }),
  mark: (id: number, customerId: number, status: Attendance, note?: string): Promise<ApiResponse<Manifest>> =>
    axiosClient.put(`${legacyPath(id)}/passengers/${customerId}`, { status, note }),
  confirm: (id: number, actualDepartureAt?: string, reason?: string): Promise<ApiResponse<Manifest>> =>
    axiosClient.post(`/tour/departures/${id}/confirm-departure`, { actualDepartureAt, reason }),
  complete: (id: number, note: string, override = false): Promise<ApiResponse<Manifest>> =>
    axiosClient.put(`${legacyPath(id)}/completion`, { note, override }),
  guideConflicts: (id: number, guideIds: number[], signal?: AbortSignal): Promise<ApiResponse<Record<number, number>>> =>
    axiosClient.get(`${legacyPath(id)}/guide-conflicts`, { params: { guideIds: guideIds.join(',') }, signal }),
  contacts: (id: number): Promise<ApiResponse<Record<number, string>>> => axiosClient.get(`${legacyPath(id)}/contacts`),
  checkpoints: (id: number): Promise<ApiResponse<Checkpoint[]>> => axiosClient.get(`${legacyPath(id)}/itinerary`),
  progress: (id: number, checkpointId: number, status: Progress, note: string): Promise<ApiResponse<Checkpoint[]>> =>
    axiosClient.patch(`${legacyPath(id)}/itinerary/${checkpointId}`, { status, note }),
  report: (id: number): Promise<ApiResponse<TripReport | null>> => axiosClient.get(`${legacyPath(id)}/report`),
  saveReport: (id: number, body: Pick<TripReport, 'summary' | 'incidentNote' | 'handoverNote'> & { submit: boolean }): Promise<ApiResponse<TripReport>> =>
    axiosClient.put(`${legacyPath(id)}/report`, body),
  review: (id: number, approve: boolean, comment: string): Promise<ApiResponse<TripReport>> =>
    axiosClient.post(`${legacyPath(id)}/report/review`, { approve, comment }),
};

export const tripPhaseLabel: Record<Manifest['phase'], string> = Object.fromEntries(
  Object.entries(PHASE_LABELS).map(([key, meta]) => [key, meta.label]),
) as Record<Manifest['phase'], string>;

export const hasBoarded = (p: ManifestPassenger) => ['BOARDED', 'RETURNED', 'SEPARATED', 'UNVERIFIED_RETURN'].includes(p.status);
