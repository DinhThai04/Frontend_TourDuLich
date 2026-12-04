import AdminInbox from './AdminInbox';
import { CheckCircleOutlined, ReloadOutlined } from '@ant-design/icons';
import { formatAdminDatetime as formatDatetime } from '@/components/Admin/Shared/adminDate';
import { ArrowRight, CreditCard, CalendarClock, Route } from 'lucide-react';
import AdminPageHeader from '@/components/Admin/Shared/AdminPageHeader';
import OperationsInsightsPanel, { Report } from './OperationsInsightsPanel';
import type { ReactNode } from 'react';
import { Alert, Button, Card, Empty, Progress, Skeleton, Space, Tag, Tooltip } from 'antd';
import { Link, useLocation } from 'react-router-dom';
import { ALL_PERMISSIONS as P } from '@/config/permissions';
import { useHasPermission } from '@/config/useHasPermission';
import { useApiQuery } from '@/hooks';
import RecentBookings from './RecentBookings';
import { bookingChanges } from '@/services/bookingChangeServices';
import { departureManifest } from '@/services/departureManifest';
import { reconciliationServices } from '@/services/reconciliationServices';
import { getUpcomingDepartures } from '@/services/tourServices';
import { formatCurrencyVND, formatDate } from '@/utils';
import { DEPARTURE_ALERT_LABELS } from '@/constants/hdvLabels';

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

function PriorityQueue({ payments, changes, operations }: { payments: boolean; changes: boolean; operations: boolean }) {
  const { data, loading, error } = useApiQuery(async () => {
    const [payment, change, departures] = await Promise.allSettled([
      payments ? reconciliationServices.list(0, 'ACTIONABLE', { size: 3 }) : undefined,
      changes ? bookingChanges.pending(0, { customerAction: false }) : undefined,
      operations ? departureManifest.alerts(0, 6) : undefined,
    ]);
    const departureItems = departures.status === 'fulfilled' && departures.value?.code === 1000
      ? departures.value.result.items : [];
    const paymentItems = payment.status === 'fulfilled' && payment.value?.code === 1000
      ? payment.value.result.items : [];
    const changeItems = change.status === 'fulfilled' ? change.value?.items ?? [] : [];
    const alerts = [...departureItems].sort((left, right) =>
      Number(right.issue === 'OVERDUE_UNCONFIRMED') - Number(left.issue === 'OVERDUE_UNCONFIRMED'))
      .map(item => ({
        key: `departure-${item.departureId}-${item.issue}`, Icon: Route,
        label: DEPARTURE_ALERT_LABELS[item.issue]?.label ?? 'Cảnh báo chuyến đi',
        context: item.code || item.title || `Lịch #${item.departureId}`,
        path: '/admin/inbox?category=DEPARTURE',
      }));
    const items = [
      ...alerts.filter(item => item.key.endsWith('-OVERDUE_UNCONFIRMED')).slice(0, 2),
      ...paymentItems.slice(0, 1).map(row => ({
        key: `payment-${row.txn_ref}`, Icon: CreditCard,
        label: `Đối soát đơn #${row.booking_id}`, context: formatCurrencyVND(Number(row.amount_vnd)),
        path: `/admin/paymentReconciliation?txnRef=${encodeURIComponent(row.txn_ref)}`,
      })),
      ...changeItems.slice(0, 1).map(row => ({
        key: `change-${row.id}`, Icon: CalendarClock,
        label: `Dời lịch đơn #${row.booking_id}`, context: row.tour_title,
        path: `/admin/managerTour/tourDeparture?tourId=${row.tour_id}&requestId=${row.id}`,
      })),
      ...alerts.filter(item => !item.key.endsWith('-OVERDUE_UNCONFIRMED')),
    ].slice(0, 4);
    const partial = payment.status === 'rejected' || change.status === 'rejected' || departures.status === 'rejected'
      || (payment.status === 'fulfilled' && !!payment.value && payment.value.code !== 1000)
      || (departures.status === 'fulfilled' && !!departures.value && departures.value.code !== 1000);
    return { items, partial };
  }, { deps: [payments, changes, operations] });

  if (!loading && !error && data && !data.partial && !data.items.length) {
    return <div className="admin-action-empty">
      <Space><CheckCircleOutlined aria-hidden />Không có việc cần xử lý</Space>
      <Link to="/admin/inbox">Mở hộp công việc</Link>
    </div>;
  }

  return <Card size="small" className="admin-action-panel" title="Cần xử lý"
    extra={<Link to="/admin/inbox">Mở hộp công việc</Link>}>
    <p className="admin-priority-caption">Việc ưu tiên hiện tại</p>
    {loading && <Skeleton active title={false} paragraph={{ rows: 3 }} />}
    {(error || data?.partial) && <Alert type="warning" showIcon message="Một số công việc chưa tải được." />}
    {!!data?.items.length && <ul className="admin-priority-list">{data.items.map(({ key, Icon, label, context, path }) =>
      <li key={key}><Link to={path}>
        <span className="admin-case-icon"><Icon size={16} aria-hidden="true" /></span>
        <span><strong>{label}</strong><small>{context}</small></span>
        <ArrowRight size={15} aria-hidden="true" />
      </Link></li>
    )}</ul>}
  </Card>;
}

