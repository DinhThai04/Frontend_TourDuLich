import AdminInbox from './AdminInbox';
import { CheckCircleOutlined, ReloadOutlined } from '@ant-design/icons';
import { formatAdminDatetime as formatDatetime } from '@/components/Admin/Shared/adminDate';
import { ArrowRight, CreditCard, CalendarClock, Route } from 'lucide-react';
import AdminPageHeader from '@/components/Admin/Shared/AdminPageHeader';
import OperationsInsightsPanel, { RecentAudit, Report } from './OperationsInsightsPanel';
import type { ReactNode } from 'react';
import { Alert, Button, Card, Empty, Progress, Skeleton, Space, Tag, Tooltip } from 'antd';
import { Link, useLocation } from 'react-router-dom';
import { ALL_PERMISSIONS as P } from '@/config/permissions';
import { useHasPermission } from '@/config/useHasPermission';
import { useApiQuery } from '@/hooks';
import { bookingChanges } from '@/services/bookingChangeServices';
import { departureManifest } from '@/services/departureManifest';
import { reconciliationServices } from '@/services/reconciliationServices';
import { getUpcomingDepartures } from '@/services/tourServices';
import { formatCurrencyVND, formatDate } from '@/utils';
import { AdminStatus } from '@/components/Admin/Shared/AdminStatus';
import { ASSIGNMENT_LABELS, DEPARTURE_ALERT_LABELS, PHASE_LABELS } from '@/constants/hdvLabels';

type OperationsPageData<T> = { items: T[]; hasNext: boolean };

function WorkSection<T>({ title, emptyText, fetchPage, renderRow, allHref }: {
  title: string;
  allHref?: string;
  emptyText: string;
  fetchPage: () => Promise<OperationsPageData<T>>;
  renderRow: (row: T) => { id: string | number; link: string; label: ReactNode; detail: ReactNode; status: ReactNode; departureDate?: string };
}) {
  const { data, loading, error, refresh } = useApiQuery(fetchPage);

  return <Card title={title} className="min-w-0" extra={<Space>
    {allHref && <Link to={allHref}>Xem tất cả</Link>}
    <Tooltip title="Làm mới"><Button size="small" aria-label="Làm mới" icon={<ReloadOutlined />} loading={loading} onClick={() => void refresh()} /></Tooltip>
  </Space>}>
    {loading ? <Skeleton active title={false} paragraph={{ rows: 3 }} /> : error
      ? <Alert type="warning" showIcon message="Chưa tải được danh sách" description={error} />
      : data?.items.length ? <ul className="m-0 list-none divide-y divide-slate-100 p-0">
        {data.items.map(row => {
          const item = renderRow(row);
          return <li key={item.id} className="flex flex-wrap items-start justify-between gap-2 py-3 first:pt-0">
            {item.departureDate && <time className="admin-date-block" dateTime={item.departureDate}>
              <b>{formatDate(item.departureDate).split('/')[0]}</b><span>Thg {formatDate(item.departureDate).split('/')[1]}</span>
            </time>}
            <div className="min-w-0 flex-1">
              <Link to={item.link} className="break-words font-semibold">{item.label}</Link>
              <div className="mt-1 text-sm text-slate-600">{item.detail}</div>
            </div>
            {item.status}
          </li>;
        })}
      </ul> : data && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText} />}
  </Card>;
}

