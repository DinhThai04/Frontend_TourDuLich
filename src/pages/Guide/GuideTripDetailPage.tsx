import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Alert,
  Button,
  DatePicker,
  Empty,
  Form,
  Input,
  Modal,
  Progress,
  Select,
  Space,
  Spin,
  Typography,
  message,
} from 'antd';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  FileText,
  LayoutDashboard,
  MapPin,
  Phone,
  Plus,
  QrCode,
  RefreshCw,
  Route as RouteIcon,
  Search,
} from 'lucide-react';
import dayjs, { type Dayjs } from 'dayjs';
import { GuideStatusPill } from '@/components/Guide/GuideStatusPill';
import { GuideTourCover } from '@/components/Guide/GuideTourCover';
import { GuideItineraryTimeline, GuideReportWorkspace } from '@/components/Guide/GuideTripTabs';
import { formatAdminDatetime } from '@/components/Admin/Shared/adminDate';
import {
  ASSIGNMENT_LABELS,
  ATTENDANCE_LABELS,
  INCIDENT_CATEGORY_LABELS,
  INCIDENT_SEVERITY_LABELS,
  INCIDENT_STATUS_LABELS,
  PHASE_LABELS,
  type IncidentCategory,
  type IncidentSeverity,
} from '@/constants/hdvLabels';
import {
  departureManifest,
  hasBoarded,
  type Attendance,
  type DepartureIncident,
  type Manifest,
  type ManifestPassenger,
  type TripReport,
} from '@/services/departureManifest';
import { getTourById, getTourDepartureById } from '@/services/tourServices';
import type { ITourDeparture } from '@/types/Tour';
import { errorMessage } from '@/utils/errors';

type TripTab = 'tong-quan' | 'diem-danh' | 'lich-trinh' | 'su-co' | 'bao-cao';

const VALID_TABS: TripTab[] = ['tong-quan', 'diem-danh', 'lich-trinh', 'su-co', 'bao-cao'];

