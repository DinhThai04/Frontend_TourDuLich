import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Alert,
  Button,
  Card,
  DatePicker,
  Descriptions,
  Drawer,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd';
import { DeleteOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import dayjs, { type Dayjs } from 'dayjs';
import AdminPageHeader from '@/components/Admin/Shared/AdminPageHeader';
import { AdminTable } from '@/components/Admin/Shared/AdminTable';
import { AdminStatus } from '@/components/Admin/Shared/AdminStatus';
import RowActions from '@/components/Admin/Shared/RowActions';
import { formatAdminDatetime } from '@/components/Admin/Shared/adminDate';
import {
  ASSIGNMENT_LABELS,
  GUIDE_AVAILABILITY_LABELS,
  LICENSE_TYPE_LABELS,
  PHASE_LABELS,
  type GuideAvailabilityStatus,
  type LicenseType,
} from '@/constants/hdvLabels';
import { DEPARTURES_OPERATE, GUIDES_MANAGE } from '@/config/access';
import { useHasPermission } from '@/config/useHasPermission';
import { useApiQuery } from '@/hooks';
import {
  departureManifest,
  type GuideScheduleItem,
  type GuideStatsItem,
} from '@/services/departureManifest';
import {
  guideServices,
  type CreateGuidePayload,
  type TourGuideProfile,
  type UpdateGuidePayload,
} from '@/services/guideServices';
import { errorMessage } from '@/utils/errors';

type GuidesTab = 'dieu-phoi' | 'danh-sach';

const LANGUAGE_OPTIONS = ['Tiếng Việt', 'Tiếng Anh', 'Tiếng Trung', 'Tiếng Nhật', 'Tiếng Hàn', 'Tiếng Pháp'];

function parseLanguages(profile?: TourGuideProfile | null): string[] {
  if (!profile) return [];
  if (Array.isArray(profile.languages) && profile.languages.length) return profile.languages;
  if (profile.languagesJson) {
    try {
      const parsed = JSON.parse(profile.languagesJson);
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch {
      // Bỏ qua JSON không hợp lệ
    }
  }
  return [];
}

function isRealTourGuide(profile: TourGuideProfile): boolean {
  const email = (profile.email || '').trim().toLowerCase();
  const username = (profile.username || '').trim().toLowerCase();
  const hasGuideCode = Boolean(profile.guideCode?.trim());
  const hasGuideProfile = Boolean(
    hasGuideCode ||
    profile.licenseNo?.trim() ||
    profile.licenseType ||
    profile.specialties?.trim() ||
    parseLanguages(profile).length > 0,
  );
  if (!hasGuideProfile && (email === 'admin@example.com' || username === 'admin')) {
    return false;
  }
  const meta = profile as TourGuideProfile & { role?: string; roleName?: string };
  const roleName = String(meta.role || meta.roleName || '').trim().toLowerCase();
  if (!hasGuideCode && !hasGuideProfile && (roleName === 'admin' || roleName === 'super_admin' || roleName === 'sgu_super_admin')) {
    return false;
  }
  return true;
}

export default function GuideManagementPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const activeTab: GuidesTab = params.get('tab') === 'danh-sach' ? 'danh-sach' : 'dieu-phoi';
  const canManage = useHasPermission(GUIDES_MANAGE);
  const canOperate = useHasPermission(DEPARTURES_OPERATE);

  const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().startOf('day'), dayjs().add(14, 'day').endOf('day')]);
  const [guideQuery, setGuideQuery] = useState('');
  const [languageFilter, setLanguageFilter] = useState<string>();
  const [statusFilter, setStatusFilter] = useState<GuideAvailabilityStatus>();

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm] = Form.useForm<CreateGuidePayload & { licenseExpiryDay?: Dayjs }>();
  const [saving, setSaving] = useState(false);

  const [selectedGuide, setSelectedGuide] = useState<TourGuideProfile | null>(null);
  const [editForm] = Form.useForm<UpdateGuidePayload & { licenseExpiryDay?: Dayjs }>();
  const [unavailForm] = Form.useForm<{ range: [Dayjs, Dayjs]; reason: string }>();

  const [assignTarget, setAssignTarget] = useState<GuideScheduleItem | null>(null);
  const [assignGuideId, setAssignGuideId] = useState<number | null>(null);
  const [assignReason, setAssignReason] = useState('');

  const fromIso = range[0].format('YYYY-MM-DD');
  const toIso = range[1].format('YYYY-MM-DD');

  const scheduleQuery = useApiQuery(async () => {
    const response = await departureManifest.guideSchedule(fromIso, toIso);
    if (response.code !== 1000) throw new Error(response.message || 'Chưa tải được lịch điều phối HDV.');
    return response.result ?? [];
  }, { enabled: activeTab === 'dieu-phoi', deps: [activeTab, fromIso, toIso] });

  const statsQuery = useApiQuery(async () => {
    const response = await departureManifest.guideStats(fromIso, toIso);
    if (response.code !== 1000) throw new Error(response.message || 'Chưa tải được thống kê HDV.');
    return response.result ?? [];
  }, { enabled: activeTab === 'dieu-phoi', deps: [activeTab, fromIso, toIso] });

  const guidesQuery = useApiQuery(async () => {
    const response = await guideServices.list({
      query: guideQuery.trim() || undefined,
      language: languageFilter,
      status: statusFilter,
    });
    if (response.code !== 1000) throw new Error(response.message || 'Chưa tải được danh sách hướng dẫn viên.');
    return (response.result ?? []).filter(isRealTourGuide);
  }, { deps: [guideQuery, languageFilter, statusFilter] });

  const unavailQuery = useApiQuery(async () => {
    if (!selectedGuide) return [];
    const response = await guideServices.listUserUnavailability(selectedGuide.userId ?? selectedGuide.id);
    if (response.code !== 1000) throw new Error(response.message || 'Chưa tải được lịch nghỉ.');
    return response.result ?? [];
  }, { enabled: !!selectedGuide, deps: [selectedGuide?.id] });

  const openGuideDrawer = (guide: TourGuideProfile) => {
    setSelectedGuide(guide);
    editForm.setFieldsValue({
      fullName: guide.fullName || guide.name,
      licenseNo: guide.licenseNo,
      licenseType: guide.licenseType,
      licenseExpiryDay: guide.licenseExpiry ? dayjs(guide.licenseExpiry) : undefined,
      languages: parseLanguages(guide),
      specialties: guide.specialties,
      publicPhone: guide.publicPhone,
      emergencyContact: guide.emergencyContact,
      availabilityStatus: guide.availabilityStatus,
      notes: guide.notes,
    });
  };

  const handleCreateGuide = async () => {
    try {
      const values = await createForm.validateFields();
      setSaving(true);
      const response = await guideServices.create({
        username: values.username.trim(),
        email: values.email.trim(),
        password: values.password,
        fullName: values.fullName.trim(),
        licenseNo: values.licenseNo?.trim() || undefined,
        licenseType: values.licenseType,
        licenseExpiry: values.licenseExpiryDay ? values.licenseExpiryDay.format('YYYY-MM-DD') : undefined,
        languages: values.languages ?? [],
        specialties: values.specialties?.trim() || undefined,
        publicPhone: values.publicPhone?.trim() || undefined,
        emergencyContact: values.emergencyContact?.trim() || undefined,
        notes: values.notes?.trim() || undefined,
      });
      if (response.code !== 1000) throw new Error(response.message || 'Chưa tạo được hướng dẫn viên.');
      message.success('Đã tạo tài khoản và hồ sơ hướng dẫn viên.');
      createForm.resetFields();
      setCreateOpen(false);
      await guidesQuery.refresh();
    } catch (failure) {
      if (failure && typeof failure === 'object' && 'errorFields' in failure) return;
      message.error(errorMessage(failure, 'Chưa tạo được hướng dẫn viên.'));
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateGuide = async () => {
    if (!selectedGuide) return;
    try {
      const values = await editForm.validateFields();
      setSaving(true);
      const targetId = selectedGuide.userId ?? selectedGuide.id;
      const response = await guideServices.update(targetId, {
        fullName: values.fullName?.trim(),
        licenseNo: values.licenseNo?.trim() || undefined,
        licenseType: values.licenseType,
        licenseExpiry: values.licenseExpiryDay ? values.licenseExpiryDay.format('YYYY-MM-DD') : undefined,
        languages: values.languages ?? [],
        specialties: values.specialties?.trim() || undefined,
        publicPhone: values.publicPhone?.trim() || undefined,
        emergencyContact: values.emergencyContact?.trim() || undefined,
        notes: values.notes?.trim() || undefined,
      });
      if (response.code !== 1000) throw new Error(response.message || 'Chưa cập nhật được hồ sơ.');
      message.success('Đã cập nhật hồ sơ hướng dẫn viên.');
      setSelectedGuide(response.result ?? selectedGuide);
      await guidesQuery.refresh();
    } catch (failure) {
      if (failure && typeof failure === 'object' && 'errorFields' in failure) return;
      message.error(errorMessage(failure, 'Chưa cập nhật được hồ sơ.'));
    } finally {
      setSaving(false);
    }
  };

  const handleChangeGuideStatus = async (guide: TourGuideProfile, nextStatus: GuideAvailabilityStatus) => {
    setSaving(true);
    try {
      const response = await guideServices.updateStatus(guide.userId ?? guide.id, nextStatus);
      if (response.code !== 1000) throw new Error(response.message || 'Chưa cập nhật trạng thái.');
      message.success('Đã cập nhật trạng thái sẵn sàng của hướng dẫn viên.');
      await guidesQuery.refresh();
    } catch (failure) {
      message.error(errorMessage(failure, 'Chưa cập nhật trạng thái.'));
    } finally {
      setSaving(false);
    }
  };

  const handleAddUnavailability = async () => {
    if (!selectedGuide) return;
    try {
      const values = await unavailForm.validateFields();
      setSaving(true);
      const [start, end] = values.range;
      const response = await guideServices.createUserUnavailability(selectedGuide.userId ?? selectedGuide.id, {
        startAt: start.format('YYYY-MM-DDTHH:mm:ss'),
        endAt: end.format('YYYY-MM-DDTHH:mm:ss'),
        reason: values.reason.trim(),
      });
      if (response.code !== 1000) throw new Error(response.message || 'Chưa thêm được lịch nghỉ.');
      message.success('Đã thêm lịch nghỉ cho hướng dẫn viên.');
      unavailForm.resetFields();
      await unavailQuery.refresh();
    } catch (failure) {
      if (failure && typeof failure === 'object' && 'errorFields' in failure) return;
      message.error(errorMessage(failure, 'Chưa thêm được lịch nghỉ.'));
    } finally {
      setSaving(false);
    }
  };

  const handleAssignSubmit = async () => {
    if (!assignTarget) return;
    setSaving(true);
    try {
      const response = await departureManifest.assign(
        assignTarget.departureId,
        assignGuideId,
        false,
        assignReason.trim() || undefined,
      );
      if (response.code !== 1000) throw new Error(response.message || 'Chưa cập nhật phân công HDV.');
      message.success(assignGuideId ? 'Đã phân công hướng dẫn viên.' : 'Đã gỡ phân công hướng dẫn viên.');
      setAssignTarget(null);
      setAssignGuideId(null);
      setAssignReason('');
      await Promise.all([scheduleQuery.refresh(), statsQuery.refresh()]);
    } catch (failure) {
      message.error(errorMessage(failure, 'Chưa cập nhật phân công HDV.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-page space-y-4">
      <AdminPageHeader
        title="Quản lý Hướng dẫn viên"
        description="Điều phối lịch phân công, theo dõi trạng thái nhận chuyến và quản lý hồ sơ thẻ hành nghề."
        actions={
          canManage ? (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>
              Thêm hướng dẫn viên
            </Button>
          ) : undefined
        }
      />

      <Card styles={{ body: { paddingTop: 8 } }}>
        <Tabs
          activeKey={activeTab}
          onChange={key => setParams({ tab: key })}
          items={[
            {
              key: 'dieu-phoi',
              label: 'Điều phối',
              children: (
                <div className="space-y-4">
                  <Space wrap>
                    <DatePicker.RangePicker
                      aria-label="Khoảng ngày điều phối"
                      format="DD/MM/YYYY"
                      value={range}
                      onChange={values => {
                        if (values?.[0] && values?.[1]) {
                          setRange([values[0], values[1]]);
                        }
                      }}
                    />
                    <Button
                      icon={<ReloadOutlined />}
                      loading={scheduleQuery.loading || statsQuery.loading}
                      onClick={() => {
                        void scheduleQuery.refresh();
                        void statsQuery.refresh();
                      }}
                    >
                      Làm mới
                    </Button>
                  </Space>

                  {scheduleQuery.error && <Alert showIcon type="error" message={scheduleQuery.error} />}

                  <AdminTable<GuideScheduleItem>
                    rowKey="departureId"
                    loading={scheduleQuery.loading}
                    dataSource={scheduleQuery.data ?? []}
                    pageScope="admin-guides-schedule"
                    locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có lịch khởi hành trong khoảng thời gian này." /> }}
                    columns={[
                      {
                        title: 'Tour / Mã lịch',
                        render: (_, row) => (
                          <div>
                            <strong>{row.tourName || `Lịch #${row.departureId}`}</strong>
                            <div className="text-xs text-[#64748B]">{row.tourCode} · #{row.departureId}</div>
                          </div>
                        ),
                      },
                      {
                        title: 'Khởi hành → Trở về',
                        width: 170,
                        onCell: () => ({ style: { whiteSpace: 'nowrap' } }),
                        render: (_, row) => (
                          <div className="whitespace-nowrap">
                            <div>{row.startAt ? formatAdminDatetime(row.startAt) : '—'}</div>
                            <div className="text-xs text-[#64748B]">{row.endAt ? formatAdminDatetime(row.endAt) : '—'}</div>
                          </div>
                        ),
                      },
                      {
                        title: 'Trạng thái chuyến',
                        width: 150,
                        render: (_, row) => {
                          const meta = row.phase ? PHASE_LABELS[row.phase] : undefined;
                          return meta ? <AdminStatus tone={meta.tone}>{meta.label}</AdminStatus> : '—';
                        },
                      },
                      {
                        title: 'Hướng dẫn viên',
                        render: (_, row) => {
                          const assignedId = row.guideId ?? row.guideAccountId;
                          if (!assignedId) {
                            return <AdminStatus tone="warning">Chưa phân công</AdminStatus>;
                          }
                          const assignMeta = row.assignmentStatus ? ASSIGNMENT_LABELS[row.assignmentStatus] : undefined;
                          return (
                            <div className="flex flex-col gap-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <strong>{row.guideName || `HDV #${assignedId}`}</strong>
                                {row.guideCode && <Tag className="!m-0">{row.guideCode}</Tag>}
                              </div>
                              {assignMeta && <div><AdminStatus tone={assignMeta.tone}>{assignMeta.label}</AdminStatus></div>}
                            </div>
                          );
                        },
                      },
                      {
                        title: 'Hành khách',
                        width: 105,
                        align: 'right',
                        onCell: () => ({ style: { whiteSpace: 'nowrap' } }),
                        render: (_, row) => (
                          row.totalPassengers != null ? `${row.totalPassengers}${row.capacity ? ` / ${row.capacity}` : ''}` : '—'
                        ),
                      },
                      {
                        title: 'Thao tác',
                        width: 132,
                        className: 'admin-table-actions-cell',
                        onCell: () => ({ style: { minWidth: 120, whiteSpace: 'nowrap' } }),
                        render: (_, row) => {
                          const assignedId = row.guideId ?? row.guideAccountId ?? null;
                          return (
                            <RowActions
                              subject={`lịch #${row.departureId}`}
                              href={row.tourId ? `/admin/tours/${row.tourId}/departures?departureId=${row.departureId}&operation=1` : undefined}
                              items={[
                                ...(canOperate
                                  ? [{
                                      key: 'assign',
                                      label: assignedId ? 'Đổi hướng dẫn viên' : 'Phân công hướng dẫn viên',
                                      onClick: () => {
                                        setAssignTarget(row);
                                        setAssignGuideId(assignedId);
                                        setAssignReason('');
                                      },
                                    }]
                                  : []),
                                ...(row.tourId
                                  ? [{
                                      key: 'open-manifest',
                                      label: 'Mở vận hành chuyến',
                                      onClick: () => navigate(`/admin/tours/${row.tourId}/departures?departureId=${row.departureId}&operation=1`),
                                    }]
                                  : []),
                              ]}
                            />
                          );
                        },
                      },
                    ]}
                  />

                  <Typography.Title level={5} className="!mb-2 !mt-4 !text-[#134E48]">
                    Thống kê khối lượng hướng dẫn viên
                  </Typography.Title>
                  {statsQuery.error && <Alert showIcon type="warning" message={statsQuery.error} />}
                  <AdminTable<GuideStatsItem>
                    rowKey={row => String(row.guideId ?? row.guideAccountId ?? 0)}
                    size="small"
                    loading={statsQuery.loading}
                    dataSource={statsQuery.data ?? []}
                    pageScope="admin-guides-stats"
                    locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu thống kê trong giai đoạn này." /> }}
                    columns={[
                      {
                        title: 'Hướng dẫn viên',
                        render: (_, row) => {
                          const gid = row.guideId ?? row.guideAccountId;
                          return (
                            <Space>
                              <strong>{row.guideName || `HDV #${gid}`}</strong>
                              {row.guideCode && <Tag>{row.guideCode}</Tag>}
                            </Space>
                          );
                        },
                      },
                      {
                        title: 'Tổng chuyến',
                        align: 'right',
                        render: (_, row) => row.totalAssigned ?? row.totalTrips ?? 0,
                      },
                      {
                        title: 'Đã nhận',
                        align: 'right',
                        render: (_, row) => row.acknowledgedCount ?? 0,
                      },
                      {
                        title: 'Đã hoàn thành',
                        align: 'right',
                        render: (_, row) => row.completedCount ?? row.completedTrips ?? 0,
                      },
                      {
                        title: 'Báo cáo đã nộp',
                        align: 'right',
                        render: (_, row) => (
                          row.reportSubmittedCount != null
                            ? row.reportSubmittedCount
                            : row.onTimeReportRate != null
                              ? `${Math.round(row.onTimeReportRate * 100)}%`
                              : '—'
                        ),
                      },
                      { title: 'Sự cố', dataIndex: 'incidentCount', align: 'right', render: v => v ?? 0 },
                    ]}
                  />
                </div>
              ),
            },
            {
              key: 'danh-sach',
              label: 'Danh sách HDV',
              children: (
                <div className="space-y-4">
                  <Space wrap>
                    <Input.Search
                      allowClear
                      placeholder="Tìm tên, email, mã HDV..."
                      style={{ width: 240 }}
                      value={guideQuery}
                      onChange={event => setGuideQuery(event.target.value)}
                      onSearch={val => setGuideQuery(val)}
                    />
                    <Select
                      allowClear
                      placeholder="Ngoại ngữ"
                      style={{ width: 160 }}
                      value={languageFilter}
                      onChange={setLanguageFilter}
                      options={LANGUAGE_OPTIONS.map(lang => ({ value: lang, label: lang }))}
                    />
                    <Select
                      allowClear
                      placeholder="Trạng thái"
                      style={{ width: 170 }}
                      value={statusFilter}
                      onChange={setStatusFilter}
                      options={Object.entries(GUIDE_AVAILABILITY_LABELS).map(([value, meta]) => ({
                        value,
                        label: meta.label,
                      }))}
                    />
                    <Button icon={<ReloadOutlined />} loading={guidesQuery.loading} onClick={() => void guidesQuery.refresh()}>
                      Làm mới
                    </Button>
                  </Space>

                  {guidesQuery.error && <Alert showIcon type="error" message={guidesQuery.error} />}

                  <AdminTable<TourGuideProfile>
                    rowKey="id"
                    loading={guidesQuery.loading}
                    dataSource={guidesQuery.data ?? []}
                    pageScope="admin-guides-list"
                    locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có hướng dẫn viên phù hợp." /> }}
                    columns={[
                      {
                        title: 'Mã / Hướng dẫn viên',
                        render: (_, row) => (
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <strong>{row.fullName || row.name || row.username}</strong>
                              {row.guideCode && <Tag className="!m-0">{row.guideCode}</Tag>}
                            </div>
                            <div className="mt-0.5 text-xs text-[#64748B]">{row.email || '—'}</div>
                          </div>
                        ),
                      },
                      {
                        title: 'Thẻ hành nghề',
                        render: (_, row) => (
                          <div className="text-xs">
                            <div>{row.licenseNo || 'Chưa cập nhật'}</div>
                            <div className="text-[#64748B]">
                              {row.licenseType ? LICENSE_TYPE_LABELS[row.licenseType] : '—'}
                              {row.licenseExpiry ? ` · Hạn ${formatAdminDatetime(row.licenseExpiry)}` : ''}
                            </div>
                          </div>
                        ),
                      },
                      {
                        title: 'Ngoại ngữ',
                        render: (_, row) => {
                          const langs = parseLanguages(row);
                          return langs.length ? langs.map(l => <Tag key={l}>{l}</Tag>) : '—';
                        },
                      },
                      {
                        title: 'Trạng thái',
                        render: (_, row) => {
                          const status = row.availabilityStatus ?? 'ACTIVE';
                          const meta = GUIDE_AVAILABILITY_LABELS[status];
                          return <AdminStatus tone={meta.tone}>{meta.label}</AdminStatus>;
                        },
                      },
                      {
                        title: 'Thao tác',
                        width: 132,
                        className: 'admin-table-actions-cell',
                        onCell: () => ({ style: { minWidth: 120, whiteSpace: 'nowrap' } }),
                        render: (_, row) => (
                          <RowActions
                            subject={row.fullName || row.name || `HDV #${row.id}`}
                            onDetails={() => openGuideDrawer(row)}
                            items={
                              canManage
                                ? [
                                    {
                                      key: 'active',
                                      label: 'Đặt Sẵn sàng',
                                      disabled: row.availabilityStatus === 'ACTIVE',
                                      onClick: () => void handleChangeGuideStatus(row, 'ACTIVE'),
                                    },
                                    {
                                      key: 'leave',
                                      label: 'Đặt Đang nghỉ phép',
                                      disabled: row.availabilityStatus === 'ON_LEAVE',
                                      onClick: () => void handleChangeGuideStatus(row, 'ON_LEAVE'),
                                    },
                                    {
                                      key: 'inactive',
                                      label: 'Ngưng hoạt động',
                                      danger: true,
                                      disabled: row.availabilityStatus === 'INACTIVE',
                                      onClick: () => void handleChangeGuideStatus(row, 'INACTIVE'),
                                    },
                                  ]
                                : []
                            }
                          />
                        ),
                      },
                    ]}
                  />
                </div>
              ),
            },
          ]}
        />
      </Card>

      <Modal
        title="Thêm hướng dẫn viên mới"
        open={createOpen}
        width={640}
        onCancel={() => setCreateOpen(false)}
        footer={[
          <Button key="cancel" onClick={() => setCreateOpen(false)}>Hủy</Button>,
          <Button key="save" type="primary" loading={saving} onClick={() => void handleCreateGuide()}>
            Lưu
          </Button>,
        ]}
      >
        <Form form={createForm} layout="vertical" initialValues={{ licenseType: 'NOI_DIA' as LicenseType }}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Form.Item name="fullName" label="Họ và tên" rules={[{ required: true, whitespace: true, message: 'Nhập họ tên' }]}>
              <Input maxLength={120} />
            </Form.Item>
            <Form.Item name="username" label="Tên đăng nhập" rules={[{ required: true, whitespace: true, message: 'Nhập tên đăng nhập' }]}>
              <Input maxLength={60} />
            </Form.Item>
            <Form.Item name="email" label="Email" rules={[{ required: true, type: 'email', message: 'Nhập email hợp lệ' }]}>
              <Input maxLength={120} />
            </Form.Item>
            <Form.Item name="password" label="Mật khẩu tạm (bắt buộc đổi lần đầu)" rules={[{ required: true, min: 6, message: 'Tối thiểu 6 ký tự' }]}>
              <Input.Password />
            </Form.Item>
            <Form.Item name="licenseNo" label="Số thẻ HDV">
              <Input maxLength={60} />
            </Form.Item>
            <Form.Item name="licenseType" label="Loại thẻ">
              <Select
                options={Object.entries(LICENSE_TYPE_LABELS).map(([value, label]) => ({ value, label }))}
              />
            </Form.Item>
            <Form.Item name="licenseExpiryDay" label="Ngày hết hạn thẻ">
              <DatePicker format="DD/MM/YYYY" className="w-full" />
            </Form.Item>
            <Form.Item name="publicPhone" label="Số điện thoại công khai">
              <Input maxLength={20} />
            </Form.Item>
          </div>
          <Form.Item name="languages" label="Ngoại ngữ">
            <Select mode="tags" options={LANGUAGE_OPTIONS.map(l => ({ value: l, label: l }))} />
          </Form.Item>
          <Form.Item name="specialties" label="Chuyên tuyến">
            <Input maxLength={255} />
          </Form.Item>
          <Form.Item name="emergencyContact" label="Liên hệ khẩn cấp">
            <Input maxLength={120} />
          </Form.Item>
          <Form.Item name="notes" label="Ghi chú nội bộ">
            <Input.TextArea rows={2} maxLength={500} />
          </Form.Item>
        </Form>
      </Modal>

      <Drawer
        title={selectedGuide ? `Hồ sơ HDV · ${selectedGuide.fullName || selectedGuide.name}` : 'Hồ sơ hướng dẫn viên'}
        open={!!selectedGuide}
        width={640}
        onClose={() => setSelectedGuide(null)}
        extra={
          canManage && selectedGuide ? (
            <Button type="primary" loading={saving} onClick={() => void handleUpdateGuide()}>
              Lưu hồ sơ
            </Button>
          ) : undefined
        }
      >
        {selectedGuide && (
          <div className="space-y-5">
            <Descriptions bordered size="small" column={2}>
              <Descriptions.Item label="Mã HDV">{selectedGuide.guideCode || `#${selectedGuide.id}`}</Descriptions.Item>
              <Descriptions.Item label="Email">{selectedGuide.email || '—'}</Descriptions.Item>
            </Descriptions>

            <Form form={editForm} layout="vertical" disabled={!canManage}>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Form.Item name="fullName" label="Họ và tên" rules={[{ required: true, whitespace: true }]}>
                  <Input maxLength={120} />
                </Form.Item>
                <Form.Item name="publicPhone" label="SĐT công khai">
                  <Input maxLength={20} />
                </Form.Item>
                <Form.Item name="licenseNo" label="Số thẻ HDV">
                  <Input maxLength={60} />
                </Form.Item>
                <Form.Item name="licenseType" label="Loại thẻ">
                  <Select options={Object.entries(LICENSE_TYPE_LABELS).map(([value, label]) => ({ value, label }))} />
                </Form.Item>
                <Form.Item name="licenseExpiryDay" label="Hạn thẻ">
                  <DatePicker format="DD/MM/YYYY" className="w-full" />
                </Form.Item>
                <Form.Item name="emergencyContact" label="Liên hệ khẩn cấp">
                  <Input maxLength={120} />
                </Form.Item>
              </div>
              <Form.Item name="languages" label="Ngoại ngữ">
                <Select mode="tags" options={LANGUAGE_OPTIONS.map(l => ({ value: l, label: l }))} />
              </Form.Item>
              <Form.Item name="specialties" label="Chuyên tuyến">
                <Input maxLength={255} />
              </Form.Item>
              <Form.Item name="notes" label="Ghi chú nội bộ">
                <Input.TextArea rows={2} maxLength={500} />
              </Form.Item>
            </Form>

            <Card size="small" title="Lịch nghỉ phép / Không sẵn sàng">
              {canManage && (
                <Form form={unavailForm} layout="vertical" className="mb-4" onFinish={() => void handleAddUnavailability()}>
                  <Form.Item name="range" label="Khoảng thời gian" rules={[{ required: true, message: 'Chọn thời gian' }]}>
                    <DatePicker.RangePicker showTime format="DD/MM/YYYY HH:mm" className="w-full" />
                  </Form.Item>
                  <Form.Item name="reason" label="Lý do" rules={[{ required: true, whitespace: true, message: 'Nhập lý do' }]}>
                    <Input maxLength={500} />
                  </Form.Item>
                  <Button htmlType="submit" loading={saving} icon={<PlusOutlined />}>
                    Thêm lịch nghỉ
                  </Button>
                </Form>
              )}

              {(unavailQuery.data ?? []).length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có lịch nghỉ." />
              ) : (
                <ul className="m-0 list-none divide-y divide-[#E2E8F0] p-0">
                  {(unavailQuery.data ?? []).map(item => (
                    <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                      <div>
                        <div className="text-sm font-medium">
                          {formatAdminDatetime(item.startAt)} → {formatAdminDatetime(item.endAt)}
                        </div>
                        {item.reason && <div className="text-xs text-[#64748B]">{item.reason}</div>}
                      </div>
                      {canManage && (
                        <Popconfirm
                          title="Xóa lịch nghỉ này?"
                          okText="Xác nhận"
                          cancelText="Hủy"
                          onConfirm={async () => {
                            try {
                              await guideServices.deleteUserUnavailability(selectedGuide.userId ?? selectedGuide.id, item.id);
                              message.success('Đã xóa lịch nghỉ.');
                              await unavailQuery.refresh();
                            } catch (failure) {
                              message.error(errorMessage(failure, 'Chưa xóa được lịch nghỉ.'));
                            }
                          }}
                        >
                          <Button type="text" danger size="small" icon={<DeleteOutlined />} />
                        </Popconfirm>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        )}
      </Drawer>

      <Modal
        title={assignTarget ? `Phân công HDV · Lịch #${assignTarget.departureId}` : 'Phân công hướng dẫn viên'}
        open={!!assignTarget}
        onCancel={() => setAssignTarget(null)}
        footer={[
          <Button key="cancel" onClick={() => setAssignTarget(null)}>Hủy</Button>,
          <Button key="save" type="primary" loading={saving} onClick={() => void handleAssignSubmit()}>
            Lưu
          </Button>,
        ]}
      >
        <Space direction="vertical" className="w-full">
          <Typography.Text>
            Chọn hướng dẫn viên phụ trách (để trống để gỡ phân công).
          </Typography.Text>
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="Chọn hướng dẫn viên"
            className="w-full"
            value={assignGuideId ?? undefined}
            onChange={val => setAssignGuideId(val ?? null)}
            options={(guidesQuery.data ?? []).map(g => ({
              value: g.userId ?? g.id,
              label: `${g.fullName || g.name}${g.guideCode ? ` (${g.guideCode})` : ''}${g.email ? ` · ${g.email}` : ''}`,
            }))}
          />
          <Input.TextArea
            rows={2}
            maxLength={500}
            placeholder="Lý do phân công / thay đổi (bắt buộc nếu đổi trong vòng 24 giờ trước giờ khởi hành)"
            value={assignReason}
            onChange={event => setAssignReason(event.target.value)}
          />
        </Space>
      </Modal>
    </div>
  );
}
