import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Alert,
  Button,
  Card,
  DatePicker,
  Descriptions,
  Empty,
  Form,
  Input,
  List,
  Modal,
  Progress,
  Select,
  Space,
  Spin,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd';
import {
  ArrowLeftOutlined,
  EnvironmentOutlined,
  PhoneOutlined,
  PlusOutlined,
  QrcodeOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import dayjs, { type Dayjs } from 'dayjs';
import { AdminStatus } from '@/components/Admin/Shared/AdminStatus';
import { formatAdminDatetime } from '@/components/Admin/Shared/adminDate';
import { TripProgress, TripReportPanel } from '@/components/Admin/ManagerTour/ModelTourDeparture/TripWorkflow';
import {
  ASSIGNMENT_LABELS,
  ATTENDANCE_LABELS,
  INCIDENT_SEVERITY_LABELS,
  INCIDENT_STATUS_LABELS,
  PHASE_LABELS,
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
  const [manifest, setManifest] = useState<Manifest>();
  const [report, setReport] = useState<TripReport | null>();
  const [phones, setPhones] = useState<Record<number, string>>({});
  const [incidents, setIncidents] = useState<DepartureIncident[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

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
  const [incidentForm] = Form.useForm<{ severity: IncidentSeverity; category: string; title: string; description: string }>();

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
              if (!signal?.aborted && tourRes.code === 1000) setTourTitle(tourRes.result?.tourTitle);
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
  const canMark = !reportLocked && (phase === 'BOARDING' || phase === 'IN_PROGRESS' || phase === 'AWAITING_CLOSEOUT' || phase === 'OVERDUE_UNCONFIRMED');
  const isOverdue = phase === 'OVERDUE_UNCONFIRMED';

  const scheduledStartMs = departure?.departureDate ? dayjs(departure.departureDate).valueOf() : null;
  const effectiveDepartureMs = actualTime ? actualTime.valueOf() : Date.now();
  const confirmLate = isOverdue || (scheduledStartMs !== null && Number.isFinite(scheduledStartMs) && effectiveDepartureMs >= scheduledStartMs + 15 * 60_000);

  const openConfirmModal = () => {
    setActualTime(dayjs());
    setConfirmReason('');
    setConfirmOpen(true);
  };

  const allPassengers = manifest?.passengers ?? [];
  const boardedCount = allPassengers.filter(hasBoarded).length;
  const returnedCount = allPassengers.filter(p => p.status === 'RETURNED').length;
  const noShowCount = allPassengers.filter(p => p.status === 'NO_SHOW').length;
  const boardingPct = allPassengers.length > 0 ? Math.min(100, Math.round((boardedCount / allPassengers.length) * 100)) : 0;

  const pickupOptions = [...new Set(allPassengers.map(item => item.meetingPointName).filter((v): v is string => !!v))];
  const queryNorm = passengerQuery.trim().toLocaleLowerCase('vi');
  const visiblePassengers = allPassengers.filter(item =>
    (!pickupFilter || pickupFilter === item.meetingPointName)
    && (statusFilter === 'all' || (statusFilter === 'boarded' ? hasBoarded(item) : item.status === statusFilter))
    && (!queryNorm
      || item.name.toLocaleLowerCase('vi').includes(queryNorm)
      || (/^#?[0-9]+$/.test(queryNorm) && String(item.bookingId).includes(queryNorm.replace(/^#/, '')))),
  );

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
        category: values.category?.trim() || undefined,
        title: values.title.trim(),
        description: values.description?.trim() || undefined,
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

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/van-hanh-chuyen/chuyen')}>
          Về danh sách chuyến
        </Button>
        <Space wrap>
          {canMark && (
            <Button
              type="primary"
              icon={<QrcodeOutlined />}
              onClick={() => navigate(`/van-hanh-chuyen/quet-qr/${departureId}`)}
            >
              Quét QR điểm danh
            </Button>
          )}
          <Button icon={<ReloadOutlined />} loading={loading} onClick={() => void loadAll()}>
            Làm mới
          </Button>
        </Space>
      </div>

      {error && <Alert showIcon type="error" message={error} />}
      {loading && !manifest && (
        <Card>
          <Spin />
        </Card>
      )}

      {manifest && (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
          <aside className="space-y-4 lg:sticky lg:top-20">
            <Card>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Typography.Title level={4} className="!mb-0 !text-[#134E48] break-words">
                    {tourTitle || departure?.tourCode || `Lịch khởi hành #${departureId}`}
                  </Typography.Title>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {departure?.tourCode && <Tag className="mr-0">{departure.tourCode}</Tag>}
                    {phaseMeta && <AdminStatus tone={phaseMeta.tone}>{phaseMeta.label}</AdminStatus>}
                    {assignMeta && <AdminStatus tone={assignMeta.tone}>{assignMeta.label}</AdminStatus>}
                  </div>
                </div>

                {departure && (
                  <div className="rounded-lg border border-[#E6EFED] bg-[#F8FAFA] p-3 text-xs text-[#475569]">
                    <div>
                      <span className="text-[#64748B]">Khởi hành:</span>{' '}
                      <strong>{formatAdminDatetime(departure.departureDate)}</strong>
                    </div>
                    <div className="mt-1">
                      <span className="text-[#64748B]">Trở về:</span>{' '}
                      <strong>{formatAdminDatetime(departure.returnDate)}</strong>
                    </div>
                    <div className="mt-1">
                      <span className="text-[#64748B]">Xuất phát thực tế:</span>{' '}
                      <strong>{manifest.actualDepartureAt ? formatAdminDatetime(manifest.actualDepartureAt) : 'Chưa xác nhận'}</strong>
                    </div>
                  </div>
                )}

                <div className="rounded-lg border border-[#E6EFED] bg-white p-3">
                  <div className="flex items-center justify-between text-xs text-[#475569]">
                    <span>Tiến độ lên xe</span>
                    <strong>{boardedCount}/{allPassengers.length}</strong>
                  </div>
                  <Progress percent={boardingPct} size="small" showInfo={false} strokeColor="#1F7A6E" className="!mb-2 !mt-1" />
                  <div className="grid grid-cols-3 gap-1 text-center text-[11px]">
                    <div className="rounded bg-[#F3F8F7] py-1">
                      <div className="font-bold text-[#134E48]">{boardedCount}</div>
                      <div className="text-[#64748B]">Lên xe</div>
                    </div>
                    <div className="rounded bg-[#F3F8F7] py-1">
                      <div className="font-bold text-[#166534]">{returnedCount}</div>
                      <div className="text-[#64748B]">Đã về</div>
                    </div>
                    <div className="rounded bg-[#F3F8F7] py-1">
                      <div className="font-bold text-[#991B1B]">{noShowCount}</div>
                      <div className="text-[#64748B]">Vắng</div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  {(phase === 'BOARDING' || phase === 'OVERDUE_UNCONFIRMED') && !manifest.actualDepartureAt && (
                    <Button type="primary" block onClick={openConfirmModal}>
                      Xác nhận xe đã xuất phát
                    </Button>
                  )}
                  {canMark && (
                    <Button
                      block
                      icon={<QrcodeOutlined />}
                      onClick={() => navigate(`/van-hanh-chuyen/quet-qr/${departureId}`)}
                    >
                      Quét QR điểm danh
                    </Button>
                  )}
                  {phase !== 'COMPLETED' && phase !== 'CANCELLED' && (
                    <Button block icon={<PlusOutlined />} onClick={() => setIncidentModalOpen(true)}>
                      Báo sự cố nhanh
                    </Button>
                  )}
                </div>
              </div>
            </Card>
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

            <Card>
              <Tabs
                activeKey={activeTab}
                onChange={key => setParams({ tab: key })}
                items={[
                  {
                    key: 'tong-quan',
                    label: 'Tổng quan',
                    children: (
                      <div className="space-y-4">
                        <Descriptions
                          bordered
                          size="small"
                          column={{ xs: 1, sm: 1, md: 2, lg: 2, xl: 2, xxl: 2 }}
                          labelStyle={{ width: 160, whiteSpace: 'nowrap', fontWeight: 500 }}
                        >
                          <Descriptions.Item label="Mã lịch">#{departureId}</Descriptions.Item>
                          <Descriptions.Item label="Trạng thái chuyến">
                            {phaseMeta ? <AdminStatus tone={phaseMeta.tone}>{phaseMeta.label}</AdminStatus> : '—'}
                          </Descriptions.Item>
                          <Descriptions.Item label="Khởi hành dự kiến">
                            {departure?.departureDate ? formatAdminDatetime(departure.departureDate) : '—'}
                          </Descriptions.Item>
                          <Descriptions.Item label="Trở về dự kiến">
                            {departure?.returnDate ? formatAdminDatetime(departure.returnDate) : '—'}
                          </Descriptions.Item>
                          <Descriptions.Item label="Xuất phát thực tế">
                            {manifest.actualDepartureAt ? formatAdminDatetime(manifest.actualDepartureAt) : 'Chưa xác nhận'}
                          </Descriptions.Item>
                          <Descriptions.Item label="Hành khách đã lên xe">
                            {boardedCount} / {allPassengers.length}
                          </Descriptions.Item>
                        </Descriptions>

                        {pickupOptions.length > 0 && (
                          <div className="rounded-lg border border-[#E6EFED] bg-[#F8FAFA] p-3.5">
                            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#475569]">
                              Điểm đón khách ({pickupOptions.length})
                            </div>
                            <ul className="m-0 list-none space-y-1.5 p-0 text-sm">
                              {pickupOptions.map(point => {
                                const group = allPassengers.filter(p => p.meetingPointName === point);
                                const boardedInGroup = group.filter(hasBoarded).length;
                                const time = group.find(p => p.pickupTime)?.pickupTime?.slice(0, 5);
                                return (
                                  <li key={point} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-white px-3 py-2 border border-[#E6EFED]">
                                    <span className="font-medium text-[#134E48]">
                                      <EnvironmentOutlined className="mr-1.5" />
                                      {point}{time ? ` · ${time}` : ''}
                                    </span>
                                    <Tag className="mr-0">{boardedInGroup}/{group.length} đã lên xe</Tag>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        )}
                      </div>
                    ),
                  },
                  {
                    key: 'diem-danh',
                    label: `Điểm danh (${allPassengers.length})`,
                    children: (
                      <div className="space-y-3">
                        {manifest.passengerDetailsRestricted && (
                          <Alert
                            showIcon
                            type="info"
                            message="Thông tin chi tiết hành khách và số điện thoại đã được ẩn sau 7 ngày kể từ khi chuyến hoàn thành."
                          />
                        )}

                        <Space wrap className="w-full justify-between">
                          <Space wrap>
                            {([
                              ['all', `Tất cả (${allPassengers.length})`],
                              ['boarded', `Đã lên xe (${boardedCount})`],
                              ['RETURNED', `Đã về (${returnedCount})`],
                              ['NO_SHOW', `Vắng mặt (${noShowCount})`],
                            ] as const).map(([key, label]) => (
                              <Button
                                key={key}
                                size="small"
                                type={statusFilter === key ? 'primary' : 'default'}
                                onClick={() => setStatusFilter(key)}
                              >
                                {label}
                              </Button>
                            ))}
                          </Space>
                          {canMark && (
                            <Button
                              size="small"
                              icon={<QrcodeOutlined />}
                              onClick={() => navigate(`/van-hanh-chuyen/quet-qr/${departureId}`)}
                            >
                              Quét QR
                            </Button>
                          )}
                        </Space>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <Input
                            allowClear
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
                          <Empty
                            image={Empty.PRESENTED_IMAGE_SIMPLE}
                            description="Không có hành khách phù hợp."
                          />
                        ) : (
                          <ul className="m-0 grid list-none gap-2.5 p-0">
                            {visiblePassengers.map(passenger => {
                              const meta = ATTENDANCE_LABELS[passenger.status];
                              const phone = phones[passenger.accountId];
                              const nextQuick: Attendance | null = passenger.status === 'EXPECTED'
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
                                  className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DDE9E6] bg-white px-4 py-3"
                                >
                                  <div className="min-w-0 flex-1 space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <strong className="break-words">{passenger.name}</strong>
                                      <Tag>#{passenger.bookingId}</Tag>
                                      <AdminStatus tone={meta.tone}>{meta.label}</AdminStatus>
                                    </div>
                                    {passenger.meetingPointName && (
                                      <div className="text-xs text-[#64748B] break-words">
                                        <EnvironmentOutlined className="mr-1" />
                                        {passenger.meetingPointName}
                                        {passenger.pickupTime && ` · ${passenger.pickupTime.slice(0, 5)}`}
                                      </div>
                                    )}
                                    {phone && (
                                      <div className="text-xs text-[#475569]">
                                        <PhoneOutlined className="mr-1" />
                                        <a href={`tel:${phone.replace(/[^+0-9]/g, '')}`} className="text-[#134E48]">
                                          {phone}
                                        </a>
                                      </div>
                                    )}
                                    {passenger.note && <div className="text-xs text-[#64748B] break-words">Ghi chú: {passenger.note}</div>}
                                  </div>

                                  {canMark && (
                                    <Space wrap>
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
                                          style={{ minWidth: 148 }}
                                          onChange={val => handleMark(passenger, val)}
                                        />
                                      )}
                                    </Space>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    ),
                  },
                  {
                    key: 'lich-trinh',
                    label: 'Lịch trình',
                    children: (
                      <TripProgress
                        id={departureId}
                        editable={!reportLocked && (phase === 'IN_PROGRESS' || phase === 'AWAITING_CLOSEOUT')}
                      />
                    ),
                  },
                  {
                    key: 'su-co',
                    label: `Sự cố (${incidents.length})`,
                    children: (
                      <div className="space-y-4">
                        <div className="flex justify-end">
                          <Button
                            type="primary"
                            icon={<PlusOutlined />}
                            disabled={phase === 'COMPLETED' || phase === 'CANCELLED'}
                            onClick={() => setIncidentModalOpen(true)}
                          >
                            Báo sự cố
                          </Button>
                        </div>
                        <List
                          dataSource={incidents}
                          rowKey="id"
                          locale={{
                            emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có sự cố nào được ghi nhận." />,
                          }}
                          renderItem={item => {
                            const sevMeta = INCIDENT_SEVERITY_LABELS[item.severity];
                            const stMeta = INCIDENT_STATUS_LABELS[item.status];
                            return (
                              <List.Item>
                                <div className="w-full space-y-1">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <Space wrap>
                                      <strong>{item.title}</strong>
                                      {sevMeta && <AdminStatus tone={sevMeta.tone}>{sevMeta.label}</AdminStatus>}
                                      {stMeta && <AdminStatus tone={stMeta.tone}>{stMeta.label}</AdminStatus>}
                                    </Space>
                                    {item.createdAt && (
                                      <Typography.Text type="secondary" className="text-xs">
                                        {formatAdminDatetime(item.createdAt)}
                                      </Typography.Text>
                                    )}
                                  </div>
                                  {item.description && <p className="mb-1 text-sm text-[#475569]">{item.description}</p>}
                                  {item.resolutionNote && (
                                    <Alert
                                      type="success"
                                      showIcon
                                      message={`Hướng xử lý: ${item.resolutionNote}`}
                                    />
                                  )}
                                </div>
                              </List.Item>
                            );
                          }}
                        />
                      </div>
                    ),
                  },
                  {
                    key: 'bao-cao',
                    label: 'Báo cáo',
                    children: (
                      <TripReportPanel
                        id={departureId}
                        report={report}
                        manifest={manifest}
                        isAdmin={false}
                        onReport={setReport}
                      />
                    ),
                  },
                ]}
              />
            </Card>
          </div>
        </div>
      )}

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
                () => departureManifest.confirm(departureId, actualTime?.format('YYYY-MM-DDTHH:mm:ss'), confirmReason.trim() || undefined),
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
        <Form form={incidentForm} layout="vertical" initialValues={{ severity: 'MEDIUM', category: 'Vận hành' }}>
          <Form.Item name="severity" label="Mức độ" rules={[{ required: true, message: 'Chọn mức độ sự cố' }]}>
            <Select
              options={Object.entries(INCIDENT_SEVERITY_LABELS).map(([value, meta]) => ({
                value,
                label: meta.label,
              }))}
            />
          </Form.Item>
          <Form.Item name="category" label="Phân loại">
            <Select
              options={[
                { value: 'Vận hành', label: 'Vận hành / Phương tiện' },
                { value: 'Y tế', label: 'Sức khỏe / Y tế' },
                { value: 'Thời tiết', label: 'Thời tiết / Lịch trình' },
                { value: 'Khách hàng', label: 'Hành khách' },
                { value: 'Khác', label: 'Khác' },
              ]}
            />
          </Form.Item>
          <Form.Item name="title" label="Tiêu đề sự cố" rules={[{ required: true, whitespace: true, message: 'Nhập tiêu đề sự cố' }]}>
            <Input maxLength={200} placeholder="Ví dụ: Xe gặp sự cố lốp trên cao tốc" />
          </Form.Item>
          <Form.Item name="description" label="Mô tả chi tiết">
            <Input.TextArea rows={3} maxLength={1000} placeholder="Mô tả tình huống, vị trí hiện tại và hỗ trợ cần thiết..." />
          </Form.Item>
        </Form>
      </Modal>
    </section>
  );
}
