import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, Button, Card, Empty, Input, Modal, Pagination, Progress, Space, Spin, Tabs, Tag, Typography, message } from 'antd';
import { CalendarOutlined, EnvironmentOutlined, QrcodeOutlined, ReloadOutlined, TeamOutlined } from '@ant-design/icons';
import { AdminStatus } from '@/components/Admin/Shared/AdminStatus';
import { formatAdminDatetime } from '@/components/Admin/Shared/adminDate';
import { ASSIGNMENT_LABELS, PHASE_LABELS, REPORT_LABELS } from '@/constants/hdvLabels';
import { useApiQuery } from '@/hooks';
import {
  departureManifest,
  type AssignedDepartureScope,
  type AssignedDepartureSummary,
} from '@/services/departureManifest';
import { errorMessage } from '@/utils/errors';

const SCOPES: { key: AssignedDepartureScope; label: string }[] = [
  { key: 'upcoming', label: 'Sắp khởi hành' },
  { key: 'active', label: 'Đang diễn ra' },
  { key: 'awaiting', label: 'Chờ chốt' },
  { key: 'completed', label: 'Đã hoàn thành' },
];

export default function GuideTripsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const rawScope = params.get('scope') as AssignedDepartureScope | null;
  const scope: AssignedDepartureScope = SCOPES.some(item => item.key === rawScope) ? rawScope! : 'upcoming';
  const page = Math.max(0, Number(params.get('page') ?? 0) || 0);
  const pageSize = 20;

  const [busyId, setBusyId] = useState<number>();
  const [declineTarget, setDeclineTarget] = useState<AssignedDepartureSummary>();
  const [declineReason, setDeclineReason] = useState('');

  const { data, loading, error, refresh } = useApiQuery(async () => {
    const response = await departureManifest.assignedSummary(scope, page, pageSize);
    if (response.code !== 1000 || !response.result) {
      throw new Error(response.message || 'Chưa tải được danh sách chuyến được phân công.');
    }
    return response.result;
  }, { deps: [scope, page] });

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

  const items = data?.items ?? [];
  const pendingAckCount = items.filter(item => item.assignmentStatus === 'ASSIGNED').length;
  const totalPassengersSum = items.reduce((sum, item) => sum + (item.totalPassengers ?? 0), 0);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <Typography.Title level={3} className="!mb-0 !text-[#134E48]">
            Chuyến được phân công
          </Typography.Title>
          <Typography.Text type="secondary">
            Theo dõi lịch khởi hành, xác nhận nhận chuyến và vận hành điểm danh.
          </Typography.Text>
        </div>
        <Button icon={<ReloadOutlined />} loading={loading} onClick={() => void refresh()}>
          Làm mới
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[#DDE9E6] bg-white px-4 py-3">
          <div className="text-xs font-medium text-[#64748B]">Chuyến trong mục này</div>
          <div className="mt-1 text-2xl font-bold text-[#134E48]">{data?.total ?? items.length}</div>
        </div>
        <div className="rounded-xl border border-[#DDE9E6] bg-white px-4 py-3">
          <div className="text-xs font-medium text-[#64748B]">Chờ xác nhận nhận chuyến</div>
          <div className="mt-1 text-2xl font-bold text-[#B45309]">{pendingAckCount}</div>
        </div>
        <div className="rounded-xl border border-[#DDE9E6] bg-white px-4 py-3">
          <div className="text-xs font-medium text-[#64748B]">Tổng hành khách (trang này)</div>
          <div className="mt-1 text-2xl font-bold text-[#134E48]">{totalPassengersSum}</div>
        </div>
      </div>

      <Card styles={{ body: { paddingTop: 8 } }}>
        <Tabs
          activeKey={scope}
          onChange={nextScope => setParams({ scope: nextScope, page: '0' })}
          items={SCOPES.map(item => ({ key: item.key, label: item.label }))}
        />

        {error && <Alert showIcon type="error" message={error} className="mb-4" />}

        {loading && !items.length ? (
          <div className="py-10 text-center">
            <Spin />
          </div>
        ) : items.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="Không có chuyến nào trong danh mục này."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {items.map(item => {
              const phaseMeta = PHASE_LABELS[item.phase];
              const assignMeta = item.assignmentStatus ? ASSIGNMENT_LABELS[item.assignmentStatus] : undefined;
              const reportMeta = item.reportStatus ? REPORT_LABELS[item.reportStatus] : undefined;
              const total = item.totalPassengers ?? 0;
              const boarded = item.boardedPassengers ?? 0;
              const boardingPercent = total > 0 ? Math.min(100, Math.round((boarded / total) * 100)) : 0;
              const isBusy = busyId === item.departureId;

              return (
                <article
                  key={item.departureId}
                  className="flex min-w-0 flex-col justify-between gap-4 rounded-xl border border-[#DDE9E6] bg-[#FBFDFD] p-4 transition hover:border-[#1F7A6E]"
                >
                  <div className="min-w-0 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <Typography.Title level={5} className="!mb-0 !text-[#134E48] break-words">
                        {item.tourName || item.tourCode || `Lịch #${item.departureId}`}
                      </Typography.Title>
                      {item.tourCode && <Tag className="mr-0">{item.tourCode}</Tag>}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {phaseMeta && <AdminStatus tone={phaseMeta.tone}>{phaseMeta.label}</AdminStatus>}
                      {assignMeta && <AdminStatus tone={assignMeta.tone}>{assignMeta.label}</AdminStatus>}
                      {reportMeta && <AdminStatus tone={reportMeta.tone}>Báo cáo: {reportMeta.label}</AdminStatus>}
                    </div>

                    <div className="space-y-1 text-sm text-[#475569]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <CalendarOutlined className="text-[#1F7A6E]" />
                        <span>
                          <strong>{item.startAt ? formatAdminDatetime(item.startAt) : '—'}</strong>
                          {item.endAt && <> → {formatAdminDatetime(item.endAt)}</>}
                        </span>
                      </div>

                      {item.primaryMeetingPoint?.address && (
                        <div className="flex items-start gap-1.5 text-xs text-[#64748B]">
                          <EnvironmentOutlined className="mt-0.5 shrink-0 text-[#1F7A6E]" />
                          <span className="break-words">
                            {item.primaryMeetingPoint.address}
                            {item.primaryMeetingPoint.gatherTime && ` · Tập trung ${item.primaryMeetingPoint.gatherTime.slice(0, 5)}`}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="rounded-lg border border-[#E6EFED] bg-white px-3 py-2">
                      <div className="flex items-center justify-between text-xs text-[#475569]">
                        <span className="inline-flex items-center gap-1.5">
                          <TeamOutlined className="text-[#1F7A6E]" />
                          Đã lên xe: <strong>{boarded}/{total}</strong>
                        </span>
                        {item.vehicleType && <span className="text-[#64748B]">{item.vehicleType}</span>}
                      </div>
                      {total > 0 && (
                        <Progress
                          percent={boardingPercent}
                          size="small"
                          showInfo={false}
                          strokeColor="#1F7A6E"
                          className="!mb-0 !mt-1"
                        />
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E6EFED] pt-3">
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
                          Xác nhận nhận chuyến
                        </Button>
                      </>
                    )}
                    {(item.phase === 'BOARDING' || item.phase === 'IN_PROGRESS' || item.phase === 'OVERDUE_UNCONFIRMED') && (
                      <Button
                        size="small"
                        icon={<QrcodeOutlined />}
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
                      Vận hành chuyến
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {(data?.total ?? 0) > pageSize && (
          <div className="mt-4 flex justify-end">
            <Pagination
              current={page + 1}
              pageSize={pageSize}
              total={data?.total ?? 0}
              showSizeChanger={false}
              onChange={nextPage => setParams({ scope, page: String(nextPage - 1) })}
            />
          </div>
        )}
      </Card>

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
