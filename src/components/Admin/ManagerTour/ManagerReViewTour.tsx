import { Alert, Button, Drawer, Empty, Input, Modal, Rate, Select, message } from 'antd';
import { useParams } from 'react-router-dom';
import { SearchOutlined } from '@ant-design/icons';
import { useState } from 'react';
import AdminPageHeader from '../Shared/AdminPageHeader';
import { AdminProTable } from '../Shared/AdminTable';
import { getAllReviews, updateReviewModeration } from '@/services/authServices';
import type { ReviewModerationStatus, ReviewResponse } from '@/types/comment';
import { useApiQuery } from '@/hooks';
import { AdminStatus } from '../Shared/AdminStatus';
import { useHasPermission } from '@/config/useHasPermission';
import { errorMessage } from '@/utils/errors';
import { formatDate, parseDate, LIST_PAGE_SIZE } from '@/utils';

type Row = ReviewResponse & { tourName: string };
const moderation = {
  APPROVED: { text: 'Đã duyệt', tone: 'success' },
  PENDING: { text: 'Chờ duyệt', tone: 'warning' },
  HIDDEN: { text: 'Đã ẩn', tone: 'neutral' },
} as const;


export default function ManagerReviewTour() {
  const { tourId } = useParams();
  const id = Number(tourId) || undefined;
  const [focus, setFocus] = useState<Row>();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<ReviewModerationStatus>();
  const [modal, context] = Modal.useModal();
  const canModerate = useHasPermission({ code: 'SGU_SUPER_ADMIN' });
  const [stars, setStars] = useState<number>();
  const { data = [], loading, error, refresh } = useApiQuery(async (): Promise<Row[]> => {
    const response = await getAllReviews({ tourId: id });
    if (response.code !== 1000) throw new Error(response.message);
    return response.result.flatMap(group => group.reviews.map(review => ({
      ...review, tourId: group.tourId, tourName: group.tourName,
    })));
  }, { deps: [id] });
  const keyword = search.trim().toLocaleLowerCase('vi');
  const rows = data.filter(row => {
    const matches = !keyword || [row.tourName, row.user?.username, row.content].some(value => value?.toLocaleLowerCase('vi').includes(keyword));
    return matches && (!status || status === (row.moderationStatus ?? 'APPROVED')) && (!stars || stars === row.rating);
  }).sort((left, right) => (parseDate(right.createdAt)?.getTime() ?? 0) - (parseDate(left.createdAt)?.getTime() ?? 0));
  const pendingCount = data.filter(row => row.moderationStatus === 'PENDING').length;

  function moderate(row: Row, action: 'APPROVED' | 'HIDDEN') {
    const approve = action === 'APPROVED';
    modal.confirm({
      title: `${approve ? 'Duyệt' : 'Ẩn'} đánh giá #${row.id}?`,
      content: approve ? 'Đánh giá sẽ hiển thị công khai trên trang tour.' : 'Đánh giá sẽ được gỡ khỏi trang tour và vẫn có trong trang quản trị.',
      okText: approve ? 'Duyệt' : 'Ẩn đánh giá', cancelText: 'Quay lại',
      onOk: async () => {
        try {
          const result = await updateReviewModeration(row.id, action, row.moderationStatus ?? 'APPROVED');
          if (result.code !== 1000) throw new Error(result.message);
          setFocus(current => current?.id === row.id ? { ...current, moderationStatus: action } : current);
          await refresh();
          message.success(approve ? 'Đã duyệt đánh giá.' : 'Đã ẩn đánh giá.');
        } catch (failure) {
          message.error(errorMessage(failure, 'Chưa cập nhật được đánh giá.'));
          await refresh();
        }
      },
    });
  }

  return <div className="admin-dashboard admin-reviews-page">
    {context}
    {!id && <AdminPageHeader title="Quản lý đánh giá" />}
    {error && <Alert type="error" showIcon message={error} action={<Button onClick={() => void refresh()}>Thử lại</Button>} />}
    {data.length >= LIST_PAGE_SIZE && <Alert showIcon message={`Chỉ số và bộ lọc dựa trên ${LIST_PAGE_SIZE} đánh giá đã tải.`} />}
    <AdminProTable<Row> className="admin-review-table" filterKey={JSON.stringify([search, status, stars])}
      rowKey="id" tableLayout="fixed" loading={loading} dataSource={error ? [] : rows}
      search={false} headerTitle="Phản hồi của khách" options={{ reload: refresh }}
      locale={{ emptyText: <Empty description="Không có đánh giá trong bộ lọc" /> }}
      tableFilters={<>
      <Input allowClear prefix={<SearchOutlined />} aria-label="Tìm đánh giá" placeholder="Tìm theo tour, khách hoặc nội dung"
        value={search} onChange={event => setSearch(event.target.value)} />
      <Select aria-label="Trạng thái đánh giá" allowClear placeholder="Trạng thái" value={status} onChange={setStatus}
        options={Object.entries(moderation).map(([value, item]) => ({ value, label: item.text }))} />
      <Select aria-label="Số sao" allowClear placeholder="Số sao" value={stars} onChange={setStars}
        options={[5, 4, 3, 2, 1].map(value => ({ value, label: `${value} sao` }))} />
      <div className="admin-review-summary" aria-live="polite"><strong>{rows.length}</strong> đánh giá · <strong>{pendingCount}</strong> chờ duyệt</div>
      </>}
      columns={[
        { title: 'Mã', width: 64, dataIndex: 'id', responsive: ['lg'] },
        { title: 'Khách hàng', width: 158, render: (_, row) => <span className="line-clamp-1" title={row.user?.username}>{row.user?.username || 'Ẩn danh'}</span> },
        { title: 'Tour', width: 220, hideInTable: !!id, render: (_, row) => <span className="line-clamp-1" title={row.tourName}>{row.tourName}</span> },
        { title: 'Nội dung đánh giá', render: (_, row) => <button type="button" className="admin-review-preview" title={row.content} onClick={() => setFocus(row)}><span>{row.content}</span></button> },
        { title: 'Sao', width: 110, render: (_, row) => <span className="admin-review-stars" role="img" aria-label={`${row.rating} trên 5 sao`}>
          <span aria-hidden="true">{'★'.repeat(Math.max(0, Math.min(5, Math.round(row.rating))))}</span><span aria-hidden="true" className="admin-review-stars-empty">{'☆'.repeat(5 - Math.max(0, Math.min(5, Math.round(row.rating))))}</span>
        </span> },
        { title: 'Ngày', width: 110, responsive: ['md'], render: (_, row) => <time className="whitespace-nowrap">{formatDate(row.createdAt)}</time> },
        { title: 'Trạng thái', width: 111, render: (_, row) => {
          const state = moderation[row.moderationStatus ?? 'APPROVED'];
          return <AdminStatus tone={state.tone}>{state.text}</AdminStatus>;
        } },
        { title: 'Thao tác', width: 112, render: (_, row) => <div className="admin-review-actions">
          {canModerate && row.moderationStatus !== 'APPROVED' && <Button type="link" size="small" onClick={() => moderate(row, 'APPROVED')}>Duyệt</Button>}
          {canModerate && row.moderationStatus !== 'HIDDEN' && <Button type="link" size="small" onClick={() => moderate(row, 'HIDDEN')}>Ẩn</Button>}
          {!canModerate && <Button type="link" size="small" onClick={() => setFocus(row)}>Chi tiết</Button>}
        </div> },
      ]} />
    <Drawer width={640} title={`Đánh giá #${focus?.id ?? ''}`} open={!!focus} onClose={() => setFocus(undefined)}>
      {focus && <div className="admin-dossier"><h3>{focus.tourName}</h3><p>{focus.user?.username || 'Ẩn danh'} · {formatDate(focus.createdAt)}</p>
        <Rate disabled value={focus.rating} /><p className="whitespace-pre-wrap break-words">{focus.content}</p></div>}
    </Drawer>
  </div>;
}
