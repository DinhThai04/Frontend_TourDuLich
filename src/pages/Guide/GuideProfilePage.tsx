import { useEffect, useState } from 'react';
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
  Popconfirm,
  Select,
  Spin,
  Typography,
  message,
} from 'antd';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import type { Dayjs } from 'dayjs';
import { AdminStatus } from '@/components/Admin/Shared/AdminStatus';
import { formatAdminDatetime } from '@/components/Admin/Shared/adminDate';
import { GUIDE_AVAILABILITY_LABELS, LICENSE_TYPE_LABELS } from '@/constants/hdvLabels';
import { useApiQuery } from '@/hooks';
import { guideServices } from '@/services/guideServices';
import { errorMessage } from '@/utils/errors';

const LANGUAGE_OPTIONS = ['Tiếng Việt', 'Tiếng Anh', 'Tiếng Trung', 'Tiếng Nhật', 'Tiếng Hàn', 'Tiếng Pháp'];

export default function GuideProfilePage() {
  const [profileForm] = Form.useForm<{ publicPhone: string; avatarUrl: string; languages: string[] }>();
  const [unavailForm] = Form.useForm<{ range: [Dayjs, Dayjs]; reason: string }>();
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingUnavail, setSavingUnavail] = useState(false);
  const [unavailModalOpen, setUnavailModalOpen] = useState(false);

  const profileQuery = useApiQuery(async () => {
    const response = await guideServices.getMe();
    if (response.code !== 1000 || !response.result) throw new Error(response.message || 'Chưa tải được hồ sơ hướng dẫn viên.');
    return response.result;
  });

  const unavailQuery = useApiQuery(async () => {
    const response = await guideServices.listMyUnavailability();
    if (response.code !== 1000) throw new Error(response.message || 'Chưa tải được lịch nghỉ.');
    return response.result ?? [];
  });

  useEffect(() => {
    if (!profileQuery.data) return;
    let parsedLanguages = profileQuery.data.languages ?? [];
    if (!parsedLanguages.length && profileQuery.data.languagesJson) {
      try {
        const parsed = JSON.parse(profileQuery.data.languagesJson);
        if (Array.isArray(parsed)) parsedLanguages = parsed.map(String);
      } catch {
        // Bỏ qua chuỗi JSON không hợp lệ
      }
    }
    profileForm.setFieldsValue({
      publicPhone: profileQuery.data.publicPhone ?? '',
      avatarUrl: profileQuery.data.avatarUrl ?? '',
      languages: parsedLanguages,
    });
  }, [profileQuery.data, profileForm]);

  const handleSaveProfile = async (values: { publicPhone: string; avatarUrl: string; languages: string[] }) => {
    setSavingProfile(true);
    try {
      const response = await guideServices.updateMe({
        publicPhone: values.publicPhone?.trim() || undefined,
        avatarUrl: values.avatarUrl?.trim() || undefined,
        languages: values.languages ?? [],
      });
      if (response.code !== 1000) throw new Error(response.message || 'Chưa cập nhật được hồ sơ.');
      message.success('Đã cập nhật thông tin hồ sơ.');
      await profileQuery.refresh();
    } catch (failure) {
      message.error(errorMessage(failure, 'Chưa cập nhật được hồ sơ.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddUnavailability = async () => {
    try {
      const values = await unavailForm.validateFields();
      setSavingUnavail(true);
      const [start, end] = values.range;
      const response = await guideServices.createMyUnavailability({
        startAt: start.format('YYYY-MM-DDTHH:mm:ss'),
        endAt: end.format('YYYY-MM-DDTHH:mm:ss'),
        reason: values.reason.trim(),
      });
      if (response.code !== 1000) throw new Error(response.message || 'Chưa đăng ký được lịch nghỉ.');
      message.success('Đã đăng ký lịch nghỉ.');
      unavailForm.resetFields();
      setUnavailModalOpen(false);
      await unavailQuery.refresh();
    } catch (failure) {
      if (failure && typeof failure === 'object' && 'errorFields' in failure) return;
      message.error(errorMessage(failure, 'Chưa đăng ký được lịch nghỉ.'));
    } finally {
      setSavingUnavail(false);
    }
  };

  const handleDeleteUnavailability = async (id: number) => {
    try {
      const response = await guideServices.deleteMyUnavailability(id);
      if (response.code !== 1000) throw new Error(response.message || 'Chưa xóa được lịch nghỉ.');
      message.success('Đã hủy lịch nghỉ.');
      await unavailQuery.refresh();
    } catch (failure) {
      message.error(errorMessage(failure, 'Chưa xóa được lịch nghỉ.'));
    }
  };

  const profile = profileQuery.data;
  const statusMeta = profile?.availabilityStatus ? GUIDE_AVAILABILITY_LABELS[profile.availabilityStatus] : undefined;

  return (
    <section className="space-y-4">
      <div>
        <Typography.Title level={3} className="!mb-0 !text-[#134E48]">
          Hồ sơ Hướng dẫn viên
        </Typography.Title>
        <Typography.Text type="secondary">
          Xem thông tin thẻ hành nghề, cập nhật liên hệ công khai và quản lý lịch nghỉ phép.
        </Typography.Text>
      </div>

      {profileQuery.error && <Alert showIcon type="error" message={profileQuery.error} />}
      {profileQuery.loading && !profile && (
        <Card><Spin /></Card>
      )}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        <div className="min-w-0 space-y-4">
          {profile && (
            <>
              <Card title="Thông tin thẻ hành nghề (chỉ đọc)">
                <Descriptions
                  bordered
                  size="small"
                  column={1}
                  labelStyle={{ width: 170, whiteSpace: 'nowrap', fontWeight: 500 }}
                  contentStyle={{ wordBreak: 'normal' }}
                >
                  <Descriptions.Item label="Mã HDV">{profile.guideCode || `#${profile.id}`}</Descriptions.Item>
                  <Descriptions.Item label="Họ và tên">{profile.fullName || profile.name || '—'}</Descriptions.Item>
                  <Descriptions.Item label="Số thẻ HDV">{profile.licenseNo || '—'}</Descriptions.Item>
                  <Descriptions.Item label="Loại thẻ">
                    {profile.licenseType ? LICENSE_TYPE_LABELS[profile.licenseType] : '—'}
                  </Descriptions.Item>
                  <Descriptions.Item label="Hạn thẻ">
                    {profile.licenseExpiry ? formatAdminDatetime(profile.licenseExpiry) : '—'}
                  </Descriptions.Item>
                  <Descriptions.Item label="Trạng thái sẵn sàng">
                    {statusMeta ? <AdminStatus tone={statusMeta.tone}>{statusMeta.label}</AdminStatus> : '—'}
                  </Descriptions.Item>
                  <Descriptions.Item label="Chuyên tuyến">
                    {profile.specialties || '—'}
                  </Descriptions.Item>
                </Descriptions>
              </Card>

              <Card title="Thông tin cá nhân có thể cập nhật">
                <Form form={profileForm} layout="vertical" onFinish={values => void handleSaveProfile(values)}>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Form.Item name="publicPhone" label="Số điện thoại công khai">
                      <Input maxLength={20} placeholder="Ví dụ: 0901234567" />
                    </Form.Item>
                    <Form.Item name="avatarUrl" label="Đường dẫn ảnh đại diện">
                      <Input maxLength={500} placeholder="https://..." />
                    </Form.Item>
                  </div>
                  <Form.Item name="languages" label="Ngoại ngữ">
                    <Select
                      mode="tags"
                      placeholder="Chọn hoặc nhập ngoại ngữ"
                      options={LANGUAGE_OPTIONS.map(lang => ({ value: lang, label: lang }))}
                    />
                  </Form.Item>
                  <div className="flex justify-end">
                    <Button type="primary" htmlType="submit" loading={savingProfile}>
                      Lưu thay đổi
                    </Button>
                  </div>
                </Form>
              </Card>
            </>
          )}
        </div>

        <Card
          title="Lịch nghỉ phép / Không sẵn sàng"
          extra={
            <Button type="primary" size="small" icon={<PlusOutlined />} onClick={() => setUnavailModalOpen(true)}>
              Đăng ký lịch nghỉ
            </Button>
          }
        >
          {unavailQuery.error && <Alert showIcon type="error" message={unavailQuery.error} className="mb-3" />}
          <List
            loading={unavailQuery.loading}
            dataSource={unavailQuery.data ?? []}
            rowKey="id"
            locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có lịch nghỉ nào." /> }}
            renderItem={item => (
              <List.Item
                actions={[
                  <Popconfirm
                    key="delete"
                    title="Hủy lịch nghỉ này?"
                    okText="Xác nhận"
                    cancelText="Hủy"
                    onConfirm={() => void handleDeleteUnavailability(item.id)}
                  >
                    <Button type="text" danger size="small" icon={<DeleteOutlined />}>
                      Hủy
                    </Button>
                  </Popconfirm>,
                ]}
              >
                <div className="min-w-0">
                  <div className="font-medium text-[#134E48]">
                    {formatAdminDatetime(item.startAt)} → {formatAdminDatetime(item.endAt)}
                  </div>
                  {item.reason && <div className="text-xs text-[#64748B] break-words">{item.reason}</div>}
                </div>
              </List.Item>
            )}
          />
        </Card>
      </div>

      <Modal
        title="Đăng ký lịch nghỉ phép"
        open={unavailModalOpen}
        onCancel={() => setUnavailModalOpen(false)}
        footer={[
          <Button key="cancel" onClick={() => setUnavailModalOpen(false)}>Hủy</Button>,
          <Button key="save" type="primary" loading={savingUnavail} onClick={() => void handleAddUnavailability()}>
            Lưu
          </Button>,
        ]}
      >
        <Form form={unavailForm} layout="vertical">
          <Form.Item name="range" label="Thời gian nghỉ" rules={[{ required: true, message: 'Chọn khoảng thời gian nghỉ' }]}>
            <DatePicker.RangePicker showTime format="DD/MM/YYYY HH:mm" className="w-full" />
          </Form.Item>
          <Form.Item name="reason" label="Lý do" rules={[{ required: true, whitespace: true, message: 'Nhập lý do nghỉ' }]}>
            <Input.TextArea rows={3} maxLength={500} placeholder="Nhập lý do nghỉ phép hoặc bận lịch..." />
          </Form.Item>
        </Form>
      </Modal>
    </section>
  );
}
