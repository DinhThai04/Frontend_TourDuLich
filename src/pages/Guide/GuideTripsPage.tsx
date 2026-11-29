import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, Button, Empty, Input, Modal, Pagination, Progress, Space, Spin, Typography, message } from 'antd';
import {
  ArrowRight,
  Bus,
  Calendar,
  CheckCircle2,
  MapPin,
  QrCode,
  RefreshCw,
  Users,
} from 'lucide-react';
import { GuideStatusPill } from '@/components/Guide/GuideStatusPill';
import { GuideTourCover } from '@/components/Guide/GuideTourCover';
import { formatAdminDatetime } from '@/components/Admin/Shared/adminDate';
import { ASSIGNMENT_LABELS, PHASE_LABELS, REPORT_LABELS } from '@/constants/hdvLabels';
import { useApiQuery } from '@/hooks';
import {
  departureManifest,
  type AssignedDepartureScope,
  type AssignedDepartureSummary,
} from '@/services/departureManifest';
import { getTourById } from '@/services/tourServices';
import { useAppSelector } from '@/store/hooks';
import { errorMessage } from '@/utils/errors';

const FILTERS: { key: AssignedDepartureScope; label: string; emptyHint: string }[] = [
  { key: 'all', label: 'Tất cả', emptyHint: 'Bạn chưa có chuyến đi nào được phân công.' },
  { key: 'upcoming', label: 'Sắp tới', emptyHint: 'Chưa có chuyến khởi hành nào sắp tới.' },
  { key: 'active', label: 'Đang diễn ra', emptyHint: 'Hiện không có chuyến nào đang diễn ra.' },
  { key: 'awaiting', label: 'Chờ báo cáo', emptyHint: 'Không có chuyến nào đang chờ chốt hoặc chờ báo cáo.' },
  { key: 'completed', label: 'Hoàn thành', emptyHint: 'Chưa có chuyến đi nào hoàn thành.' },
];

function formatVietnameseToday(): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      weekday: 'long',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'Asia/Ho_Chi_Minh',
    }).format(new Date());
  } catch {
    return '';
  }
}

function pickFeaturedTrip(trips: AssignedDepartureSummary[]): AssignedDepartureSummary | undefined {
  if (!trips.length) return undefined;
  const priority = (trip: AssignedDepartureSummary) => {
    if (trip.phase === 'IN_PROGRESS') return 1;
    if (trip.phase === 'BOARDING' || trip.phase === 'OVERDUE_UNCONFIRMED') return 2;
    if (trip.phase === 'AWAITING_CLOSEOUT') return 3;
    if (trip.phase === 'SCHEDULED') return 4;
    return 5;
  };
  return [...trips].sort((a, b) => priority(a) - priority(b))[0];
}

