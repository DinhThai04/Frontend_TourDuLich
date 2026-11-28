import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, Button, Card, Empty, Input, List, Modal, Pagination, Space, Tabs, Tag, Typography, message } from 'antd';
import { EnvironmentOutlined, QrcodeOutlined, ReloadOutlined } from '@ant-design/icons';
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

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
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

      <Card styles={{ body: { paddingTop: 8 } }}>
        <Tabs
          activeKey={scope}
          onChange={nextScope => setParams({ scope: nextScope, page: '0' })}
          items={SCOPES.map(item => ({ key: item.key, label: item.label }))}
        />

        {error && <Alert showIcon type="error" message={error} className="mb-4" />}

        <List
          loading={loading}
          dataSource={items}
          rowKey="departureId"
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="Không có chuyến nào trong danh mục này."
              />
            ),
          }}
          renderItem={item => {
            const phaseMeta = PHASE_LABELS[item.phase];
            const assignMeta = item.assignmentStatus ? ASSIGNMENT_LABELS[item.assignmentStatus] : undefined;
            const reportMeta = item.reportStatus ? REPORT_LABELS[item.reportStatus] : undefined;
            const total = item.totalPassengers ?? 0;
            const boarded = item.boardedPassengers ?? 0;
            const isBusy = busyId === item.departureId;

            return (
              <List.Item className="!block !px-0 !py-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Typography.Title level={5} className="!mb-0 !text-[#134E48]">
                        {item.tourName || item.tourCode || `Lịch #${item.departureId}`}
                      </Typography.Title>
                      {item.tourCode && <Tag>{item.tourCode}</Tag>}
                      {phaseMeta && <AdminStatus tone={phaseMeta.tone}>{phaseMeta.label}</AdminStatus>}
                      {assignMeta && <AdminStatus tone={assignMeta.tone}>{assignMeta.label}</AdminStatus>}
                      {reportMeta && <AdminStatus tone={reportMeta.tone}>Báo cáo: {reportMeta.label}</AdminStatus>}
                    </div>

                    <div className="text-sm text-[#475569]">
                      Khởi hành: <strong>{item.startAt ? formatAdminDatetime(item.startAt) : '—'}</strong>
                      {item.endAt && <> → {formatAdminDatetime(item.endAt)}</>}
                    </div>

                    {item.primaryMeetingPoint?.address && (
                      <div className="text-xs text-[#64748B]">
                        <EnvironmentOutlined className="mr-1" />
                        {item.primaryMeetingPoint.address}
                        {item.primaryMeetingPoint.gatherTime && ` · Tập trung ${item.primaryMeetingPoint.gatherTime.slice(0, 5)}`}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 text-xs text-[#475569]">
                      <span>
                        Hành khách: <strong>{boarded}/{total}</strong> đã lên xe
                      </span>
                      {item.vehicleType && <span>Phương tiện: {item.vehicleType}</span>}
                    </div>
                  </div>

                  <Space wrap>
                    {item.assignmentStatus === 'ASSIGNED' && (
                      <>
                        <Button
                          type="primary"
                          loading={isBusy}
                          onClick={() => void handleAcknowledge(item.departureId)}
                        >
                          Xác nhận nhận chuyến
                        </Button>
                        <Button
                          danger
                          disabled={isBusy}
                          onClick={() => {
                            setDeclineTarget(item);
                            setDeclineReason('');
                          }}
                        >
                          Từ chối
                        </Button>
                      </>
                    )}
                    {(item.phase === 'BOARDING' || item.phase === 'IN_PROGRESS' || item.phase === 'OVERDUE_UNCONFIRMED') && (
                      <Button
                        icon={<QrcodeOutlined />}
                        onClick={() => navigate(`/van-hanh-chuyen/quet-qr/${item.departureId}`)}
                      >
                        Quét QR
                      </Button>
                    )}
                    <Button
                      type={item.assignmentStatus === 'ASSIGNED' ? 'default' : 'primary'}
                      onClick={() => navigate(`/van-hanh-chuyen/chuyen/${item.departureId}`)}
                    >
                      Vận hành chuyến
                    </Button>
                  </Space>
                </div>
              </List.Item>
            );
          }}
        />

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
