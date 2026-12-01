import AdminPageHeader from '../Shared/AdminPageHeader';
import { AdminTableToolbar } from '../Shared/AdminTable';
import AdminPagination from '../Shared/AdminPagination';
import { AdminStatus } from '../Shared/AdminStatus';
import type { LocationFormValues } from '@/types/adminForms';
import React, { useState } from 'react';
import { Alert, Button, Empty, Image, Input, Modal, Select, Spin, message } from 'antd';
import { EditOutlined, EnvironmentOutlined, PlusOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import EditLocation from './ModelLocation/Editlocation';
import AddLocation from './ModelLocation/AddLocation';
import type { AddLocationRequest, ILocation } from '@/types/Tour';
import { addLocation, getAllLocation, updateLocation } from '@/services/tourServices';
import { isApiSuccess } from '@/utils/apiResult';
import { errorMessage } from '@/utils/errors';
import { useApiQuery } from '@/hooks';
import { ALL_PERMISSIONS as P } from '@/config/permissions';
import { useHasPermission } from '@/config/useHasPermission';

const PAGE_SIZE = 6;

function LocationPhoto({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="admin-location-photo">
      {src && !failed ? <Image src={src} alt="" loading="lazy" onError={() => setFailed(true)} />
        : <EnvironmentOutlined aria-hidden />}
    </div>
  );
}

const ManagerLocation: React.FC = () => {
  const canCreate = useHasPermission(P.LOCATIONS.CREATE);
  const canUpdate = useHasPermission(P.LOCATIONS.UPDATE);
  const { data = [], loading, error: loadError, refresh } = useApiQuery(async () => {
    const res = await getAllLocation();
    if (!isApiSuccess(res)) throw new Error(res?.message || 'Không tải được danh sách điểm đến');
    return res.result;
  });
  const [searchCity, setSearchCity] = useState('');
  const [locationType, setLocationType] = useState<string>();
  const [page, setPage] = useState(1);
  const [openAdd, setOpenAdd] = useState(false);
  const [openEdit, setOpenEdit] = useState(false);
  const [editingDest, setEditingDest] = useState<ILocation | null>(null);

  const filteredData = data.filter(location =>
    (!locationType || location.type === locationType) &&
    location.city.toLocaleLowerCase('vi').includes(searchCity.trim().toLocaleLowerCase('vi')));
  const visiblePage = Math.min(page, Math.max(1, Math.ceil(filteredData.length / PAGE_SIZE)));
  const locations = filteredData.slice((visiblePage - 1) * PAGE_SIZE, visiblePage * PAGE_SIZE);

  const handleAdd = async (values: LocationFormValues) => {
    const image = values.img?.[0]?.originFileObj;
    if (!image) { message.error('Vui lòng chọn ảnh địa điểm'); return; }
    const newLocation: AddLocationRequest = {
      city: values.name ?? '',
      type: values.type,
      img: image,
    };

    const res = await addLocation(newLocation).catch((err: unknown) => {
      message.error(errorMessage(err, 'Thêm điểm đến thất bại'));
      return null;
    });
    if (!res) return;

    if (res.code === 1000) {
      await refresh();

      message.success('Thêm điểm đến thành công');

      setOpenAdd(false);
    } else {
      message.error(res.message || 'Thêm điểm đến thất bại');
    }
  };

  const handleEdit = async (values: LocationFormValues) => {
    if (!editingDest) return;

    const updateData = {
      ...values,
      img: values.img?.[0]?.originFileObj,
      id: editingDest.id,
    };

    try {
      const res = await updateLocation(updateData);
      if (res.code === 1000) {
        await refresh();

        message.success('Cập nhật điểm đến thành công');

        setOpenEdit(false);

        setEditingDest(null);
      } else {
        message.error(res.message || 'Cập nhật điểm đến thất bại');
      }
    } catch (err) {
      message.error(errorMessage(err, 'Cập nhật điểm đến thất bại'));
    }
  };

  return (
    <div className="admin-dashboard admin-catalog-page">
      <AdminPageHeader title="Quản lý địa điểm" />
      <div className="admin-table-card">
        <AdminTableToolbar title="Danh sách địa điểm" actions={<>
          <Button icon={<ReloadOutlined />} aria-label="Tải lại địa điểm" onClick={() => void refresh()} loading={loading} />
          {canCreate && <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpenAdd(true)}>Thêm địa điểm</Button>}
        </>} filters={<>
        <Input allowClear aria-label="Tìm địa điểm" placeholder="Tìm địa điểm…" prefix={<SearchOutlined />}
          value={searchCity} onChange={event => { setSearchCity(event.target.value); setPage(1); }} />
        <Select allowClear aria-label="Loại địa điểm" placeholder="Loại địa điểm" value={locationType}
          onChange={value => { setLocationType(value); setPage(1); }}
          options={[
            { value: 'DESTINATION', label: 'Điểm đến' },
            { value: 'DEPARTURE', label: 'Điểm khởi hành' },
          ]} />
        </>} />
      </div>
      {loadError && <Alert type="error" showIcon message={loadError} />}
      <Spin spinning={loading}>
        {locations.length > 0 ? <div className="admin-location-grid">
          {locations.map(location => {
            const isDestination = location.type === 'DESTINATION';
            return (
              <article key={location.id} className="admin-location-card">
                <LocationPhoto key={location.img} src={location.img} />
                <div className="admin-location-card-body">
                  <h2>{location.city}</h2>
                  <AdminStatus tone={isDestination ? 'info' : 'warning'}>
                    {isDestination ? 'Điểm đến' : 'Điểm khởi hành'}
                  </AdminStatus>
                  {canUpdate && <Button className="admin-location-edit" type="link" size="small" icon={<EditOutlined />}
                    aria-label={`Sửa địa điểm ${location.city}`}
                    onClick={() => { setEditingDest(location); setOpenEdit(true); }}>Sửa</Button>}
                </div>
              </article>
            );
          })}
        </div> : !loadError && <Empty className="admin-catalog-empty" image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={loading ? 'Đang tải địa điểm…' : 'Không tìm thấy địa điểm phù hợp.'} />}
      </Spin>
      {filteredData.length > PAGE_SIZE && <div className="admin-table-card"><AdminPagination page={visiblePage} total={filteredData.length}
        size={PAGE_SIZE} onChange={setPage} sizeControl={false} /></div>}

      <Modal title="Thêm địa điểm" open={openAdd} onCancel={() => setOpenAdd(false)} footer={null} destroyOnHidden centered>
        <AddLocation onSubmit={handleAdd} />
      </Modal>

      <Modal title={editingDest ? `Chỉnh sửa địa điểm · ${editingDest.city}` : 'Chỉnh sửa địa điểm'}
        open={openEdit} onCancel={() => setOpenEdit(false)} footer={null} destroyOnHidden centered>
        <EditLocation data={editingDest} onSubmit={handleEdit} />
      </Modal>
    </div>
  );
};

export default ManagerLocation;