export default function GuideTripsPage() {
  const navigate = useNavigate();
  const user = useAppSelector(state => state.auth.user);
  const [params, setParams] = useSearchParams();
  const rawFilter = params.get('scope') as AssignedDepartureScope | null;
  const activeFilter: AssignedDepartureScope = FILTERS.some(f => f.key === rawFilter) ? rawFilter! : 'all';
  const page = Math.max(0, Number(params.get('page') ?? 0) || 0);
  const pageSize = 20;

  const [busyId, setBusyId] = useState<number>();
  const [declineTarget, setDeclineTarget] = useState<AssignedDepartureSummary>();
  const [declineReason, setDeclineReason] = useState('');
  const [featuredPhoto, setFeaturedPhoto] = useState<string | null>(null);

  const { data, loading, error, refresh } = useApiQuery(async () => {
    const response = await departureManifest.assignedSummary(activeFilter, page, pageSize);
    if (response.code !== 1000 || !response.result) {
      throw new Error(response.message || 'Chưa tải được danh sách chuyến được phân công.');
    }
    return response.result;
  }, { deps: [activeFilter, page] });

  const items = useMemo(() => data?.items ?? [], [data?.items]);
  const featuredTrip = useMemo(() => pickFeaturedTrip(items), [items]);
  const featuredTourId = featuredTrip?.tourId;

  useEffect(() => {
    setFeaturedPhoto(null);
    if (!featuredTourId) return;
    const controller = new AbortController();
    void getTourById(featuredTourId, controller.signal)
      .then(res => {
        if (controller.signal.aborted || res.code !== 1000 || !res.result) return;
        const candidate = res.result.imageIds?.[0];
        if (candidate && (/^https?:\/\//i.test(candidate) || candidate.startsWith('/'))) {
          setFeaturedPhoto(candidate);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [featuredTourId]);

  const handleAcknowledge = async (departureId: number) => {
    setBusyId(departureId);
    try {
      const response = await departureManifest.acknowledgeGuide(departureId);
      if (response.code !== 1000) throw new Error(response.message || 'Chưa xác nhận nhận chuyến.');
      message.success('Đã xác nhận nhận chuyến.');
      await refresh();
    } catch (failure) {
      message.error(errorMessage(failure, 'Chưa xác nhận nhận chuyến.'));
    } finally {
      setBusyId(undefined);
    }
  };

  const handleDecline = async () => {
    if (!declineTarget || !declineReason.trim()) return;
    setBusyId(declineTarget.departureId);
    try {
      const response = await departureManifest.declineGuide(declineTarget.departureId, declineReason.trim());
      if (response.code !== 1000) throw new Error(response.message || 'Chưa ghi nhận từ chối chuyến.');
      message.success('Đã gửi thông báo từ chối chuyến.');
      setDeclineTarget(undefined);
      setDeclineReason('');
      await refresh();
    } catch (failure) {
      message.error(errorMessage(failure, 'Chưa ghi nhận từ chối chuyến.'));
    } finally {
      setBusyId(undefined);
    }
  };

  const pendingAckCount = items.filter(item => item.assignmentStatus === 'ASSIGNED').length;
  const liveCount = items.filter(
    item => item.phase === 'IN_PROGRESS' || item.phase === 'BOARDING' || item.phase === 'OVERDUE_UNCONFIRMED',
  ).length;
  const totalPassengersSum = items.reduce((sum, item) => sum + (item.passengerCount ?? 0), 0);
  const currentFilterMeta = FILTERS.find(f => f.key === activeFilter) ?? {
    key: 'all' as AssignedDepartureScope,
    label: 'Tất cả',
    emptyHint: 'Bạn chưa có chuyến đi nào được phân công.',
  };
  const guideName = user?.username || 'Hướng dẫn viên';
  const todayLabel = formatVietnameseToday();

  return (
    <section className="space-y-6">
      {/* Welcome Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          {todayLabel && (
            <div className="text-xs font-medium capitalize text-[#526477]">{todayLabel}</div>
          )}
          <h1 className="m-0 mt-0.5 text-2xl font-bold tracking-tight text-[#103D36] lg:text-[28px]">
            Xin chào, {guideName}
          </h1>
          <p className="mb-0 mt-1 text-sm text-[#526477]">
            Đồng hành cùng mọi chuyến đi — theo dõi lịch khởi hành, điểm danh và báo cáo nhanh gọn.
          </p>
        </div>
        <Button
          icon={<RefreshCw size={15} className={loading ? 'animate-spin' : ''} />}
          loading={loading}
          onClick={() => void refresh()}
        >
          Làm mới
        </Button>
      </div>

      {/* Featured Trip Card (auto-selected from real loaded trips) */}
      {featuredTrip && (
        <div className="gc-featured-card grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)]">
          <GuideTourCover
            src={featuredPhoto}
            title={featuredTrip.tourName}
            code={featuredTrip.tourCode}
            className="h-44 w-full lg:h-full lg:min-h-[220px]"
          />
          <div className="flex min-w-0 flex-col justify-between gap-4 p-5 lg:p-6">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#167D70]">
                  CHUYẾN ĐANG PHỤ TRÁCH
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {PHASE_LABELS[featuredTrip.phase] && (
                    <GuideStatusPill tone={PHASE_LABELS[featuredTrip.phase].tone}>
                      {PHASE_LABELS[featuredTrip.phase].label}
                    </GuideStatusPill>
                  )}
                  {featuredTrip.assignmentStatus && ASSIGNMENT_LABELS[featuredTrip.assignmentStatus] && (
                    <GuideStatusPill tone={ASSIGNMENT_LABELS[featuredTrip.assignmentStatus].tone}>
                      {ASSIGNMENT_LABELS[featuredTrip.assignmentStatus].label}
                    </GuideStatusPill>
                  )}
                </div>
              </div>

              <h2 className="m-0 text-lg font-bold text-[#103D36] lg:text-xl break-words">
                {featuredTrip.tourName || featuredTrip.tourCode || `Lịch khởi hành #${featuredTrip.departureId}`}
              </h2>

              <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-[#526477]">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar size={15} className="shrink-0 text-[#167D70]" aria-hidden="true" />
                  <strong className="gc-num font-medium text-[#172B36]">
                    {featuredTrip.startAt ? formatAdminDatetime(featuredTrip.startAt) : '—'}
                  </strong>
                  {featuredTrip.endAt && <> → {formatAdminDatetime(featuredTrip.endAt)}</>}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Users size={15} className="shrink-0 text-[#167D70]" aria-hidden="true" />
                  <strong className="gc-num font-semibold text-[#172B36]">
                    {featuredTrip.passengerCount ?? 0}
                  </strong>{' '}
                  hành khách
                </span>
                {featuredTrip.vehicle?.vehicleType && (
                  <span className="inline-flex items-center gap-1.5">
                    <Bus size={15} className="shrink-0 text-[#167D70]" aria-hidden="true" />
                    {featuredTrip.vehicle.vehicleType}
                  </span>
                )}
              </div>

              {featuredTrip.primaryMeetingPoint?.address && (
                <div className="flex items-start gap-1.5 text-xs text-[#526477]">
                  <MapPin size={14} className="mt-0.5 shrink-0 text-[#167D70]" aria-hidden="true" />
                  <span className="break-words">
                    {featuredTrip.primaryMeetingPoint.address}
                    {featuredTrip.primaryMeetingPoint.gatherTime &&
                      ` · Tập trung ${featuredTrip.primaryMeetingPoint.gatherTime.slice(0, 5)}`}
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2EAE7] pt-3.5">
              <div className="text-xs text-[#64748B]">
                Mã lịch <span className="gc-num font-semibold text-[#172B36]">#{featuredTrip.departureId}</span>
                {featuredTrip.reportStatus && REPORT_LABELS[featuredTrip.reportStatus] && (
                  <> · Báo cáo: <strong>{REPORT_LABELS[featuredTrip.reportStatus].label}</strong></>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {featuredTrip.assignmentStatus === 'ASSIGNED' && (
                  <Button
                    type="primary"
                    icon={<CheckCircle2 size={15} />}
                    loading={busyId === featuredTrip.departureId}
                    onClick={() => void handleAcknowledge(featuredTrip.departureId)}
                  >
                    Xác nhận nhận chuyến
                  </Button>
                )}
                {(featuredTrip.phase === 'BOARDING' ||
                  featuredTrip.phase === 'IN_PROGRESS' ||
                  featuredTrip.phase === 'OVERDUE_UNCONFIRMED') && (
                  <Button
                    icon={<QrCode size={15} />}
                    onClick={() => navigate(`/van-hanh-chuyen/quet-qr/${featuredTrip.departureId}`)}
                  >
                    Quét QR
                  </Button>
                )}
                <Button
                  type={featuredTrip.assignmentStatus === 'ASSIGNED' ? 'default' : 'primary'}
                  icon={<ArrowRight size={15} />}
                  iconPosition="end"
                  onClick={() => navigate(`/van-hanh-chuyen/chuyen/${featuredTrip.departureId}`)}
                >
                  Vận hành chuyến
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Compact KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="gc-card px-4 py-3.5">
          <div className="text-xs font-medium text-[#64748B]">Chuyến trong mục</div>
          <div className="gc-num mt-1 text-2xl font-bold text-[#103D36]">{data?.total ?? items.length}</div>
        </div>
        <div className="gc-card px-4 py-3.5">
          <div className="text-xs font-medium text-[#64748B]">Đang vận hành / Đón khách</div>
          <div className="gc-num mt-1 text-2xl font-bold text-[#167D70]">{liveCount}</div>
        </div>
        <div className="gc-card px-4 py-3.5">
          <div className="text-xs font-medium text-[#64748B]">Chờ xác nhận nhận chuyến</div>
          <div className="gc-num mt-1 text-2xl font-bold text-[#9A5508]">{pendingAckCount}</div>
        </div>
        <div className="gc-card px-4 py-3.5">
          <div className="text-xs font-medium text-[#64748B]">Tổng hành khách</div>
          <div className="gc-num mt-1 text-2xl font-bold text-[#103D36]">{totalPassengersSum}</div>
        </div>
      </div>

      {/* Filter Bar + Trip Grid */}
      <div className="space-y-4">
        <div className="gc-filter-bar" role="tablist" aria-label="Lọc trạng thái chuyến đi">
          {FILTERS.map(filter => (
            <button
              key={filter.key}
              type="button"
              role="tab"
              aria-selected={activeFilter === filter.key}
              onClick={() => setParams({ scope: filter.key, page: '0' })}
              className={`gc-filter-chip ${activeFilter === filter.key ? 'is-active' : ''}`}
            >
              {filter.label}
            </button>
          ))}
        </div>

        {error && <Alert showIcon type="error" message={error} />}

        {loading && !items.length ? (
          <div className="gc-card py-14 text-center">
            <Spin />
          </div>
        ) : items.length === 0 ? (
          <div className="gc-card py-12">
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={currentFilterMeta.emptyHint} />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {items.map(item => {
              const phaseMeta = PHASE_LABELS[item.phase];
              const assignMeta = item.assignmentStatus ? ASSIGNMENT_LABELS[item.assignmentStatus] : undefined;
              const reportMeta = item.reportStatus ? REPORT_LABELS[item.reportStatus] : undefined;
              const total = item.passengerCount ?? 0;
              const capacity = item.vehicle?.vehicleCapacity ?? 0;
              const fillPercent = capacity > 0 ? Math.min(100, Math.round((total / capacity) * 100)) : 0;
              const isBusy = busyId === item.departureId;

              return (
                <article
                  key={item.departureId}
                  className="gc-card gc-card-interactive flex min-w-0 flex-col overflow-hidden"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-[136px_minmax(0,1fr)]">
                    <GuideTourCover
                      title={item.tourName}
                      code={item.tourCode}
                      compact
                      className="h-24 w-full sm:h-full sm:min-h-[140px]"
                    />
                    <div className="flex min-w-0 flex-col justify-between gap-3 p-4">
                      <div className="min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {phaseMeta && <GuideStatusPill tone={phaseMeta.tone}>{phaseMeta.label}</GuideStatusPill>}
                          {assignMeta && <GuideStatusPill tone={assignMeta.tone}>{assignMeta.label}</GuideStatusPill>}
                          {reportMeta && (
                            <GuideStatusPill tone={reportMeta.tone} showDot={false}>
                              Báo cáo: {reportMeta.label}
                            </GuideStatusPill>
                          )}
                        </div>

                        <h3 className="m-0 text-[15px] font-bold leading-snug text-[#103D36] break-words">
                          {item.tourName || item.tourCode || `Lịch #${item.departureId}`}
                        </h3>

                        <div className="space-y-1 text-xs text-[#526477]">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Calendar size={13} className="shrink-0 text-[#167D70]" aria-hidden="true" />
                            <span className="gc-num font-medium text-[#172B36]">
                              {item.startAt ? formatAdminDatetime(item.startAt) : '—'}
                            </span>
                            {item.endAt && <span className="gc-num">→ {formatAdminDatetime(item.endAt)}</span>}
                          </div>
                          {item.primaryMeetingPoint?.address && (
                            <div className="flex items-start gap-1.5">
                              <MapPin size={13} className="mt-0.5 shrink-0 text-[#167D70]" aria-hidden="true" />
                              <span className="line-clamp-1 break-words">{item.primaryMeetingPoint.address}</span>
                            </div>
                          )}
                        </div>

                        <div className="rounded-lg bg-[#F5F7F5] px-2.5 py-2">
                          <div className="flex items-center justify-between text-xs text-[#526477]">
                            <span className="inline-flex items-center gap-1.5">
                              <Users size={13} className="text-[#167D70]" aria-hidden="true" />
                              Hành khách: <strong className="gc-num text-[#172B36]">{total}{capacity > 0 ? `/${capacity}` : ''}</strong>
                            </span>
                            {item.vehicle?.vehicleType && (
                              <span className="truncate text-[#64748B]">{item.vehicle.vehicleType}</span>
                            )}
                          </div>
                          {capacity > 0 && (
                            <Progress
                              percent={fillPercent}
                              size="small"
                              showInfo={false}
                              strokeColor="#167D70"
                              className="!mb-0 !mt-1"
                            />
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#EEF3F1] pt-2.5">
                        {item.assignmentStatus === 'ASSIGNED' && (
                          <>
                            <Button
                              size="small"
                              danger
                              disabled={isBusy}
                              onClick={() => {
                                setDeclineTarget(item);
                                setDeclineReason('');
                              }}
                            >
                              Từ chối
                            </Button>
                            <Button
                              size="small"
                              type="primary"
                              loading={isBusy}
                              onClick={() => void handleAcknowledge(item.departureId)}
                            >
                              Nhận chuyến
                            </Button>
                          </>
                        )}
                        {(item.phase === 'BOARDING' ||
                          item.phase === 'IN_PROGRESS' ||
                          item.phase === 'OVERDUE_UNCONFIRMED') && (
                          <Button
                            size="small"
                            icon={<QrCode size={14} />}
                            onClick={() => navigate(`/van-hanh-chuyen/quet-qr/${item.departureId}`)}
                          >
                            Quét QR
                          </Button>
                        )}
                        <Button
                          size="small"
                          type={item.assignmentStatus === 'ASSIGNED' ? 'default' : 'primary'}
                          onClick={() => navigate(`/van-hanh-chuyen/chuyen/${item.departureId}`)}
                        >
                          Vận hành
                        </Button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {activeFilter !== 'all' && (data?.total ?? 0) > pageSize && (
          <div className="flex justify-end">
            <Pagination
              current={page + 1}
              pageSize={pageSize}
              total={data?.total ?? 0}
              showSizeChanger={false}
              onChange={nextPage => setParams({ scope: activeFilter, page: String(nextPage - 1) })}
            />
          </div>
        )}
      </div>

      {/* Decline Modal */}
      <Modal
        title="Từ chối nhận chuyến"
        open={!!declineTarget}
        onCancel={() => setDeclineTarget(undefined)}
        footer={[
          <Button key="cancel" onClick={() => setDeclineTarget(undefined)}>
            Hủy
          </Button>,
          <Button
            key="submit"
            type="primary"
            danger
            loading={busyId === declineTarget?.departureId}
            disabled={!declineReason.trim()}
            onClick={() => void handleDecline()}
          >
            Lưu
          </Button>,
        ]}
      >
        <Space direction="vertical" className="w-full">
          <Typography.Text>
            Nhập lý do từ chối chuyến{' '}
            <strong>{declineTarget?.tourName || declineTarget?.tourCode || `#${declineTarget?.departureId}`}</strong> để điều hành viên phân công người thay thế.
          </Typography.Text>
          <Input.TextArea
            rows={3}
            maxLength={500}
            showCount
            placeholder="Ví dụ: Bận lịch cá nhân đột xuất, sức khỏe không đảm bảo..."
            value={declineReason}
            onChange={event => setDeclineReason(event.target.value)}
          />
        </Space>
      </Modal>
    </section>
  );
}