export default function OperationsPage() {
  const { pathname } = useLocation();
  const view = pathname === '/admin/audit' ? 'audit' : pathname === '/admin/inbox' ? 'inbox' : 'dashboard';
  const canSeeBookings = useHasPermission(P.BOOKINGS.GET_ALL);
  const canSeeInvoices = useHasPermission(P.INVOICES.GET_ALL);
  const canOperateDepartures = useHasPermission({ anyOf: ['DEPARTURES_OPERATE', 'TRIP_REPORTS_REVIEW'] });
  const canReconcile = useHasPermission(P.PAYMENT_RECONCILIATION.GET_LIST);
  const canSeeDepartures = useHasPermission(P.TOUR_DEPARTURES.GET_LIST);
  const canSeeChanges = false; // Tạm ẩn tính năng dời lịch trên UI (chuyển sang hướng phát triển mở rộng)
  const departures = canSeeDepartures && view === 'dashboard';

  const priority = (canReconcile || (canSeeChanges && canSeeDepartures) || canOperateDepartures)
    ? <PriorityQueue payments={canReconcile} changes={canSeeChanges && canSeeDepartures} operations={canOperateDepartures} />
    : undefined;

  return <div className="admin-dashboard">
    <AdminPageHeader title={view === 'dashboard' ? 'Tổng quan' : view === 'inbox' ? 'Hộp công việc' : 'Nhật ký quản trị'}
      description={view === 'dashboard' ? 'Theo dõi thu, hoàn tiền và lịch khởi hành.' : view === 'inbox' ? 'Theo dõi cảnh báo chuyến đi, đối soát và đơn cần rà soát.' : 'Truy vết thao tác thay đổi dữ liệu của quản trị viên và nhân viên.'} />
    {view === 'dashboard' ? <>
      {canSeeBookings && canSeeInvoices && <Report />}
      {canSeeBookings && <RecentBookings />}
      {(departures || priority) && <div className="admin-dashboard-lower">
      {priority}
      {departures && <WorkSection title="Khởi hành 7 ngày tới" emptyText="Chưa có lịch khởi hành" allHref="/admin/departures?upcoming=7"
        fetchPage={async () => {
          const result = await getUpcomingDepartures(0);
          if (result.code !== 1000) throw new Error(result.message);
          return { items: result.result.items.slice(0, 4), hasNext: false };
        }}
        renderRow={row => ({
          id: row.id, label: row.tourTitle, departureDate: row.departureDate,
          link: `/admin/tours/${row.tourId}/departures?departureId=${row.id}`,
          detail: formatDatetime(row.departureDate), status: row.capacity != null && row.availableSeats != null
            ? <div className="admin-capacity-score"><span>{Math.max(0, row.capacity - row.availableSeats)} / {row.capacity}</span>
              <Progress size="small" percent={row.capacity > 0 ? Math.max(0, (row.capacity - row.availableSeats) / row.capacity * 100) : 0} showInfo={false} /></div>
            : <Tag>Chưa rõ sức chứa</Tag>,
        })} />}
      </div>}
    </> : view === 'inbox' ? <AdminInbox payment={canReconcile} changes={canSeeChanges && canSeeDepartures} integrity={canSeeBookings} operations={canOperateDepartures} />
      : <Card><OperationsInsightsPanel /></Card>}
  </div>;
}
