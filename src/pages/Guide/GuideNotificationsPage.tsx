import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { Alert, Button, Card, Empty, List, Segmented, Space, Typography, message } from 'antd';
import { CheckOutlined, ReloadOutlined } from '@ant-design/icons';
import { AdminStatus } from '@/components/Admin/Shared/AdminStatus';
import { formatAdminDatetime } from '@/components/Admin/Shared/adminDate';
import { useApiQuery } from '@/hooks';
import { notificationServices, type UserNotification } from '@/services/notificationServices';
import { errorMessage } from '@/utils/errors';

type LayoutContext = { refreshUnreadCount?: () => Promise<void> } | undefined;

export default function GuideNotificationsPage() {
  const navigate = useNavigate();
  const context = useOutletContext<LayoutContext>();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [busy, setBusy] = useState(false);

  const { data = [], loading, error, refresh } = useApiQuery(async () => {
    const response = await notificationServices.list(filter === 'unread' ? true : undefined);
    if (response.code !== 1000) throw new Error(response.message || 'Chưa tải được thông báo.');
    return response.result ?? [];
  }, { deps: [filter] });

  const markRead = async (item: UserNotification) => {
    if (!item.readAt) {
      try {
        await notificationServices.markRead(item.id);
        await Promise.all([refresh(), context?.refreshUnreadCount?.()]);
      } catch (failure) {
        message.error(errorMessage(failure, 'Chưa đánh dấu đã đọc.'));
      }
    }
    const targetUrl = item.actionUrl || item.linkUrl;
    if (targetUrl && targetUrl.startsWith('/')) {
      navigate(targetUrl);
    }
  };

  const markAllRead = async () => {
    setBusy(true);
    try {
      const response = await notificationServices.markAllRead();
      if (response.code !== 1000) throw new Error(response.message || 'Chưa đánh dấu tất cả đã đọc.');
      message.success('Đã đánh dấu tất cả thông báo là đã đọc.');
      await Promise.all([refresh(), context?.refreshUnreadCount?.()]);
    } catch (failure) {
      message.error(errorMessage(failure, 'Chưa đánh dấu tất cả đã đọc.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <Typography.Title level={3} className="!mb-0 !text-[#134E48]">
            Thông báo
          </Typography.Title>
          <Typography.Text type="secondary">
            Cập nhật phân công chuyến, thay đổi điểm đón/xe và phản hồi báo cáo.
          </Typography.Text>
        </div>
        <Space wrap>
          <Segmented
            value={filter}
            onChange={value => setFilter(value as 'all' | 'unread')}
            options={[
              { value: 'all', label: 'Tất cả' },
              { value: 'unread', label: 'Chưa đọc' },
            ]}
          />
          <Button icon={<CheckOutlined />} loading={busy} onClick={() => void markAllRead()}>
            Đọc tất cả
          </Button>
          <Button icon={<ReloadOutlined />} loading={loading} onClick={() => void refresh()}>
            Làm mới
          </Button>
        </Space>
      </div>

      <Card>
        {error && <Alert showIcon type="error" message={error} className="mb-4" />}
        <List
          loading={loading}
          dataSource={data}
          rowKey="id"
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={filter === 'unread' ? 'Không có thông báo chưa đọc.' : 'Chưa có thông báo nào.'}
              />
            ),
          }}
          renderItem={item => (
            <List.Item
              className={`!px-3 cursor-pointer rounded-lg transition hover:bg-[#F3F8F7] ${!item.readAt ? 'bg-[#F8FAFA]' : ''}`}
              onClick={() => void markRead(item)}
            >
              <div className="min-w-0 w-full space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Space wrap>
                    <strong className="break-words text-[#134E48]">{item.title}</strong>
                    {!item.readAt && <AdminStatus tone="info">Mới</AdminStatus>}
                  </Space>
                  <Typography.Text type="secondary" className="text-xs">
                    {formatAdminDatetime(item.createdAt)}
                  </Typography.Text>
                </div>
                {item.body && <p className="mb-0 break-words text-sm text-[#475569]">{item.body}</p>}
              </div>
            </List.Item>
          )}
        />
      </Card>
    </section>
  );
}