export default function GuideTripDetailPage() {
  const { departureId: rawId } = useParams();
  const departureId = Number(rawId);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const requestedTab = params.get('tab') as TripTab | null;
  const activeTab: TripTab = requestedTab && VALID_TABS.includes(requestedTab) ? requestedTab : 'tong-quan';

  const [departure, setDeparture] = useState<ITourDeparture>();
  const [tourTitle, setTourTitle] = useState<string>();
  const [tourPhoto, setTourPhoto] = useState<string | null>(null);
  const [manifest, setManifest] = useState<Manifest>();
  const [report, setReport] = useState<TripReport | null>();
  const [phones, setPhones] = useState<Record<number, string>>({});
  const [incidents, setIncidents] = useState<DepartureIncident[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);

  const [pickupFilter, setPickupFilter] = useState<string>();
  const [statusFilter, setStatusFilter] = useState<'all' | 'boarded' | 'RETURNED' | 'NO_SHOW'>('all');
  const [passengerQuery, setPassengerQuery] = useState('');
  const [noteModal, setNoteModal] = useState<{ passenger: ManifestPassenger; status: Attendance; note: string }>();

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [actualTime, setActualTime] = useState<Dayjs | null>(null);
  const [confirmReason, setConfirmReason] = useState('');

  const [declineOpen, setDeclineOpen] = useState(false);
  const [declineReason, setDeclineReason] = useState('');

  const [incidentModalOpen, setIncidentModalOpen] = useState(false);
  const [incidentForm] = Form.useForm<{ severity: IncidentSeverity; category: IncidentCategory; title: string; description: string }>();

  const openConfirmModal = () => {
    setActualTime(dayjs());
    setConfirmReason('');
    setConfirmOpen(true);
  };

  const loadAll = useCallback(async (signal?: AbortSignal) => {
    if (!Number.isFinite(departureId) || departureId <= 0) {
      setError('Mã lịch khởi hành không hợp lệ.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const [manifestRes, depRes, reportRes, contactsRes, incidentsRes] = await Promise.allSettled([
        departureManifest.get(departureId, signal),
        getTourDepartureById(departureId),
        departureManifest.report(departureId),
        departureManifest.contacts(departureId),
        departureManifest.incidents(departureId, signal),
      ]);
      if (signal?.aborted) return;

      if (manifestRes.status === 'fulfilled' && manifestRes.value.code === 1000 && manifestRes.value.result) {
        setManifest(manifestRes.value.result);
      } else {
        const msg = manifestRes.status === 'fulfilled' ? manifestRes.value.message : errorMessage(manifestRes.reason);
        throw new Error(msg || 'Không tải được dữ liệu vận hành chuyến.');
      }

      if (depRes.status === 'fulfilled' && depRes.value.code === 1000 && depRes.value.result) {
        setDeparture(depRes.value.result);
        if (depRes.value.result.tourId) {
          void getTourById(depRes.value.result.tourId, signal)
            .then(tourRes => {
              if (!signal?.aborted && tourRes.code === 1000 && tourRes.result) {
                setTourTitle(tourRes.result.tourTitle);
                const candidate = tourRes.result.imageIds?.[0];
                setTourPhoto(candidate && (/^https?:\/\//i.test(candidate) || candidate.startsWith('/')) ? candidate : null);
              }
            })
            .catch(() => {});
        }
      }
      if (reportRes.status === 'fulfilled' && reportRes.value.code === 1000) {
        setReport(reportRes.value.result ?? null);
      }
      if (contactsRes.status === 'fulfilled' && contactsRes.value.code === 1000 && contactsRes.value.result) {
        setPhones(contactsRes.value.result);
      }
      if (incidentsRes.status === 'fulfilled' && incidentsRes.value.code === 1000 && incidentsRes.value.result) {
        setIncidents(incidentsRes.value.result);
      }
    } catch (failure) {
      if (!signal?.aborted) setError(errorMessage(failure, 'Chưa tải được thông tin chuyến.'));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [departureId]);

  useEffect(() => {
    const controller = new AbortController();
    void loadAll(controller.signal);
    return () => controller.abort();
  }, [loadAll]);

  const runManifestAction = async (action: () => Promise<{ code: number; message?: string; result?: Manifest }>, okMsg?: string) => {
    setBusy(true);
    try {
      const response = await action();
      if (response.code !== 1000 || !response.result) throw new Error(response.message || 'Chưa lưu được thay đổi.');
      setManifest(response.result);
      if (okMsg) message.success(okMsg);
      return true;
    } catch (failure) {
      message.error(errorMessage(failure, 'Chưa lưu được thay đổi.'));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const phase = manifest?.phase;
  const phaseMeta = phase ? PHASE_LABELS[phase] : undefined;
  const assignMeta = manifest?.guideAssignmentStatus ? ASSIGNMENT_LABELS[manifest.guideAssignmentStatus] : undefined;
  const reportLocked = report?.status === 'SUBMITTED' || report?.status === 'APPROVED';
  const canMark =
    !reportLocked &&
    (phase === 'BOARDING' || phase === 'IN_PROGRESS' || phase === 'AWAITING_CLOSEOUT' || phase === 'OVERDUE_UNCONFIRMED');
  const isOverdue = phase === 'OVERDUE_UNCONFIRMED';

  const confirmLate = departure
    ? Date.now() >= new Date(`${departure.departureDate.slice(0, 19)}+07:00`).getTime() + 15 * 60_000 ||
      Date.now() >= new Date(`${departure.returnDate.slice(0, 19)}+07:00`).getTime()
    : false;

  const allPassengers = manifest?.passengers ?? [];
  const boardedCount = allPassengers.filter(hasBoarded).length;
  const returnedCount = allPassengers.filter(p => p.status === 'RETURNED').length;
  const noShowCount = allPassengers.filter(p => p.status === 'NO_SHOW').length;
  const expectedCount = allPassengers.filter(p => p.status === 'EXPECTED').length;
  const boardingPct = allPassengers.length > 0 ? Math.min(100, Math.round((boardedCount / allPassengers.length) * 100)) : 0;

  const pickupOptions = [...new Set(allPassengers.map(item => item.meetingPointName).filter((v): v is string => !!v))];
  const pickupBreakdown = pickupOptions.map(point => {
    const group = allPassengers.filter(p => p.meetingPointName === point);
    return {
      point,
      time: group.find(p => p.pickupTime)?.pickupTime?.slice(0, 5),
      total: group.length,
      boarded: group.filter(hasBoarded).length,
    };
  });

  const queryNorm = passengerQuery.trim().toLocaleLowerCase('vi');
  const visiblePassengers = allPassengers.filter(
    item =>
      (!pickupFilter || pickupFilter === item.meetingPointName) &&
      (statusFilter === 'all' || (statusFilter === 'boarded' ? hasBoarded(item) : item.status === statusFilter)) &&
      (!queryNorm ||
        item.name.toLocaleLowerCase('vi').includes(queryNorm) ||
        (/^#?[0-9]+$/.test(queryNorm) && String(item.bookingId).includes(queryNorm.replace(/^#/, '')))),
  );

  const openIncidentsCount = incidents.filter(i => i.status !== 'RESOLVED').length;
  const resolvedIncidentsCount = incidents.filter(i => i.status === 'RESOLVED').length;

  const handleMark = (passenger: ManifestPassenger, nextStatus: Attendance) => {
    if (nextStatus === 'SEPARATED' || nextStatus === 'UNVERIFIED_RETURN' || isOverdue) {
      setNoteModal({ passenger, status: nextStatus, note: '' });
      return;
    }
    void runManifestAction(() => departureManifest.mark(departureId, passenger.customerId, nextStatus));
  };

  const handleCreateIncident = async () => {
    try {
      const values = await incidentForm.validateFields();
      setBusy(true);
      const response = await departureManifest.createIncident(departureId, {
        severity: values.severity,
        category: values.category,
        title: values.title.trim(),
        description: values.description.trim(),
      });
      if (response.code !== 1000) throw new Error(response.message || 'Chưa ghi nhận được sự cố.');
      message.success('Đã ghi nhận sự cố chuyến đi.');
      incidentForm.resetFields();
      setIncidentModalOpen(false);
      await loadAll();
    } catch (failure) {
      if (failure && typeof failure === 'object' && 'errorFields' in failure) return;
      message.error(errorMessage(failure, 'Chưa ghi nhận được sự cố.'));
    } finally {
      setBusy(false);
    }
  };

  const studioTabs: { key: TripTab; label: string; icon: typeof LayoutDashboard; count?: number }[] = [
    { key: 'tong-quan', label: 'Tổng quan', icon: LayoutDashboard },
    { key: 'diem-danh', label: 'Điểm danh', icon: ClipboardCheck, count: allPassengers.length },
    { key: 'lich-trinh', label: 'Lịch trình', icon: RouteIcon },
    { key: 'su-co', label: 'Sự cố', icon: AlertTriangle, count: incidents.length },
    { key: 'bao-cao', label: 'Báo cáo', icon: FileText },
  ];

  const renderContextSummary = () => (
    <div className="gc-card overflow-hidden">
      <GuideTourCover
        src={tourPhoto}
        title={tourTitle || departure?.tourCode}
        code={departure?.tourCode || `#${departureId}`}
        className="h-36 w-full"
      />
      <div className="space-y-4 p-4">
        <div className="space-y-1.5">
          <h2 className="m-0 text-base font-bold leading-snug text-[#103D36] break-words">
            {tourTitle || departure?.tourCode || `Lịch khởi hành #${departureId}`}
          </h2>
          <div className="flex flex-wrap items-center gap-1.5">
            {phaseMeta && <GuideStatusPill tone={phaseMeta.tone}>{phaseMeta.label}</GuideStatusPill>}
            {assignMeta && <GuideStatusPill tone={assignMeta.tone}>{assignMeta.label}</GuideStatusPill>}
          </div>
        </div>

        {departure && (
          <div className="space-y-1.5 rounded-xl bg-[#FAF9F6] p-3 text-xs text-[#526477] border border-[#EEF3F1]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#64748B]">Khởi hành</span>
              <strong className="gc-num text-[#172B36]">{formatAdminDatetime(departure.departureDate)}</strong>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#64748B]">Trở về</span>
              <strong className="gc-num text-[#172B36]">{formatAdminDatetime(departure.returnDate)}</strong>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#64748B]">Xuất phát thực tế</span>
              <strong className="gc-num text-[#172B36]">
                {manifest?.actualDepartureAt ? formatAdminDatetime(manifest.actualDepartureAt) : 'Chưa xác nhận'}
              </strong>
            </div>
          </div>
        )}

        <div className="space-y-2 rounded-xl border border-[#E2EAE7] bg-white p-3">
          <div className="flex items-center justify-between text-xs text-[#526477]">
            <span>Tiến độ lên xe</span>
            <strong className="gc-num text-[#103D36]">
              {boardedCount}/{allPassengers.length}
            </strong>
          </div>
          <Progress percent={boardingPct} size="small" showInfo={false} strokeColor="#167D70" className="!mb-1 !mt-0" />
          <div className="grid grid-cols-3 gap-1.5 text-center text-[11px]">
            <div className="rounded-lg bg-[#E7F5F1] py-1.5">
              <div className="gc-num font-bold text-[#103D36]">{boardedCount}</div>
              <div className="text-[#526477]">Lên xe</div>
            </div>
            <div className="rounded-lg bg-[#E7F6EC] py-1.5">
              <div className="gc-num font-bold text-[#166534]">{returnedCount}</div>
              <div className="text-[#526477]">Đã về</div>
            </div>
            <div className="rounded-lg bg-[#FCEAEA] py-1.5">
              <div className="gc-num font-bold text-[#991B1B]">{noShowCount}</div>
              <div className="text-[#526477]">Vắng</div>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          {(phase === 'BOARDING' || phase === 'OVERDUE_UNCONFIRMED') && !manifest?.actualDepartureAt && (
            <Button type="primary" block onClick={openConfirmModal}>
              Xác nhận xe đã xuất phát
            </Button>
          )}
          {canMark && (
            <Button
              block
              icon={<QrCode size={15} />}
              onClick={() => navigate(`/van-hanh-chuyen/quet-qr/${departureId}`)}
            >
              Quét QR điểm danh
            </Button>
          )}
          {phase !== 'COMPLETED' && phase !== 'CANCELLED' && (
            <Button block icon={<Plus size={15} />} onClick={() => setIncidentModalOpen(true)}>
              Báo sự cố nhanh
            </Button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <section className="space-y-4">
      {/* Compact Studio Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#64748B]">
            <Link to="/van-hanh-chuyen/chuyen" className="inline-flex items-center gap-1 text-[#167D70] no-underline hover:underline">
              <ArrowLeft size={13} aria-hidden="true" />
              Chuyến của tôi
            </Link>
            <span>/</span>
            <span className="gc-num font-medium text-[#172B36]">{departure?.tourCode || `#${departureId}`}</span>
          </div>
          <h1 className="m-0 mt-0.5 text-xl font-bold text-[#103D36] lg:text-2xl">Vận hành chuyến</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canMark && (
            <Button
              type="primary"
              icon={<QrCode size={15} />}
              onClick={() => navigate(`/van-hanh-chuyen/quet-qr/${departureId}`)}
            >
              Quét QR
            </Button>
          )}
          <Button icon={<RefreshCw size={15} />} loading={loading} onClick={() => void loadAll()}>
            Làm mới
          </Button>
        </div>
      </div>

      {error && <Alert showIcon type="error" message={error} />}
      {loading && !manifest && (
        <div className="gc-card py-14 text-center"><Spin /></div>
      )}

      {manifest && (
        <>
          {/* Mobile Collapsible Summary */}
          <div className="lg:hidden">
            <button
              type="button"
              onClick={() => setMobileSummaryOpen(prev => !prev)}
              aria-expanded={mobileSummaryOpen}
              className="gc-card flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left"
            >
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-[#103D36]">
                  {tourTitle || departure?.tourCode || `Lịch #${departureId}`}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#526477]">
                  {phaseMeta && <GuideStatusPill tone={phaseMeta.tone}>{phaseMeta.label}</GuideStatusPill>}
                  <span className="gc-num font-semibold text-[#172B36]">{boardedCount}/{allPassengers.length} lên xe</span>
                </div>
              </div>
              <span className="shrink-0 text-[#526477]">
                {mobileSummaryOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </span>
            </button>
            {mobileSummaryOpen && <div className="mt-3">{renderContextSummary()}</div>}
          </div>

          {/* Desktop 2-Column Operations Studio */}
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
            <aside className="hidden lg:sticky lg:top-[84px] lg:block">
              {renderContextSummary()}
            </aside>

            <div className="min-w-0 space-y-4">
              {manifest.guideAssignmentStatus === 'ASSIGNED' && (
                <Alert
                  showIcon
                  type="warning"
                  message="Bạn được phân công phụ trách chuyến này"
                  description="Vui lòng xác nhận nhận chuyến hoặc thông báo từ chối để điều hành viên sắp xếp kịp thời."
                  action={
                    <Space wrap>
                      <Button
                        type="primary"
                        size="small"
                        loading={busy}
                        onClick={() => void runManifestAction(() => departureManifest.acknowledgeGuide(departureId), 'Đã xác nhận nhận chuyến.')}
                      >
                        Xác nhận nhận chuyến
                      </Button>
                      <Button danger size="small" disabled={busy} onClick={() => setDeclineOpen(true)}>
                        Từ chối
                      </Button>
                    </Space>
                  }
                />
              )}

              {phase === 'OVERDUE_UNCONFIRMED' && (
                <Alert
                  showIcon
                  type="warning"
                  message="Quá giờ chưa xác nhận xuất phát"
                  description="Vui lòng xác nhận thời điểm xe đã xuất phát. Khi điểm danh muộn, hệ thống yêu cầu nhập ghi chú."
                  action={
                    <Button type="primary" size="small" onClick={openConfirmModal}>
                      Xác nhận xuất phát
                    </Button>
                  }
                />
              )}

              {/* Main Workspace Card with Bespoke Horizontal Tabs */}
              <div className="gc-card overflow-hidden">
                <div className="border-b border-[#E2EAE7] bg-[#FAF9F6] px-3 py-2.5 lg:px-4">
                  <div className="gc-studio-tabs" role="tablist" aria-label="Các mục vận hành chuyến">
                    {studioTabs.map(tab => {
                      const Icon = tab.icon;
                      const isActive = activeTab === tab.key;
                      return (
                        <button
                          key={tab.key}
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          onClick={() => setParams({ tab: tab.key })}
                          className={`gc-studio-tab ${isActive ? 'is-active' : ''}`}
                        >
                          <Icon size={15} aria-hidden="true" />
                          <span>{tab.label}</span>
                          {tab.count !== undefined && (
                            <span className="gc-num rounded-full bg-white px-1.5 py-0.5 text-[11px] font-semibold text-[#104E49] border border-[#D4E6E0]">
                              {tab.count}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-4 lg:p-5">
                  {/* TAB 1: TỔNG QUAN */}
                  {activeTab === 'tong-quan' && (
                    <div className="space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#CFE3DC] bg-[#E7F5F1] px-4 py-3.5">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold uppercase tracking-wide text-[#104E49]">
                            Trạng thái điều hành hiện tại
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2">
                            {phaseMeta && <GuideStatusPill tone={phaseMeta.tone}>{phaseMeta.label}</GuideStatusPill>}
                            <span className="text-sm text-[#103D36]">
                              {phase === 'BOARDING'
                                ? 'Đang trong khung đón khách — thực hiện điểm danh và xác nhận xe xuất phát.'
                                : phase === 'IN_PROGRESS'
                                  ? 'Chuyến đang diễn ra — cập nhật tiến độ lịch trình và ghi nhận sự cố nếu có.'
                                  : phase === 'AWAITING_CLOSEOUT'
                                    ? 'Chuyến đã đến giờ về — hoàn tất điểm danh trở về và nộp báo cáo tổng kết.'
                                    : phase === 'COMPLETED'
                                      ? 'Chuyến đi đã được điều hành viên chốt hoàn thành.'
                                      : 'Theo dõi thông tin lịch trình và chuẩn bị trước giờ khởi hành.'}
                            </span>
                          </div>
                        </div>
                        {canMark && (
                          <Button type="primary" onClick={() => setParams({ tab: 'diem-danh' })}>
                            Mở điểm danh
                          </Button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <div className="rounded-xl border border-[#E2EAE7] bg-[#FAF9F6] p-3.5">
                          <div className="text-xs text-[#64748B]">Tổng hành khách</div>
                          <div className="gc-num mt-1 text-2xl font-bold text-[#103D36]">{allPassengers.length}</div>
                        </div>
                        <div className="rounded-xl border border-[#E2EAE7] bg-[#FAF9F6] p-3.5">
                          <div className="text-xs text-[#64748B]">Đã lên xe</div>
                          <div className="gc-num mt-1 text-2xl font-bold text-[#167D70]">{boardedCount}</div>
                        </div>
                        <div className="rounded-xl border border-[#E2EAE7] bg-[#FAF9F6] p-3.5">
                          <div className="text-xs text-[#64748B]">Chưa điểm danh</div>
                          <div className="gc-num mt-1 text-2xl font-bold text-[#9A5508]">{expectedCount}</div>
                        </div>
                        <div className="rounded-xl border border-[#E2EAE7] bg-[#FAF9F6] p-3.5">
                          <div className="text-xs text-[#64748B]">Đã về / Vắng mặt</div>
                          <div className="gc-num mt-1 text-2xl font-bold text-[#172B36]">
                            {returnedCount} / {noShowCount}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        <div className="flex items-center gap-2 text-sm font-semibold text-[#103D36]">
                          <MapPin size={16} className="text-[#167D70]" aria-hidden="true" />
                          <span>Danh sách điểm đón khách</span>
                        </div>
                        {pickupBreakdown.length === 0 ? (
                          <div className="rounded-xl border border-[#E2EAE7] bg-[#FAF9F6] px-4 py-3 text-sm text-[#64748B]">
                            Chưa có thông tin điểm đón từ danh sách hành khách.
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                            {pickupBreakdown.map(item => (
                              <div
                                key={item.point}
                                className="flex items-center justify-between gap-3 rounded-xl border border-[#E2EAE7] bg-white px-4 py-3"
                              >
                                <div className="min-w-0">
                                  <div className="font-medium text-[#172B36] break-words">{item.point}</div>
                                  {item.time && (
                                    <div className="mt-0.5 inline-flex items-center gap-1 text-xs text-[#64748B]">
                                      <Clock size={12} aria-hidden="true" />
                                      Giờ tập trung {item.time}
                                    </div>
                                  )}
                                </div>
                                <span className="gc-num shrink-0 rounded-full bg-[#E7F5F1] px-2.5 py-1 text-xs font-semibold text-[#104E49]">
                                  {item.boarded}/{item.total} khách
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* TAB 2: ĐIỂM DANH */}
                  {activeTab === 'diem-danh' && (
                    <div className="space-y-4">
                      {manifest.passengerDetailsRestricted && (
                        <Alert
                          showIcon
                          type="info"
                          message="Thông tin chi tiết hành khách và số điện thoại đã được ẩn sau 7 ngày kể từ khi chuyến hoàn thành."
                        />
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="gc-filter-bar">
                          {([
                            ['all', `Tất cả (${allPassengers.length})`],
                            ['boarded', `Đã lên xe (${boardedCount})`],
                            ['RETURNED', `Đã về (${returnedCount})`],
                            ['NO_SHOW', `Vắng mặt (${noShowCount})`],
                          ] as const).map(([key, label]) => (
                            <button
                              key={key}
                              type="button"
                              onClick={() => setStatusFilter(key)}
                              className={`gc-filter-chip ${statusFilter === key ? 'is-active' : ''}`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                        {canMark && (
                          <Button
                            size="small"
                            type="primary"
                            icon={<QrCode size={14} />}
                            onClick={() => navigate(`/van-hanh-chuyen/quet-qr/${departureId}`)}
                          >
                            Quét QR
                          </Button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <Input
                          allowClear
                          prefix={<Search size={14} className="text-[#64748B]" />}
                          placeholder="Tìm tên hành khách hoặc #mã đơn"
                          value={passengerQuery}
                          onChange={event => setPassengerQuery(event.target.value)}
                        />
                        {pickupOptions.length > 0 && (
                          <Select
                            allowClear
                            placeholder="Lọc theo điểm đón"
                            value={pickupFilter}
                            onChange={setPickupFilter}
                            options={pickupOptions.map(val => ({ value: val, label: val }))}
                          />
                        )}
                      </div>

                      {visiblePassengers.length === 0 ? (
                        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có hành khách phù hợp." />
                      ) : (
                        <>
                          {/* Desktop Compact Attendance Table */}
                          <div className="hidden overflow-x-auto rounded-xl border border-[#E2EAE7] md:block">
                            <table className="gc-table">
                              <thead>
                                <tr>
                                  <th>Hành khách</th>
                                  <th>Điểm đón & Liên hệ</th>
                                  <th>Trạng thái</th>
                                  {canMark && <th style={{ textAlign: 'right' }}>Thao tác</th>}
                                </tr>
                              </thead>
                              <tbody>
                                {visiblePassengers.map(passenger => {
                                  const meta = ATTENDANCE_LABELS[passenger.status];
                                  const phone = phones[passenger.accountId];
                                  const nextQuick: Attendance | null =
                                    passenger.status === 'EXPECTED'
                                      ? 'BOARDED'
                                      : passenger.status === 'BOARDED' && phase !== 'BOARDING' && phase !== 'OVERDUE_UNCONFIRMED'
                                        ? 'RETURNED'
                                        : null;

                                  const choices: Attendance[] = [passenger.status];
                                  if (passenger.status === 'EXPECTED') choices.push('BOARDED');
                                  if (phase !== 'BOARDING' && passenger.status === 'EXPECTED') choices.push('NO_SHOW');
                                  if (phase !== 'BOARDING' && phase !== 'OVERDUE_UNCONFIRMED' && passenger.status === 'BOARDED') {
                                    choices.push('RETURNED', 'SEPARATED', 'UNVERIFIED_RETURN');
                                  }
                                  const options = [...new Set(choices)].map(value => ({
                                    value,
                                    label: ATTENDANCE_LABELS[value].label,
                                  }));

                                  return (
                                    <tr key={passenger.customerId}>
                                      <td>
                                        <div className="font-semibold text-[#172B36]">{passenger.name}</div>
                                        <div className="gc-num text-xs text-[#64748B]">Đơn #{passenger.bookingId}</div>
                                        {passenger.note && (
                                          <div className="mt-0.5 text-xs text-[#526477]">Ghi chú: {passenger.note}</div>
                                        )}
                                      </td>
                                      <td>
                                        {passenger.meetingPointName && (
                                          <div className="text-xs text-[#526477]">
                                            {passenger.meetingPointName}
                                            {passenger.pickupTime && ` · ${passenger.pickupTime.slice(0, 5)}`}
                                          </div>
                                        )}
                                        {phone && (
                                          <a
                                            href={`tel:${phone.replace(/[^+0-9]/g, '')}`}
                                            className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-[#167D70] no-underline hover:underline"
                                          >
                                            <Phone size={12} aria-hidden="true" />
                                            <span className="gc-num">{phone}</span>
                                          </a>
                                        )}
                                      </td>
                                      <td>
                                        <GuideStatusPill tone={meta.tone}>{meta.label}</GuideStatusPill>
                                      </td>
                                      {canMark && (
                                        <td style={{ textAlign: 'right' }}>
                                          <Space wrap size={6}>
                                            {nextQuick && (
                                              <Button
                                                size="small"
                                                type="primary"
                                                disabled={busy}
                                                onClick={() => handleMark(passenger, nextQuick)}
                                              >
                                                {nextQuick === 'BOARDED' ? 'Đã lên xe' : 'Đã về'}
                                              </Button>
                                            )}
                                            {options.length > 1 && (
                                              <Select
                                                size="small"
                                                value={passenger.status}
                                                options={options}
                                                disabled={busy}
                                                style={{ minWidth: 145, textAlign: 'left' }}
                                                onChange={val => handleMark(passenger, val)}
                                              />
                                            )}
                                          </Space>
                                        </td>
                                      )}
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>

                          {/* Mobile 1-Hand Passenger Cards */}
                          <ul className="m-0 grid list-none gap-2.5 p-0 md:hidden">
                            {visiblePassengers.map(passenger => {
                              const meta = ATTENDANCE_LABELS[passenger.status];
                              const phone = phones[passenger.accountId];
                              const nextQuick: Attendance | null =
                                passenger.status === 'EXPECTED'
                                  ? 'BOARDED'
                                  : passenger.status === 'BOARDED' && phase !== 'BOARDING' && phase !== 'OVERDUE_UNCONFIRMED'
                                    ? 'RETURNED'
                                    : null;

                              const choices: Attendance[] = [passenger.status];
                              if (passenger.status === 'EXPECTED') choices.push('BOARDED');
                              if (phase !== 'BOARDING' && passenger.status === 'EXPECTED') choices.push('NO_SHOW');
                              if (phase !== 'BOARDING' && phase !== 'OVERDUE_UNCONFIRMED' && passenger.status === 'BOARDED') {
                                choices.push('RETURNED', 'SEPARATED', 'UNVERIFIED_RETURN');
                              }
                              const options = [...new Set(choices)].map(value => ({
                                value,
                                label: ATTENDANCE_LABELS[value].label,
                              }));

                              return (
                                <li
                                  key={passenger.customerId}
                                  className="rounded-xl border border-[#E2EAE7] bg-white p-3.5 space-y-2.5"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <div className="font-semibold text-[#172B36] break-words">{passenger.name}</div>
                                      <div className="gc-num text-xs text-[#64748B]">Đơn #{passenger.bookingId}</div>
                                    </div>
                                    <GuideStatusPill tone={meta.tone}>{meta.label}</GuideStatusPill>
                                  </div>

                                  {passenger.meetingPointName && (
                                    <div className="flex items-start gap-1.5 text-xs text-[#526477]">
                                      <MapPin size={13} className="mt-0.5 shrink-0 text-[#167D70]" aria-hidden="true" />
                                      <span className="break-words">
                                        {passenger.meetingPointName}
                                        {passenger.pickupTime && ` · ${passenger.pickupTime.slice(0, 5)}`}
                                      </span>
                                    </div>
                                  )}

                                  {passenger.note && (
                                    <div className="text-xs text-[#64748B] break-words">Ghi chú: {passenger.note}</div>
                                  )}

                                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EEF3F1] pt-2.5">
                                    {phone ? (
                                      <a
                                        href={`tel:${phone.replace(/[^+0-9]/g, '')}`}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#E7F5F1] px-2.5 py-1.5 text-xs font-semibold text-[#104E49] no-underline"
                                      >
                                        <Phone size={13} aria-hidden="true" />
                                        <span className="gc-num">{phone}</span>
                                      </a>
                                    ) : (
                                      <span />
                                    )}
                                    {canMark && (
                                      <Space wrap size={6}>
                                        {nextQuick && (
                                          <Button
                                            size="small"
                                            type="primary"
                                            disabled={busy}
                                            onClick={() => handleMark(passenger, nextQuick)}
                                          >
                                            {nextQuick === 'BOARDED' ? 'Đã lên xe' : 'Đã về'}
                                          </Button>
                                        )}
                                        {options.length > 1 && (
                                          <Select
                                            size="small"
                                            value={passenger.status}
                                            options={options}
                                            disabled={busy}
                                            style={{ minWidth: 138 }}
                                            onChange={val => handleMark(passenger, val)}
                                          />
                                        )}
                                      </Space>
                                    )}
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        </>
                      )}
                    </div>
                  )}

                  {/* TAB 3: LỊCH TRÌNH */}
                  {activeTab === 'lich-trinh' && (
                    <GuideItineraryTimeline
                      departureId={departureId}
                      editable={!reportLocked && (phase === 'IN_PROGRESS' || phase === 'AWAITING_CLOSEOUT')}
                    />
                  )}

                  {/* TAB 4: SỰ CỐ */}
                  {activeTab === 'su-co' && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="grid grid-cols-3 gap-2.5">
                          <div className="rounded-lg border border-[#E2EAE7] bg-[#FAF9F6] px-3 py-2 text-center">
                            <div className="gc-num text-base font-bold text-[#103D36]">{incidents.length}</div>
                            <div className="text-[11px] text-[#64748B]">Tổng sự cố</div>
                          </div>
                          <div className="rounded-lg border border-[#E2EAE7] bg-[#FAF9F6] px-3 py-2 text-center">
                            <div className="gc-num text-base font-bold text-[#A83E10]">{openIncidentsCount}</div>
                            <div className="text-[11px] text-[#64748B]">Đang xử lý</div>
                          </div>
                          <div className="rounded-lg border border-[#E2EAE7] bg-[#FAF9F6] px-3 py-2 text-center">
                            <div className="gc-num text-base font-bold text-[#166534]">{resolvedIncidentsCount}</div>
                            <div className="text-[11px] text-[#64748B]">Đã xử lý</div>
                          </div>
                        </div>
                        <Button
                          type="primary"
                          icon={<Plus size={15} />}
                          disabled={phase === 'COMPLETED' || phase === 'CANCELLED'}
                          onClick={() => setIncidentModalOpen(true)}
                        >
                          Báo sự cố
                        </Button>
                      </div>

                      {incidents.length === 0 ? (
                        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có sự cố nào được ghi nhận trên chuyến này." />
                      ) : (
                        <div className="space-y-3">
                          {incidents.map(item => {
                            const sevMeta = INCIDENT_SEVERITY_LABELS[item.severity];
                            const stMeta = INCIDENT_STATUS_LABELS[item.status];
                            return (
                              <article key={item.id} className="rounded-xl border border-[#E2EAE7] bg-white p-4 space-y-2">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div className="min-w-0 space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <h4 className="m-0 text-sm font-bold text-[#172B36] break-words">{item.title}</h4>
                                      {sevMeta && <GuideStatusPill tone={sevMeta.tone}>{sevMeta.label}</GuideStatusPill>}
                                      {stMeta && <GuideStatusPill tone={stMeta.tone}>{stMeta.label}</GuideStatusPill>}
                                    </div>
                                    {item.category && (
                                      <div className="text-xs text-[#64748B]">
                                        Phân loại: {INCIDENT_CATEGORY_LABELS[item.category as IncidentCategory] ?? item.category}
                                      </div>
                                    )}
                                  </div>
                                  {item.createdAt && (
                                    <span className="gc-num text-xs text-[#64748B]">{formatAdminDatetime(item.createdAt)}</span>
                                  )}
                                </div>
                                {item.description && (
                                  <p className="mb-0 text-sm text-[#526477] break-words">{item.description}</p>
                                )}
                                {item.resolutionNote && (
                                  <div className="rounded-lg border border-[#CBEAD5] bg-[#E7F6EC] px-3 py-2 text-xs text-[#166534]">
                                    <strong>Hướng xử lý:</strong> {item.resolutionNote}
                                  </div>
                                )}
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 5: BÁO CÁO */}
                  {activeTab === 'bao-cao' && (
                    <GuideReportWorkspace
                      departureId={departureId}
                      report={report}
                      manifest={manifest}
                      onReport={setReport}
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Fixed On-Time Confirm Departure Modal */}
      <Modal
        title="Xác nhận xuất phát"
        open={confirmOpen}
        onCancel={() => setConfirmOpen(false)}
        footer={[
          <Button key="cancel" onClick={() => setConfirmOpen(false)}>Hủy</Button>,
          <Button
            key="save"
            type="primary"
            loading={busy}
            disabled={!actualTime || (confirmLate && !confirmReason.trim())}
            onClick={() => {
              void runManifestAction(
                () =>
                  departureManifest.confirm(
                    departureId,
                    actualTime?.format('YYYY-MM-DDTHH:mm:ss'),
                    confirmReason.trim() || undefined,
                  ),
                'Đã xác nhận xuất phát.',
              ).then(ok => {
                if (ok) {
                  setConfirmOpen(false);
                  setActualTime(null);
                  setConfirmReason('');
                }
              });
            }}
          >
            Lưu
          </Button>,
        ]}
      >
        <Space direction="vertical" className="w-full">
          <Typography.Text>
            {confirmLate
              ? 'Chuyến đang xác nhận muộn hơn 15 phút so với giờ dự kiến. Vui lòng chọn giờ thực tế và nhập lý do.'
              : 'Xác nhận thời điểm xe đã thực sự xuất phát (đúng giờ không cần lý do muộn).'}
          </Typography.Text>
          <DatePicker
            showTime
            format="DD/MM/YYYY HH:mm"
            placeholder="Giờ xuất phát thực tế"
            value={actualTime}
            onChange={setActualTime}
            className="w-full"
          />
          <Input.TextArea
            rows={3}
            maxLength={500}
            placeholder={confirmLate ? 'Lý do xác nhận muộn (bắt buộc)' : 'Ghi chú xuất phát (không bắt buộc)'}
            value={confirmReason}
            onChange={event => setConfirmReason(event.target.value)}
          />
        </Space>
      </Modal>

      {/* Exception / Late Check-In Note Modal */}
      <Modal
        title={noteModal ? `${ATTENDANCE_LABELS[noteModal.status].label} · ${noteModal.passenger.name}` : 'Ghi chú điểm danh'}
        open={!!noteModal}
        onCancel={() => setNoteModal(undefined)}
        footer={[
          <Button key="cancel" onClick={() => setNoteModal(undefined)}>Hủy</Button>,
          <Button
            key="save"
            type="primary"
            loading={busy}
            disabled={!noteModal?.note.trim()}
            onClick={() => {
              if (!noteModal) return;
              void runManifestAction(
                () => departureManifest.mark(departureId, noteModal.passenger.customerId, noteModal.status, noteModal.note.trim()),
                'Đã cập nhật điểm danh.',
              ).then(ok => {
                if (ok) setNoteModal(undefined);
              });
            }}
          >
            Lưu
          </Button>,
        ]}
      >
        <Input.TextArea
          rows={3}
          maxLength={500}
          placeholder="Nhập lý do / ghi chú xử lý"
          value={noteModal?.note ?? ''}
          onChange={event => noteModal && setNoteModal({ ...noteModal, note: event.target.value })}
        />
      </Modal>

      {/* Decline Modal */}
      <Modal
        title="Từ chối nhận chuyến"
        open={declineOpen}
        onCancel={() => setDeclineOpen(false)}
        footer={[
          <Button key="cancel" onClick={() => setDeclineOpen(false)}>Hủy</Button>,
          <Button
            key="save"
            type="primary"
            danger
            loading={busy}
            disabled={!declineReason.trim()}
            onClick={() => {
              void runManifestAction(
                () => departureManifest.declineGuide(departureId, declineReason.trim()),
                'Đã gửi từ chối chuyến.',
              ).then(ok => {
                if (ok) {
                  setDeclineOpen(false);
                  navigate('/van-hanh-chuyen/chuyen');
                }
              });
            }}
          >
            Lưu
          </Button>,
        ]}
      >
        <Input.TextArea
          rows={3}
          maxLength={500}
          placeholder="Nhập lý do từ chối chuyến"
          value={declineReason}
          onChange={event => setDeclineReason(event.target.value)}
        />
      </Modal>

      {/* Report Incident Modal */}
      <Modal
        title="Báo cáo sự cố trên chuyến đi"
        open={incidentModalOpen}
        onCancel={() => setIncidentModalOpen(false)}
        footer={[
          <Button key="cancel" onClick={() => setIncidentModalOpen(false)}>Hủy</Button>,
          <Button key="save" type="primary" loading={busy} onClick={() => void handleCreateIncident()}>
            Lưu
          </Button>,
        ]}
      >
        <Form form={incidentForm} layout="vertical" initialValues={{ severity: 'MEDIUM', category: 'VEHICLE' }}>
          <Form.Item name="severity" label="Mức độ" rules={[{ required: true, message: 'Chọn mức độ sự cố' }]}>
            <Select
              options={Object.entries(INCIDENT_SEVERITY_LABELS).map(([value, meta]) => ({
                value,
                label: meta.label,
              }))}
            />
          </Form.Item>
          <Form.Item name="category" label="Phân loại" rules={[{ required: true, message: 'Chọn phân loại sự cố' }]}>
            <Select
              options={Object.entries(INCIDENT_CATEGORY_LABELS).map(([value, label]) => ({
                value,
                label,
              }))}
            />
          </Form.Item>
          <Form.Item name="title" label="Tiêu đề sự cố" rules={[{ required: true, whitespace: true, message: 'Nhập tiêu đề sự cố' }]}>
            <Input maxLength={200} placeholder="Ví dụ: Xe gặp sự cố lốp trên cao tốc" />
          </Form.Item>
          <Form.Item
            name="description"
            label="Mô tả chi tiết"
            rules={[{ required: true, whitespace: true, message: 'Nhập mô tả chi tiết sự cố' }]}
          >
            <Input.TextArea rows={3} maxLength={2000} placeholder="Mô tả tình huống, vị trí hiện tại và hỗ trợ cần thiết..." />
          </Form.Item>
        </Form>
      </Modal>
    </section>
  );
}
