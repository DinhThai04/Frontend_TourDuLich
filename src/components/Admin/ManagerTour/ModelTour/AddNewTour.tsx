import TourContentReadiness from './TourContentReadiness';
import type { TourFormValues } from '@/types/adminForms';
import React, { useCallback, useEffect, useState } from 'react';
import { Form, Input, InputNumber, Button, ConfigProvider, Select, Upload, Alert, message } from 'antd';
import { InboxOutlined, SaveOutlined } from '@ant-design/icons';
import type { ILocation, ITourPrice, IVehicle, ITour } from '@/types/Tour';
import { formatCurrencyVND } from '@/utils';
import { imageFileError, imageBatchError } from '@/utils/tourMedia';
import { getAllDepartures, getAllDestinations, getAllPrice, getAllVehicles } from '@/services/tourServices';

const { TextArea } = Input;
const { Option } = Select;

interface AddTourProps {
  onSubmit?: (values: TourFormValues) => Promise<boolean> | boolean;
  pendingTour?: ITour | null;
  onSavingChange?: (saving: boolean) => void;
  onSkipImages?: () => void;
  onCancel: () => void;
}

const AddNewTour: React.FC<AddTourProps> = ({ onSubmit, pendingTour, onSavingChange, onSkipImages, onCancel }) => {
  const [form] = Form.useForm<TourFormValues>();
  const values = Form.useWatch([], form);
  const [saving, setSaving] = useState(false);
  const [showReadiness, setShowReadiness] = useState(false);
  const inFlight = React.useRef(false);
  const [departureList, setDepartureList] = useState<ILocation[]>([]);
  const [destinationList, setDestinationList] = useState<ILocation[]>([]);
  const [vehicleList, setVehicleList] = useState<IVehicle[]>([]);
  const [tourPriceList, setTourPriceList] = useState<ITourPrice[]>([]);
  const [referenceError, setReferenceError] = useState<string | null>(null);
  const [loadingReference, setLoadingReference] = useState(false);

  /**
   * Four independent lookups: a failure in one must not blank the other selects, but it must be
   * visible — otherwise the operator sees empty dropdowns with no hint that data failed to load.
   */
  const loadReferenceData = useCallback(async () => {
    setLoadingReference(true);
    setReferenceError(null);
    const [destinations, departures, vehicles, prices] = await Promise.allSettled([
      getAllDestinations(),
      getAllDepartures(),
      getAllVehicles(),
      getAllPrice(),
    ]);
    const failed: string[] = [];
    if (destinations.status === 'fulfilled' && destinations.value.code === 1000) setDestinationList(destinations.value.result);
    else failed.push('điểm đến');
    if (departures.status === 'fulfilled' && departures.value.code === 1000) setDepartureList(departures.value.result);
    else failed.push('điểm khởi hành');
    if (vehicles.status === 'fulfilled' && vehicles.value.code === 1000) setVehicleList(vehicles.value.result);
    else failed.push('phương tiện');
    if (prices.status === 'fulfilled' && prices.value.code === 1000) setTourPriceList(prices.value.result);
    else failed.push('bảng giá');
    setReferenceError(failed.length ? `Chưa tải được ${failed.join(', ')}. Kiểm tra kết nối rồi thử lại.` : null);
    setLoadingReference(false);
  }, []);

  useEffect(() => {
    void loadReferenceData();
  }, [loadReferenceData]);

  const handleFinish = async (values: TourFormValues) => {
    if (inFlight.current) return;
    const imageError = imageBatchError(values.files);
    if (imageError) { message.error(imageError); return; }
    if (pendingTour && !values.files?.length) { message.error('Chọn lại ảnh cần tải lên cho tour này'); return; }
    inFlight.current = true; setSaving(true); onSavingChange?.(true);
    try { if (onSubmit && await onSubmit(values)) form.resetFields(); }
    finally { inFlight.current = false; setSaving(false); onSavingChange?.(false); }
  };

  const selectedPrice = tourPriceList.find(price => price.id === values?.tourPriceId);

  return (
    <ConfigProvider theme={{ token: { controlHeight: 34 } }}>
      <Form layout="vertical" form={form} onFinish={handleFinish} disabled={saving}
        className="admin-tour-create-form" scrollToFirstError={{ focus: true }}>
        <div className="admin-tour-create-body">
          {referenceError && <Alert type="error" showIcon message={referenceError}
            action={<Button size="small" onClick={() => void loadReferenceData()} loading={loadingReference}>Tải lại</Button>} />}
          {pendingTour && <Alert type="warning" showIcon
            message={`Tour #${pendingTour.id} · ${pendingTour.tourTitle} đã được tạo`}
            description="Chọn lại ảnh để tải lên cho tour này." />}

          {!pendingTour && <>
            <div className="admin-tour-create-grid">
              <Form.Item className="admin-tour-create-wide" label="Tên tour" name="tourTitle"
                rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập tên tour.' }]}>
                <Input placeholder="VD: Đà Nẵng - Hội An - Huế" />
              </Form.Item>

              <Form.Item label="Mã chương trình" name="tourProgram"
                rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập mã chương trình.' }]}>
                <Input />
              </Form.Item>
              <Form.Item label="Combo giá" name="tourPriceId"
                rules={[{ required: true, message: 'Vui lòng chọn combo giá.' }]}>
                <Select placeholder="Chọn combo giá" optionLabelProp="label" loading={loadingReference}
                  popupMatchSelectWidth={false}>
                  {tourPriceList.map(price => (
                    <Option key={price.id} value={price.id} label={`Combo #${price.id}`}>
                      Combo #{price.id} · {formatCurrencyVND(price.adultPrice)} / người lớn
                    </Option>
                  ))}
                </Select>
              </Form.Item>

              <Form.Item label="Điểm khởi hành" name="departureLocationId"
                rules={[{ required: true, message: 'Vui lòng chọn điểm khởi hành.' }]}>
                <Select placeholder="Chọn điểm đi" loading={loadingReference}
                  options={departureList.map(item => ({ value: item.id, label: item.city }))} />
              </Form.Item>
              <Form.Item label="Điểm đến" name="destinationLocationId"
                rules={[{ required: true, message: 'Vui lòng chọn điểm đến.' }]}>
                <Select placeholder="Chọn điểm đến" loading={loadingReference}
                  options={destinationList.map(item => ({ value: item.id, label: item.city }))} />
              </Form.Item>

              <Form.Item label="Thời lượng (ngày)" name="duration"
                rules={[
                  { required: true, message: 'Vui lòng nhập thời lượng tour.' },
                  { type: 'integer', min: 1, max: 30, message: 'Thời lượng phải từ 1 đến 30 ngày.' },
                ]}>
                <InputNumber min={1} max={30} precision={0} placeholder="VD: 3" />
              </Form.Item>
              <Form.Item label="Phương tiện" name="vehicleId"
                rules={[{ required: true, message: 'Vui lòng chọn phương tiện.' }]}>
                <Select placeholder="Chọn phương tiện" loading={loadingReference}
                  options={vehicleList.map(item => ({ value: item.id, label: item.name }))} />
              </Form.Item>

            </div>
            {selectedPrice && <div className="admin-tour-create-price-summary">
              <span>Người lớn <strong>{formatCurrencyVND(selectedPrice.adultPrice)}</strong></span>
              <span>Trẻ em <strong>{formatCurrencyVND(selectedPrice.childPrice)}</strong></span>
              <span>Trẻ nhỏ <strong>{formatCurrencyVND(selectedPrice.toddlerPrice)}</strong></span>
              <span>Em bé <strong>{formatCurrencyVND(selectedPrice.infantPrice)}</strong></span>
              <span>Phụ thu <strong>{formatCurrencyVND(selectedPrice.singleSupplementPrice)}</strong></span>
            </div>}
            <Form.Item label="Mô tả" name="description"
              rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập mô tả tour.' }]}>
              <TextArea rows={2} placeholder="Giới thiệu ngắn gọn về tour…" />
            </Form.Item>
          </>}

          <Form.Item label="Hình ảnh tour" name="files" valuePropName="fileList"
            getValueFromEvent={(event) => event.fileList}>
            <Upload.Dragger accept="image/jpeg,image/png,image/webp" maxCount={10} multiple
              beforeUpload={file => {
                const error = imageFileError(file);
                if (error) { message.error(error); return Upload.LIST_IGNORE; }
                return false;
              }}>
              <div className="admin-tour-upload-caption">
                <InboxOutlined aria-hidden />
                <div><strong>Kéo ảnh vào đây hoặc bấm để chọn</strong><small>Tối đa 10 ảnh · 5 MB/ảnh · JPEG, PNG, WebP</small></div>
              </div>
            </Upload.Dragger>
          </Form.Item>

          {!pendingTour && showReadiness && <TourContentReadiness title={values?.tourTitle} program={values?.tourProgram}
              duration={values?.duration} adultPrice={selectedPrice?.adultPrice}
              departureCity={departureList.find(city => city.id === values?.departureLocationId)?.city}
              hasPhoto={!!values?.files?.length} hasItinerary={false} hasOpenDeparture={false} />}
        </div>

        <div className="admin-tour-create-footer">
          {!pendingTour && <Button type="link" className="admin-tour-create-check" aria-expanded={showReadiness}
            onClick={() => setShowReadiness(current => !current)}>Kiểm tra nội dung</Button>}
          <Button onClick={pendingTour ? onSkipImages : onCancel}>
            {pendingTour ? 'Bổ sung ảnh sau' : 'Hủy'}
          </Button>
          <Button type="primary" icon={<SaveOutlined />} loading={saving} htmlType="submit">
            {pendingTour ? 'Thử tải lại ảnh' : 'Lưu tour'}
          </Button>
        </div>
      </Form>
    </ConfigProvider>
  );
};

export default AddNewTour;
