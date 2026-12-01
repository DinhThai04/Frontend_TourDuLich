import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { Alert, Button, Empty, Spin, message } from 'antd';
import { Bell, CheckCheck, ChevronRight, RefreshCw } from 'lucide-react';
import { GuideStatusPill } from '@/components/Guide/GuideStatusPill';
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

  const unreadItems = data.filter(item => !item.readAt).length;

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="m-0 text-2xl font-bold tracking-tight text-[#103D36]">Thông báo hoạt động</h1>
          <p className="mb-0 mt-1 text-sm text-[#526477]">
            Cập nhật phân công chuyến, thay đổi điểm đón/xe và phản hồi duyệt báo cáo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button icon={<CheckCheck size={15} />} loading={busy} disabled={unreadItems === 0} onClick={() => void markAllRead()}>
            Đọc tất cả
          </Button>
          <Button icon={<RefreshCw size={15} />} loading={loading} onClick={() => void refresh()}>
            Làm mới
          </Button>
        </div>
      </div>

      <div className="gc-filter-bar" role="tablist" aria-label="Lọc thông báo">
        <button
          type="button"
          role="tab"
          aria-selected={filter === 'all'}
          onClick={() => setFilter('all')}
          className={`gc-filter-chip ${filter === 'all' ? 'is-active' : ''}`}
        >
          Tất cả
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={filter === 'unread'}
          onClick={() => setFilter('unread')}
          className={`gc-filter-chip ${filter === 'unread' ? 'is-active' : ''}`}
        >
          Chưa đọc
        </button>
      </div>

      {error && <Alert showIcon type="error" message={error} />}

      <div className="gc-card overflow-hidden">
        {loading && !data.length ? (
          <div className="py-12 text-center"><Spin /></div>
        ) : data.length === 0 ? (
          <div className="py-12">
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={filter === 'unread' ? 'Bạn đã đọc hết tất cả thông báo.' : 'Chưa có thông báo nào.'}
            />
          </div>
        ) : (
          <ul className="m-0 list-none divide-y divide-[#EEF3F1] p-0">
            {data.map(item => {
              const isUnread = !item.readAt;
              const targetUrl = item.actionUrl || item.linkUrl;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => void markRead(item)}
                    className={`flex w-full cursor-pointer items-start justify-between gap-3 border-0 px-4 py-4 text-left transition lg:px-5 ${
                      isUnread ? 'bg-[#F3FAF7] hover:bg-[#E7F5F1]' : 'bg-white hover:bg-[#FAF9F6]'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span
                        className={`mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                          isUnread ? 'bg-[#167D70] text-white' : 'bg-[#EFF3F2] text-[#64748B]'
                        }`}
                        aria-hidden="true"
                      >
                        <Bell size={15} />
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`text-sm break-words ${isUnread ? 'font-bold text-[#103D36]' : 'font-semibold text-[#172B36]'}`}>
                            {item.title}
                          </span>
                          {isUnread && <GuideStatusPill tone="info">Mới</GuideStatusPill>}
                        </div>
                        {item.body && (
                          <p className="mb-0 text-sm text-[#526477] break-words">{item.body}</p>
                        )}
                        <div className="gc-num text-xs text-[#64748B]">
                          {formatAdminDatetime(item.createdAt)}
                        </div>
                      </div>
                    </div>
                    {targetUrl && (
                      <ChevronRight size={18} className="mt-2 shrink-0 text-[#64748B]" aria-hidden="true" />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
