import AdminPageHeader from '../Shared/AdminPageHeader';
import { AdminTable } from '../Shared/AdminTable';
import type { PriceFormValues } from '@/types/adminForms';
import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { EditOutlined, PlusOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import { Alert, Button, Input, Modal, Select, Tooltip, message } from 'antd';
import type { TableColumnsType } from 'antd';
import type { AddTourPriceRequest, ITour, ITourPrice } from '@/types/Tour';
import { addPrice, getAllPrice, getAllTours, updateTourPrice } from '@/services/tourServices';
import AddPrice from './ModelPrice/AddPrice';
import EditPrice from './ModelPrice/EditPrice';
import { isApiSuccess } from '@/utils/apiResult';
import { errorMessage } from '@/utils/errors';
import { useApiQuery } from '@/hooks';
import { formatCurrencyVND, isListCapped, TOUR_LIST_CAP } from '@/utils';

import { ALL_PERMISSIONS } from '@/config/permissions';
import { useHasPermission } from '@/config/useHasPermission';

const ManagerPrice: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const focusedId = params.get('priceId');
  const [openAdd, setOpenAdd] = useState(false);
  const [openEdit, setOpenEdit] = useState(false);
  const [selectedTourPrice, setSelectedTourPrice] = useState<ITourPrice | null>(null);

  const [keyword, setKeyword] = useState('');
  const [usage, setUsage] = useState<'linked' | 'unlinked'>();
  const canList = useHasPermission(ALL_PERMISSIONS.PRICE.GET_LIST);
  const canViewTour = useHasPermission(ALL_PERMISSIONS.TOURS.GET_LIST);
  const canCreate = useHasPermission(ALL_PERMISSIONS.PRICE.CREATE);
  const canUpdate = useHasPermission(ALL_PERMISSIONS.PRICE.UPDATE);

  const { data = [], loading, error: loadError, refresh } = useApiQuery(
    async () => {
      const res = await getAllPrice();
      if (!isApiSuccess(res)) throw new Error(res?.message || 'Lấy danh sách giá thất bại');
      return res.result;
    },
    { enabled: canList, onError: (msg) => message.error(msg) },
  );

  const { data: tours, loading: loadingTours, error: toursError, refresh: refreshTours } = useApiQuery(async () => {
    const res = await getAllTours();
    if (!isApiSuccess(res)) throw new Error(res?.message || 'Không tải được tour áp dụng');
    return res.result;
  }, { enabled: canList });
  const toursByPrice = new Map<number, ITour[]>();
  for (const tour of tours ?? []) {
    if (!tour.tourPrice?.id) continue;
    const matches = toursByPrice.get(tour.tourPrice.id) ?? [];
    matches.push(tour);
    toursByPrice.set(tour.tourPrice.id, matches);
  }
  const completeTourList = !!tours && !toursError && !isListCapped(tours, TOUR_LIST_CAP);
  const usageFilter = completeTourList || usage === 'linked' ? usage : undefined;
  const term = keyword.trim().toLocaleLowerCase('vi');
  const rows = data.filter(price => {
    const linked = toursByPrice.get(price.id) ?? [];
    return (!focusedId || String(price.id) === focusedId) &&
      (!usageFilter || (usageFilter === 'linked' ? linked.length > 0 : linked.length === 0)) &&
      (!term || `#${price.id}`.includes(term) || linked.some(tour =>
        `${tour.tourTitle} ${tour.tourProgram}`.toLocaleLowerCase('vi').includes(term)));
  });

  const handleAdd = async (values: PriceFormValues) => {
    if (!canCreate) {
      message.error('Bạn không có quyền thêm giá');
      return;
    }

    const newPrice: AddTourPriceRequest = {
      adultPrice: values.adultPrice,
      childPrice: values.childPrice,
      toddlerPrice: values.toddlerPrice,
      infantPrice: values.infantPrice,
      singleSupplementPrice: values.singleSupplementPrice,
    };

    try {
      const res = await addPrice(newPrice);
      if (res.code === 1000) {
        await refresh();
        message.success('Thêm giá thành công');
        setOpenAdd(false);
      } else {
        message.error(res.message || 'Thêm giá thất bại');
      }
    } catch (error) {
      message.error(errorMessage(error, 'Thêm giá thất bại'));
    }
  };

  const handleEdit = async (values: PriceFormValues) => {
    if (!selectedTourPrice) return;

    if (!canUpdate) {
      message.error('Bạn không có quyền sửa giá');
      return;
    }

    const updateData = {
      ...values,
      id: selectedTourPrice.id,
    };

    try {
      const res = await updateTourPrice(updateData);

      if (res.code === 1000) {
        await refresh();
        message.success('Cập nhật giá thành công');
        setOpenEdit(false);
        setSelectedTourPrice(null);
      } else {
        message.error(res.message || 'Cập nhật giá thất bại');
      }
    } catch (error) {
      message.error(errorMessage(error, 'Cập nhật giá thất bại'));
    }
  };

  const columns: TableColumnsType<ITourPrice> = [
    { title: 'Mã giá', width: 88, render: (_, row) => <strong>#{row.id}</strong> },
    {
      title: 'Tour áp dụng',
      render: (_, price) => {
        const linked = toursByPrice.get(price.id) ?? [];
        const firstTour = linked[0];
        if (!firstTour) return <span className="admin-catalog-muted">
          {loadingTours ? 'Đang tải…' : completeTourList ? 'Chưa gán tour' : 'Chưa có dữ liệu đối chiếu'}
        </span>;
        return (
          <div className="admin-price-tour">
            <Tooltip title={firstTour.tourTitle}>
              {canViewTour ? <Link to={`/admin/tours/${firstTour.id}`}>{firstTour.tourTitle}</Link>
                : <span>{firstTour.tourTitle}</span>}
            </Tooltip>
            {linked.length > 1 && <Tooltip title={linked.slice(1).map(tour => tour.tourTitle).join(' · ')}>
              <span className="admin-price-tour-count">+{linked.length - 1} tour</span>
            </Tooltip>}
          </div>
        );
      },
    },
    ...([
      ['Người lớn', 'adultPrice'],
      ['Trẻ em', 'childPrice'],
      ['Trẻ nhỏ', 'toddlerPrice'],
      ['Em bé', 'infantPrice'],
      ['Phụ thu phòng đơn', 'singleSupplementPrice'],
    ] as const).map(([title, dataIndex]) => ({
      title, dataIndex, align: 'right' as const, className: 'admin-price-money',
      render: (amount: number) => formatCurrencyVND(Number(amount)),
    })),
    ...(canUpdate ? [{
      title: 'Thao tác', width: 84, render: (_: unknown, price: ITourPrice) =>
        <Button type="link" size="small" icon={<EditOutlined />} aria-label={`Sửa bảng giá #${price.id}`}
          onClick={() => { setSelectedTourPrice(price); setOpenEdit(true); }}>Sửa</Button>,
    }] : []),
  ];

  if (!canList) return <Alert type="warning" showIcon message="Bạn không có quyền quản lý giá tour." />;

  return (
    <div className="admin-dashboard admin-catalog-page">
      <AdminPageHeader title="Quản lý combo giá" />
      {loadError && <Alert type="error" showIcon message={loadError} />}
      {toursError && <Alert type="warning" showIcon message="Chưa tải được tour áp dụng. Vẫn có thể tìm theo mã giá." />}
      {!toursError && isListCapped(tours, TOUR_LIST_CAP) && <Alert type="info" showIcon
        message={`Cột Tour áp dụng tra cứu trong ${TOUR_LIST_CAP} tour mới nhất.`} />}
      {focusedId && <Alert showIcon message={`Bảng giá #${focusedId}`}
        action={<Button size="small" onClick={() => setParams({}, { replace: true })}>Xem tất cả</Button>} />}
      <AdminTable className="admin-price-table" columns={columns} rowKey="id" dataSource={rows} loading={loading}
        size="small" locale={{ emptyText: 'Không tìm thấy bảng giá phù hợp.' }}
        filterKey={JSON.stringify([term, usageFilter, focusedId])}
        tableTitle="Danh sách combo giá"
        tableActions={<>
          <Button icon={<ReloadOutlined />} aria-label="Tải lại bảng giá" loading={loading || loadingTours}
            onClick={() => void Promise.all([refresh(), refreshTours()])} />
          {canCreate && <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpenAdd(true)}>Thêm bảng giá</Button>}
        </>}
        tableFilters={<>
        <Input allowClear aria-label="Tìm theo mã giá, mã hoặc tên tour" placeholder="Tìm mã giá hoặc tên tour…"
          prefix={<SearchOutlined />} value={keyword}
          onChange={event => setKeyword(event.target.value)} />
        <Select aria-label="Phạm vi áp dụng" placeholder="Phạm vi áp dụng" allowClear
          value={usageFilter}
          onChange={setUsage}
          disabled={!tours || !!toursError}
          options={[
            { value: 'linked', label: 'Đã gán tour' },
            { value: 'unlinked', label: 'Chưa gán tour', disabled: !completeTourList },
          ]} />
        </>} />

      <div className="admin-price-notes">
        <section>
          <h2>Quy tắc giá</h2>
          <ul>
            <li>Nhập giá bằng đồng Việt Nam, dưới dạng số nguyên, tối đa 9.999.999.999 đ.</li>
            <li>Giá người lớn phải lớn hơn 0. Các mức giá còn lại có thể bằng 0.</li>
          </ul>
        </section>
        <section>
          <h2>Áp dụng bảng giá</h2>
          <p>Chọn combo khi thêm hoặc sửa tour. Khi nhiều tour dùng chung một combo, hãy xem cột Tour áp dụng trước khi sửa giá.</p>
        </section>
      </div>

      <Modal
        title="Thêm bảng giá"
        className="admin-price-modal"
        width={600}
        open={openAdd}
        onCancel={() => setOpenAdd(false)}
        footer={null}
        destroyOnHidden
        centered
      >
        <AddPrice onSubmit={handleAdd} />
      </Modal>

      <Modal
        title="Chỉnh sửa bảng giá"
        className="admin-price-modal"
        width={600}
        open={openEdit}
        onCancel={() => {
          setOpenEdit(false);
          setSelectedTourPrice(null);
        }}
        footer={null}
        destroyOnHidden
        centered
      >
        <EditPrice data={selectedTourPrice} onSubmit={handleEdit} />
      </Modal>
    </div>
  );
};

export default ManagerPrice;
