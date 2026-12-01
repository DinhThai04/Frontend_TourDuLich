import dayjs from 'dayjs';
import AdminPageHeader from '../Shared/AdminPageHeader';
import AdminLookup from '../Shared/AdminLookup';
import { AdminStatus } from '../Shared/AdminStatus';
import RowActions from '../Shared/RowActions';
import { departureListStatus, departureStatusOptions, guideFilterFor } from './departureListStatus';
import { adminDayKey, formatAdminDatetime } from '../Shared/adminDate';
import type { Dayjs } from 'dayjs';
import { AdminProTable as ProTable } from '@/components/Admin/Shared/AdminTable';
import ScheduleChangesPanel from './ScheduleChangesPanel';
import { useEffect, useRef, useState } from 'react';
import { PlusOutlined, CalendarOutlined, TeamOutlined, EnvironmentOutlined, UserSwitchOutlined, PlayCircleOutlined, ShopOutlined } from '@ant-design/icons';
import { Button, Input, Modal, message, Alert, DatePicker, Progress, Select, Space, Tooltip } from 'antd';
import { type ProColumns } from '@ant-design/pro-components';
import type { ITourDeparture } from '@/types/Tour';
import { ASSIGNMENT_LABELS } from '@/constants/hdvLabels';
import { departureManifest, type GuideScheduleItem } from '@/services/departureManifest';
import { guideServices } from '@/services/guideServices';
import { addTourDeparture, getAllTourDeparture, getDepartureHistoryByTourId, updateTourDeparture, getDepartureCapacity, getAllTours, getTourDepartureById, openTourDeparture } from '@/services/tourServices';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useHasPermission } from '@/config/useHasPermission';
import { ALL_PERMISSIONS } from '@/config/permissions';
import { type DepartureCapacity, type capacityUpdate } from '@/utils/departureCapacity';
import { useApiQuery } from '@/hooks';
import { formatCurrencyVND, isListCapped, TOUR_LIST_CAP } from '@/utils';
import AddTourDeparture from './ModelTourDeparture/AddTourDeparture';
import EditTourDeparture from './ModelTourDeparture/EditTourDeparture';
import DepartureContext from './ModelTourDeparture/DepartureContext';
import DepartureManifest from './ModelTourDeparture/DepartureManifest';
import EditMeetingPoint from './ModelTourDeparture/EditMeetingPoint';
function errorText(error: unknown) {
  const body = error as { response?: { data?: { message?: string } } };
  return body?.response?.data?.message || (error instanceof Error ? error.message : 'Chưa cập nhật được lịch');
}
export default function ManagerTourDeparture() {
  const { tourId: routeTourId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const search = new URLSearchParams(location.search);
  const tourId = Number(routeTourId ?? search.get('tourId')) || null;
  const focusDepartureId = Number(search.get('departureId')) || null;
  const openOperation = search.get('operation') === '1';
  const pickupBookingId = Number(search.get('pickupBookingId')) || undefined;
  const incidentDepartureId = Number(search.get('incidentDepartureId')) || undefined;
  const focusRequestId = Number(search.get('requestId')) || undefined;
  const tourDeparturesPath = routeTourId ? `/admin/tours/${tourId}/departures` : tourId ? `/admin/managerTour/tourDeparture?tourId=${tourId}` : '/admin/departures';
  const [openAdd, setOpenAdd] = useState(false);
  const [formTour, setFormTour] = useState<number>();
  const [tourFilter, setTourFilter] = useState<number>();
  const [compact, setCompact] = useState(() => window.matchMedia('(width < 1280px)').matches);
  const [guideFilter, setGuideFilter] = useState<'missing' | 'declined'>();
  const [codeFilter, setCodeFilter] = useState('');
  useEffect(() => {
    const media = window.matchMedia('(width < 1280px)');
    const sync = () => setCompact(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  const [status, setStatus] = useState<string>();
  const [range, setRange] = useState<[Dayjs | null, Dayjs | null] | null>(() => search.get('upcoming') === '7' ? [dayjs(), dayjs().add(6, 'day')] : null);
  const [selected, setSelected] = useState<DepartureCapacity | null>(null);
  const [manifestDeparture, setManifestDeparture] = useState<ITourDeparture>();
  const canOperate = useHasPermission({ anyOf: ['DEPARTURES_OPERATE', 'TRIP_REPORTS_REVIEW'] });
  const canReadSchedule = useHasPermission({ anyOf: ['DEPARTURES_OPERATE', 'GUIDES_READ'] });
  const canAssignGuide = useHasPermission({ code: 'DEPARTURES_OPERATE' });
  const [assignDeparture, setAssignDeparture] = useState<ITourDeparture>();
  const [assignGuideId, setAssignGuideId] = useState<number | null>(null);
  const [assignReason, setAssignReason] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [meetingDeparture, setMeetingDeparture] = useState<ITourDeparture>();
  const [saving, setSaving] = useState(false);
  /** Later clicks reload the capacity panel; an older response must not overwrite the newer one. */
  const capacityRequest = useRef(0);
  const canSeeBookings = useHasPermission(ALL_PERMISSIONS.BOOKINGS.GET_ALL);
  const canCreate = useHasPermission(ALL_PERMISSIONS.TOUR_DEPARTURES.CREATE);
  const canUpdate = useHasPermission(ALL_PERMISSIONS.TOUR_DEPARTURES.UPDATE);
  const { data = [], error: loadError, loading, refresh } = useApiQuery(
    async () => {
      if (focusDepartureId) {
        const { code, result } = await getTourDepartureById(focusDepartureId);
        if (code !== 1000 || !result || (tourId !== null && Number(result.tourId) !== tourId)) throw new Error('Không tìm thấy lịch của tour này');
        return [result];
      }
      const result = tourId != null ? await getDepartureHistoryByTourId(tourId) : await getAllTourDeparture();
      if (result.code !== 1000) throw new Error(result.message || 'Chưa tải được lịch');
      return result.result;
    },
    { enabled: !focusRequestId, deps: [tourId, focusDepartureId, focusRequestId], onError: (msg) => message.error(msg) },
  );
  const { data: tours = [] } = useApiQuery(
    async () => {
      const result = await getAllTours();
      if (result.code !== 1000) throw new Error(result.message || 'Chưa tải được danh sách tour');
      return result.result;
    },
    { enabled: tourId == null, deps: [tourId], onError: (msg) => message.error(msg) },
  );
  const { data: guideSchedule, error: scheduleError, refresh: refreshGuideSchedule } = useApiQuery(
    async () => {
      const result = await departureManifest.guideSchedule();
      if (result.code !== 1000) throw new Error(result.message || 'Chưa tải được trạng thái vận hành.');
      return result.result ?? [];
    },
    { enabled: canReadSchedule && !focusRequestId, deps: [canReadSchedule, focusRequestId] },
  );
  const { data: guideList = [] } = useApiQuery(
    async () => {
      const result = await guideServices.list();
      if (result.code !== 1000) return [];
      return result.result ?? [];
    },
    { enabled: canAssignGuide && !!assignDeparture, deps: [canAssignGuide, !!assignDeparture] },
  );
  const guideByDeparture = new Map<number, GuideScheduleItem>((guideSchedule ?? []).map(item => [item.departureId, item]));
  async function reload() {
    await Promise.all([refresh(), ...(canReadSchedule ? [refreshGuideSchedule()] : [])]);
  }
  async function create(values: { capacity: number; departureDate: string; returnDate: string }) {
    const selectedTourId = tourId ?? formTour;
    if (!selectedTourId) return false;
    try {
      const result = await addTourDeparture({ ...values, tourId: selectedTourId });
      if (result.code !== 1000) throw new Error('Chưa tạo được lịch');
      setOpenAdd(false); message.success('Đã tạo lịch nháp. Thêm điểm tập trung để mở bán.'); await reload(); return true;
    } catch (error) { message.error(errorText(error)); return false; }
  }
  async function loadCapacity(id: number) {
    const request = ++capacityRequest.current;
    try {
      const result = await getDepartureCapacity(id);
      if (request === capacityRequest.current && result.code === 1000) setSelected(result.result);
    } catch (error) {
      if (request === capacityRequest.current) message.error(errorText(error));
    }
  }
  async function update(values: ReturnType<typeof capacityUpdate>) {
    try {
      const result = await updateTourDeparture(values);
      if (result.code !== 1000) throw new Error('Chưa cập nhật được lịch');
      capacityRequest.current += 1;
      setSelected(null); message.success('Đã cập nhật sức chứa/lịch'); await reload(); return true;
    } catch (error) { message.error(errorText(error), 7); return false; }
  }
  const openedManifest = manifestDeparture ?? (openOperation && canOperate ? data.find(row => Number(row.id) === focusDepartureId) : undefined);
  const filtered = data.filter(row => {
    const date = adminDayKey(row.departureDate);
    const info = guideByDeparture.get(Number(row.id));
    return (!tourFilter || Number(row.tourId) === tourFilter) &&
      (!codeFilter || row.tourCode?.toLocaleLowerCase('vi').includes(codeFilter.toLocaleLowerCase('vi'))) &&
      (!status || departureListStatus(row, info?.phase).label === status) &&
      (!range?.[0] || date >= range[0].format('YYYY-MM-DD')) && (!range?.[1] || date <= range[1].format('YYYY-MM-DD'));
  });
  const byGuideFilter = (row: ITourDeparture) => guideFilterFor(guideByDeparture.get(Number(row.id)));
  const visible = guideFilter && guideSchedule && !scheduleError
    ? filtered.filter(row => byGuideFilter(row) === guideFilter) : filtered;

  function openAssignment(row: ITourDeparture) {
    const current = guideByDeparture.get(Number(row.id));
    setAssignDeparture(row);
    setAssignGuideId(current?.guideId ?? current?.guideAccountId ?? null);
    setAssignReason('');
  }

  function openSales(row: ITourDeparture) {
    Modal.confirm({
      title: 'Mở bán lịch khởi hành?',
      content: 'Lịch cần có ít nhất một điểm tập trung với địa chỉ và giờ có mặt.',
      okText: 'Mở bán',
      onOk: async () => {
        try {
          const response = await openTourDeparture(Number(row.id));
          if (response.code !== 1000) throw new Error(response.message);
          message.success('Đã mở bán lịch khởi hành');
          await reload();
        } catch (error) {
          message.error(errorText(error));
          throw error;
        }
      },
    });
  }

  const columns: ProColumns<ITourDeparture>[] = [
    { key: 'tour', title: tourId ? 'Mã lịch' : 'Tour / mã lịch', render: (_, row) => {
      const info = guideByDeparture.get(Number(row.id));
      const title = tours.find(tour => Number(tour.id) === Number(row.tourId))?.tourTitle || info?.tourName || `Tour #${row.tourId}`;
      return <div className="admin-departure-lines">
        {!tourId && <Tooltip title={title}><strong className="admin-departure-ellipsis">{title}</strong></Tooltip>}
        <span className="admin-departure-code" title={`${row.tourCode} · #${row.id}`}>{row.tourCode} · #{row.id}</span>
      </div>;
    } },
    { key: 'dates', title: 'Khởi hành → Trở về', width: compact ? 150 : 170, render: (_, row) =>
      <div className="admin-departure-times">{formatAdminDatetime(row.departureDate)}<br />{formatAdminDatetime(row.returnDate)}</div> },
    { key: 'capacity', title: 'Đã đặt / Tổng chỗ', width: 130, responsive: ['lg'], render: (_, row) => row.capacity == null ? 'Chưa chốt' : <div className="admin-departure-lines">
      <span>{Math.max(0, row.capacity - row.availableSeats)} / {row.capacity}</span>
      {row.capacity > 0 && <Progress size="small" percent={Math.max(0, Math.min(100, (row.capacity - row.availableSeats) / row.capacity * 100))} showInfo={false} />}
    </div> },
    { key: 'price', title: 'Giá người lớn', width: 120, hideInTable: compact, align: 'right',
      render: (_, row) => row.tourPrice?.adultPrice == null ? '—' : formatCurrencyVND(row.tourPrice.adultPrice) },
    ...(canReadSchedule ? [{
      key: 'guide',
      title: 'HDV',
      width: compact ? 142 : 200,
      render: (_: unknown, row: ITourDeparture) => {
        const info = guideByDeparture.get(Number(row.id));
        const assignedId = info?.guideId ?? info?.guideAccountId;
        if (!assignedId) return guideSchedule && !scheduleError
          ? <AdminStatus tone="warning">Chưa phân công</AdminStatus> : <span>—</span>;
        const assignMeta = ASSIGNMENT_LABELS[info?.assignmentStatus ?? 'ASSIGNED'];
        const name = info?.guideName || `HDV #${assignedId}`;
        return <div className="admin-departure-lines">
          <Tooltip title={name}><span className="admin-departure-ellipsis">{name}</span></Tooltip>
          <AdminStatus tone={assignMeta.tone}>{assignMeta.label}</AdminStatus>
        </div>;
      },
    }] : []),
    { key: 'status', title: 'Trạng thái', width: 160, render: (_, row) => {
      const info = guideByDeparture.get(Number(row.id));
      const meta = departureListStatus(row, info?.phase);
      return <div className="admin-departure-lines">
        <Tooltip title={meta.label}><span className="admin-departure-status"><AdminStatus tone={meta.tone}>{meta.label}</AdminStatus></span></Tooltip>
        {!!info?.openIncidents && <span className="admin-departure-code">Có sự cố ({info.openIncidents})</span>}
      </div>;
    } },
    { key: 'actions', title: 'Thao tác', width: compact ? 121 : 160, align: 'right',
      hideInTable: !(canUpdate || canOperate || canSeeBookings), render: (_, row) => {
        const guide = guideByDeparture.get(Number(row.id));
        const needsGuide = canAssignGuide && guideSchedule && !scheduleError && byGuideFilter(row) && guide?.phase !== 'COMPLETED' && row.operationalStatus !== 'CANCELLED';
        const primary = needsGuide ? { label: 'Gán HDV', accent: true, onClick: () => openAssignment(row) }
          : canOperate ? { label: 'Vận hành', onClick: () => setManifestDeparture(row) } : undefined;
        return <RowActions subject={`lịch #${row.id}`} primary={primary} items={[
          ...(needsGuide && canOperate ? [{ key: 'operations', icon: <PlayCircleOutlined />, label: 'Vận hành', onClick: () => setManifestDeparture(row) }] : []),
          ...(canAssignGuide ? [{ key: 'guide', icon: <UserSwitchOutlined />, label: guide?.guideId || guide?.guideAccountId ? 'Đổi HDV' : 'Gán HDV', onClick: () => openAssignment(row) }] : []),
          ...(canUpdate ? [
            { key: 'capacity', icon: <CalendarOutlined />, label: 'Sức chứa/lịch', onClick: () => void loadCapacity(Number(row.id)) },
            { key: 'meeting', icon: <EnvironmentOutlined />, label: 'Điểm tập trung', onClick: () => setMeetingDeparture(row) },
          ] : []),
          ...(canSeeBookings ? [{ key: 'bookings', icon: <TeamOutlined />, label: 'Xem đặt chỗ của lịch này', onClick: () => navigate(`/admin/managerBooking?departureId=${row.id}`) }] : []),
          ...(canUpdate && row.operationalStatus === 'DRAFT' ? [{ key: 'open', icon: <ShopOutlined />, label: 'Mở bán', onClick: () => openSales(row) }] : []),
        ]} />;
      } },
  ];
  return <>
    {!routeTourId && <AdminPageHeader title={focusDepartureId ? `Lịch khởi hành #${focusDepartureId}` : 'Lịch khởi hành'} description="Theo dõi lịch, sức chứa và điểm tập trung." />}
    {scheduleError && <Alert type="warning" showIcon className="mb-4" message="Chưa tải được trạng thái vận hành và phân công HDV." />}
    {loadError && <Alert type="error" showIcon className="mb-4" message={loadError} />}
    {openedManifest && <DepartureManifest key={openedManifest.id} departure={openedManifest} initialPickupBookingId={pickupBookingId}
      onClose={() => {
        setManifestDeparture(undefined);
        void refreshGuideSchedule();
        if (openOperation) {
          search.delete('operation');
          search.delete('pickupBookingId');
          navigate({ pathname: location.pathname, search: search.toString() }, { replace: true });
        }
      }} />}
    {meetingDeparture && <EditMeetingPoint key={meetingDeparture.id} departure={meetingDeparture} onClose={() => setMeetingDeparture(undefined)} />}
    {(focusDepartureId || focusRequestId) && <Alert showIcon className="!mb-4"
      message={focusRequestId ? `Đang xem yêu cầu dời lịch #${focusRequestId}` : `Đang xem lịch khởi hành #${focusDepartureId}`}
      action={<Button size="small" onClick={() => navigate(tourDeparturesPath)}>{tourId ? 'Xem tất cả lịch và yêu cầu của tour' : 'Quay lại danh sách'}</Button>} />}
    {isListCapped(tours, TOUR_LIST_CAP) && (
      <Alert
        type="warning"
        showIcon
        style={{ marginBottom: 16 }}
        message={`Danh sách chỉ tải ${TOUR_LIST_CAP} tour gần nhất nên tour cũ hơn không chọn được ở đây.`}
      />
    )}
    {!focusRequestId && <ProTable<ITourDeparture> className="admin-departure-table" tableLayout="fixed" size="small"
      filterKey={JSON.stringify([tourFilter, status, range, guideFilter, codeFilter, focusDepartureId])}
      columns={columns} rowKey="id" dataSource={loading || loadError ? [] : visible} loading={loading} search={false}
      headerTitle="Lịch khởi hành và sức chứa" options={{ reload }}
      toolBarRender={() => canCreate ? [
        <Button key="add" type="primary" icon={<PlusOutlined />} onClick={() => { setFormTour(tourFilter); setOpenAdd(true); }}>Thêm lịch</Button>,
      ] : []}
      tableFilters={<>
        <AdminLookup value={focusDepartureId ? String(focusDepartureId) : codeFilter} maxLength={48} placeholder="Mã lịch khởi hành"
          onLookup={value => {
            const id = value.replace(/^#/, '');
            if (/^[1-9][0-9]{0,9}$/.test(id) && Number(id) <= 2147483647) {
              setCodeFilter('');
              navigate(`${tourDeparturesPath}${tourDeparturesPath.includes('?') ? '&' : '?'}departureId=${id}`, { replace: true });
            } else {
              setCodeFilter(value);
              if (focusDepartureId) navigate(tourDeparturesPath, { replace: true });
            }
          }} />
        {!tourId && <Select aria-label="Tour" placeholder="Tất cả tour" showSearch optionFilterProp="label" allowClear
          value={tourFilter} onChange={setTourFilter} options={tours.map(tour => ({ value: Number(tour.id), label: tour.tourTitle }))} />}
        <DatePicker.RangePicker aria-label="Khoảng ngày" format="DD/MM/YYYY" value={range} onChange={setRange} />
        <Select aria-label="Trạng thái" allowClear placeholder="Trạng thái" value={status} onChange={setStatus} options={departureStatusOptions} />
        {canReadSchedule && <div className="admin-departure-quick-filters">
          {([['missing', 'Chưa có HDV'], ['declined', 'HDV từ chối']] as const).map(([key, label]) =>
            <Button key={key} size="small" shape="round" type={guideFilter === key ? 'primary' : 'default'} aria-pressed={guideFilter === key}
              disabled={!guideSchedule || !!scheduleError} onClick={() => setGuideFilter(current => current === key ? undefined : key)}>
              {label} <span className="admin-quick-count">{guideSchedule && !scheduleError ? filtered.filter(row => byGuideFilter(row) === key).length : '–'}</span>
            </Button>)}
        </div>}
      </>}
      pagination={focusDepartureId ? false : { pageSize: 5 }} />}
    <Modal centered
        title="Thêm lịch khởi hành" open={openAdd} onCancel={() => setOpenAdd(false)} closable={!saving} maskClosable={!saving} keyboard={!saving} footer={null} destroyOnHidden width={880}>
      {!tourId && <Select aria-label="Tour bắt buộc" placeholder="Chọn tour để thêm lịch" value={formTour}
        className="mb-4 w-full" showSearch optionFilterProp="label" onChange={setFormTour}
        options={tours.map(tour => ({ value: Number(tour.id), label: tour.tourTitle }))} />}
      {(tourId ?? formTour) && <div className="admin-detail-grid">
        <AddTourDeparture onSubmit={create} onSavingChange={setSaving} />
        <DepartureContext tourId={(tourId ?? formTour)!} />
      </div>}
    </Modal>
    <Modal centered
        title="Quản lý sức chứa/lịch" open={!!selected} onCancel={() => { capacityRequest.current += 1; setSelected(null); }} closable={!saving} maskClosable={!saving} keyboard={!saving} footer={null} destroyOnHidden width={960}>
      {selected && <div className="admin-detail-grid">
        <EditTourDeparture data={selected} onSubmit={update} onReload={() => loadCapacity(selected.id)} onSavingChange={setSaving} />
        {data.filter((departure) => Number(departure.id) === selected.id).map((departure) =>
          <DepartureContext key={departure.id} tourId={departure.tourId} departure={departure} />)}
      </div>}
    </Modal>
    {tourId && !focusDepartureId && <div className={focusRequestId ? undefined : "mt-5"}><ScheduleChangesPanel tourId={tourId} focusRequestId={focusRequestId} incidentDepartureId={incidentDepartureId}
      onChanged={() => { if (!focusRequestId) void reload(); }} /></div>}
    <Modal
      title={assignDeparture ? `Phân công HDV · ${assignDeparture.tourCode || `#${assignDeparture.id}`}` : 'Phân công hướng dẫn viên'}
      open={!!assignDeparture}
      onCancel={() => setAssignDeparture(undefined)}
      footer={[
        <Button key="cancel" onClick={() => setAssignDeparture(undefined)}>Hủy</Button>,
        <Button
          key="save"
          type="primary"
          loading={assigning}
          onClick={async () => {
            if (!assignDeparture) return;
            setAssigning(true);
            try {
              const res = await departureManifest.assign(Number(assignDeparture.id), assignGuideId, false, assignReason.trim() || undefined);
              if (res.code !== 1000) throw new Error(res.message || 'Chưa phân công được hướng dẫn viên.');
              message.success(assignGuideId ? 'Đã phân công hướng dẫn viên.' : 'Đã gỡ phân công hướng dẫn viên.');
              setAssignDeparture(undefined);
              await refreshGuideSchedule();
            } catch (error) {
              message.error(errorText(error));
            } finally {
              setAssigning(false);
            }
          }}
        >
          Lưu
        </Button>,
      ]}
    >
      <Space direction="vertical" className="w-full">
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          placeholder="Chọn hướng dẫn viên (để trống để gỡ)"
          className="w-full"
          value={assignGuideId ?? undefined}
          onChange={value => setAssignGuideId(value ?? null)}
          options={guideList.map(g => ({
            value: g.userId ?? g.id,
            label: `${g.fullName || g.name}${g.guideCode ? ` (${g.guideCode})` : ''}`,
          }))}
        />
        <Input.TextArea
          rows={2}
          maxLength={500}
          placeholder="Lý do phân công / thay đổi (bắt buộc nếu trong vòng 24 giờ trước giờ đi)"
          value={assignReason}
          onChange={event => setAssignReason(event.target.value)}
        />
      </Space>
    </Modal>
  </>;
}