function PriorityQueue({ payments, changes }: { payments: boolean; changes: boolean }) {
  const { data, loading, error } = useApiQuery(async () => {
    const [paymentPage, changePage] = await Promise.allSettled([
      payments ? reconciliationServices.list(0, 'ACTIONABLE', { size: 3 }) : undefined,
      changes ? bookingChanges.pending(0, { customerAction: false }) : undefined,
    ]);
    const items = [
      ...(paymentPage.status === 'fulfilled' && paymentPage.value?.code === 1000
        ? paymentPage.value.result.items.map(row => ({
          key: row.txn_ref, icon: CreditCard, label: `Đối soát đơn #${row.booking_id}`, context: formatCurrencyVND(Number(row.amount_vnd)),
          path: `/admin/paymentReconciliation?txnRef=${encodeURIComponent(row.txn_ref)}`,
        })) : []),
      ...(changePage.status === 'fulfilled' && changePage.value
        ? changePage.value.items.slice(0, 3).map(row => ({
          key: String(row.id), icon: CalendarClock, label: `Dời lịch đơn #${row.booking_id}`, context: row.tour_title,
          path: `/admin/managerTour/tourDeparture?tourId=${row.tour_id}&requestId=${row.id}`,
        })) : []),
    ];
    const paymentData = paymentPage.status === 'fulfilled' && paymentPage.value?.code === 1000 ? paymentPage.value.result : undefined;
    const changeData = changePage.status === 'fulfilled' ? changePage.value : undefined;
    const totals = [
      ...(payments ? [{ key: 'PAYMENT', label: 'Đối soát chờ xử lý', count: paymentData ? String(paymentData.total ?? paymentData.items.length) : '—' }] : []),
      ...(changes ? [{ key: 'CHANGE', label: 'Yêu cầu dời lịch chờ duyệt', count: changeData ? String(changeData.total ?? changeData.items.length) : '—' }] : []),
    ];
    return { items, totals, partial: paymentPage.status === 'rejected' || changePage.status === 'rejected'
      || (paymentPage.status === 'fulfilled' && !!paymentPage.value && paymentPage.value.code !== 1000) };
  }, { deps: [payments, changes] });
  if (!loading && !error && data && !data.partial && data.items.length === 0
    && data.totals.every(item => Number(item.count) === 0)) {
    return <div className="admin-action-empty">
      <Space><CheckCircleOutlined aria-hidden />Không có việc cần xử lý</Space>
      <Link to="/admin/inbox">Mở hộp công việc</Link>
    </div>;
  }
  return <Card size="small" className="admin-action-panel" title="Cần xử lý" extra={<Link to="/admin/inbox">Mở hộp công việc</Link>}>
    {loading ? <Skeleton active title={false} paragraph={{ rows: 3 }} /> : <>
      {(error || data?.partial) && <Alert type="warning" showIcon message="Một số công việc chưa tải được." />}
      {!error && data && !data.partial && !data.items.length && data.totals.every(item => Number(item.count) === 0) && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có việc cần xử lý" />}
      {(data && (data.totals.some(item => Number(item.count) > 0) || data.items.length || data.partial)) ? <div className="admin-inbox-summary">{data.totals.map(item => {
        const Icon = item.key === 'PAYMENT' ? CreditCard : CalendarClock;
        const examples = data.items.filter(example => example.icon === Icon);
        return <Tooltip key={item.key} title={examples.length ? examples.map(example => <div key={example.key}>{example.label} · {example.context}</div>) : undefined}>
          <Link to={`/admin/inbox?category=${item.key}`}>
            <span className="admin-case-icon"><Icon size={18} aria-hidden="true" /></span>
            <span>{item.label}</span><strong>{item.count}</strong><ArrowRight size={16} aria-hidden="true" />
          </Link>
        </Tooltip>;
      })}</div> : null}
    </>}
  </Card>;
}

function DispatcherOverviewPanel() {
  const { data, loading, error, refresh } = useApiQuery(async () => {
    const now = new Date();
    const from = new Date(now.getTime() - 2 * 86400_000).toISOString().slice(0, 19);
    const to = new Date(now.getTime() + 14 * 86400_000).toISOString().slice(0, 19);
    const [alertsRes, scheduleRes] = await Promise.allSettled([
      departureManifest.alerts(0, 6),
      departureManifest.guideSchedule(from, to),
    ]);
    const alertPage = alertsRes.status === 'fulfilled' && alertsRes.value.code === 1000 ? alertsRes.value.result : undefined;
    const alerts = alertPage?.items ?? [];
    const alertTotal = alertPage?.total ?? alerts.length;
    const schedule = scheduleRes.status === 'fulfilled' && scheduleRes.value.code === 1000 ? (scheduleRes.value.result ?? []) : [];
    return { alerts, alertTotal, schedule };
  });

  const alerts = data?.alerts ?? [];
  const alertTotal = data?.alertTotal ?? 0;
  const schedule = data?.schedule ?? [];
  const unassignedCount = schedule.filter(r => !(r.guideId ?? r.guideAccountId) || r.assignmentStatus === 'DECLINED').length;
  const activeCount = schedule.filter(r => r.phase === 'BOARDING' || r.phase === 'IN_PROGRESS' || r.phase === 'AWAITING_CLOSEOUT').length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card size="small">
          <div className="text-xs text-[#64748B]">Cảnh báo vận hành cần xử lý</div>
          <div className="mt-1 flex items-baseline justify-between">
            <strong className="text-2xl text-[#134E48]">{loading ? '—' : alertTotal}</strong>
            <Link to="/admin/inbox?category=DEPARTURE" className="text-xs font-medium text-[#1F7A6E]">Mở hộp công việc</Link>
          </div>
        </Card>
        <Card size="small">
          <div className="text-xs text-[#64748B]">Chuyến chưa có HDV / bị từ chối (14 ngày tới)</div>
          <div className="mt-1 flex items-baseline justify-between">
            <strong className="text-2xl text-[#9A3412]">{loading ? '—' : unassignedCount}</strong>
            <Link to="/admin/guides?tab=dieu-phoi" className="text-xs font-medium text-[#1F7A6E]">Điều phối ngay</Link>
          </div>
        </Card>
        <Card size="small">
          <div className="text-xs text-[#64748B]">Chuyến đang đón khách / diễn ra / chờ chốt</div>
          <div className="mt-1 flex items-baseline justify-between">
            <strong className="text-2xl text-[#166534]">{loading ? '—' : activeCount}</strong>
            <Link to="/admin/guides?tab=dieu-phoi" className="text-xs font-medium text-[#1F7A6E]">Xem lịch</Link>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card
          title="Cảnh báo vận hành chuyến"
          extra={
            <Space>
              <Link to="/admin/inbox?category=DEPARTURE">Xem tất cả</Link>
              <Tooltip title="Làm mới">
                <Button size="small" icon={<ReloadOutlined />} loading={loading} onClick={() => void refresh()} />
              </Tooltip>
            </Space>
          }
        >
          {loading ? <Skeleton active title={false} paragraph={{ rows: 3 }} /> : error ? (
            <Alert type="warning" showIcon message="Chưa tải được cảnh báo" description={error} />
          ) : alerts.length ? (
            <ul className="m-0 list-none divide-y divide-slate-100 p-0">
              {alerts.map((item, idx) => {
                const meta = DEPARTURE_ALERT_LABELS[item.issue] ?? { label: item.issue, tone: 'warning' as const };
                return (
                  <li key={`${item.departureId}-${item.issue}-${idx}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0">
                    <div className="min-w-0 flex-1">
                      <Link to="/admin/guides?tab=dieu-phoi" className="font-medium text-[#134E48]">
                        {item.title || item.code || `Lịch #${item.departureId}`}
                      </Link>
                      {item.departure && <div className="text-xs text-[#64748B]">{formatDatetime(item.departure)}</div>}
                    </div>
                    <AdminStatus tone={meta.tone}>{meta.label}</AdminStatus>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có cảnh báo chuyến nào." />
          )}
        </Card>

        <Card
          title="Lịch điều phối HDV gần nhất"
          extra={<Link to="/admin/guides?tab=dieu-phoi"><Space size={4}><Route size={14} />Trang điều phối</Space></Link>}
        >
          {loading ? <Skeleton active title={false} paragraph={{ rows: 3 }} /> : schedule.length ? (
            <ul className="m-0 list-none divide-y divide-slate-100 p-0">
              {schedule.slice(0, 6).map(row => {
                const phaseMeta = row.phase ? PHASE_LABELS[row.phase] : undefined;
                const assignMeta = row.assignmentStatus ? ASSIGNMENT_LABELS[row.assignmentStatus] : undefined;
                const hasGuide = !!(row.guideId ?? row.guideAccountId);
                return (
                  <li key={row.departureId} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0">
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-[#134E48]">{row.tourName || row.tourCode || `Lịch #${row.departureId}`}</div>
                      <div className="text-xs text-[#64748B]">
                        {row.startAt ? formatDatetime(row.startAt) : '—'} · {hasGuide ? (row.guideName || row.guideCode || `HDV #${row.guideId ?? row.guideAccountId}`) : 'Chưa phân công'}
                      </div>
                    </div>
                    <Space size={4} wrap>
                      {phaseMeta && <AdminStatus tone={phaseMeta.tone}>{phaseMeta.label}</AdminStatus>}
                      {assignMeta && <AdminStatus tone={assignMeta.tone}>{assignMeta.label}</AdminStatus>}
                    </Space>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có lịch điều phối trong 14 ngày tới." />
          )}
        </Card>
      </div>
    </div>
  );
}

export default function OperationsPage() {
  const { pathname } = useLocation();
  const view = pathname === '/admin/audit' ? 'audit' : pathname === '/admin/inbox' ? 'inbox' : 'dashboard';
  const canSeeBookings = useHasPermission(P.BOOKINGS.GET_ALL);
  const canSeeInvoices = useHasPermission(P.INVOICES.GET_ALL);
  const admin = useHasPermission({ code: 'SGU_SUPER_ADMIN' });
  const canOperateDepartures = useHasPermission({ anyOf: ['DEPARTURES_OPERATE', 'TRIP_REPORTS_REVIEW'] });
  const canReconcile = useHasPermission(P.PAYMENT_RECONCILIATION.GET_LIST);
  const canSeeDepartures = useHasPermission(P.TOUR_DEPARTURES.GET_LIST);
  const canSeeChanges = useHasPermission(P.BOOKING_CHANGES.READ);
  const departures = canSeeDepartures && view === 'dashboard';

  return <div className="admin-dashboard pb-8">
    <AdminPageHeader title={view === 'dashboard' ? 'Tổng quan' : view === 'inbox' ? 'Hộp công việc' : 'Nhật ký quản trị'}
      description={view === 'dashboard' ? 'Theo dõi thu, hoàn tiền và lịch khởi hành.' : view === 'inbox' ? 'Theo dõi cảnh báo chuyến đi, đối soát, yêu cầu dời lịch và đơn cần rà soát.' : 'Truy vết thao tác thay đổi dữ liệu của quản trị viên và nhân viên.'} />
    {view === 'dashboard' ? <>
      {(canReconcile || (canSeeChanges && canSeeDepartures)) && <PriorityQueue payments={canReconcile} changes={canSeeChanges && canSeeDepartures} />}
      {canOperateDepartures && <DispatcherOverviewPanel />}
      {canSeeBookings && canSeeInvoices && <Report />}
      {(departures || admin) && <div className="admin-dashboard-lower">
      {departures && <WorkSection title="Khởi hành 7 ngày tới" emptyText="Chưa có lịch khởi hành" allHref="/admin/departures?upcoming=7"
        fetchPage={async () => {
          const result = await getUpcomingDepartures(0);
          if (result.code !== 1000) throw new Error(result.message);
          return { items: result.result.items.slice(0, 5), hasNext: false };
        }}
        renderRow={row => ({
          id: row.id, label: row.tourTitle, departureDate: row.departureDate,
          link: `/admin/tours/${row.tourId}/departures?departureId=${row.id}`,
          detail: formatDatetime(row.departureDate), status: row.capacity != null && row.availableSeats != null
            ? <div className="admin-capacity-score"><span>{Math.max(0, row.capacity - row.availableSeats)} / {row.capacity}</span>
              <Progress size="small" percent={row.capacity > 0 ? Math.max(0, (row.capacity - row.availableSeats) / row.capacity * 100) : 0} showInfo={false} /></div>
            : <Tag>Chưa rõ sức chứa</Tag>,
        })} />}
      {admin && <RecentAudit />}
      </div>}
    </> : view === 'inbox' ? <AdminInbox payment={canReconcile} changes={canSeeChanges && canSeeDepartures} integrity={canSeeBookings} operations={canOperateDepartures} />
      : <Card><OperationsInsightsPanel /></Card>}
  </div>;
}
