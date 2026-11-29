import { useEffect, useState } from 'react';
import {
  Alert,
  Avatar,
  Button,
  DatePicker,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Spin,
  Tag,
  message,
} from 'antd';
import { Award, CalendarOff, Globe, Phone, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import type { Dayjs } from 'dayjs';
import { GuideStatusPill } from '@/components/Guide/GuideStatusPill';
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

  const parsedLanguages = (() => {
    const p = profileQuery.data;
    if (!p) return [];
    if (Array.isArray(p.languages) && p.languages.length) return p.languages;
    if (p.languagesJson) {
      try {
        const parsed = JSON.parse(p.languagesJson);
        if (Array.isArray(parsed)) return parsed.map(String);
      } catch {
        // Bỏ qua chuỗi JSON không hợp lệ
      }
    }
    return [];
  })();

  useEffect(() => {
    if (!profileQuery.data) return;
    profileForm.setFieldsValue({
      publicPhone: profileQuery.data.publicPhone ?? '',
      avatarUrl: profileQuery.data.avatarUrl ?? '',
      languages: parsedLanguages,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
  const fullName = profile?.fullName || profile?.name || 'Hướng dẫn viên';

  return (
    <section className="space-y-5">
      <div>
        <h1 className="m-0 text-2xl font-bold tracking-tight text-[#103D36]">Hồ sơ Hướng dẫn viên</h1>
        <p className="mb-0 mt-1 text-sm text-[#526477]">
          Quản lý thông tin thẻ hành nghề, liên hệ hiển thị cho khách và lịch nghỉ phép.
        </p>
      </div>

      {profileQuery.error && <Alert showIcon type="error" message={profileQuery.error} />}
      {profileQuery.loading && !profile && (
        <div className="gc-card py-14 text-center"><Spin /></div>
      )}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
        {/* Left: Identity & Availability Card */}
        {profile && (
          <aside className="gc-card overflow-hidden lg:sticky lg:top-[84px]">
            <div className="gc-cover-fallback px-5 py-6 text-center">
              <Avatar
                size={72}
                src={profile.avatarUrl || undefined}
                style={{
                  backgroundColor: '#FFFFFF',
                  color: '#103D36',
                  fontSize: 28,
                  fontWeight: 700,
                  border: '3px solid rgba(255,255,255,0.6)',
                }}
              >
                {fullName.trim().charAt(0).toUpperCase()}
              </Avatar>
              <h2 className="m-0 mt-3 text-lg font-bold text-white break-words">{fullName}</h2>
              <div className="gc-num mt-1 text-xs font-medium text-[#C3E3DA]">
                {profile.guideCode || `HDV #${profile.id}`}
              </div>
              {statusMeta && (
                <div className="mt-3">
                  <GuideStatusPill tone={statusMeta.tone}>{statusMeta.label}</GuideStatusPill>
                </div>
              )}
            </div>

            <div className="space-y-3 p-5 text-sm">
              <div className="flex items-center justify-between gap-2 border-b border-[#EEF3F1] pb-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs text-[#64748B]">
                  <Phone size={13} className="text-[#167D70]" aria-hidden="true" />
                  SĐT công khai
                </span>
                <strong className="gc-num text-xs text-[#172B36]">{profile.publicPhone || 'Chưa cập nhật'}</strong>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-[#EEF3F1] pb-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs text-[#64748B]">
                  <Award size={13} className="text-[#167D70]" aria-hidden="true" />
                  Hạng thẻ
                </span>
                <strong className="text-xs text-[#172B36]">
                  {profile.licenseType ? LICENSE_TYPE_LABELS[profile.licenseType] : '—'}
                </strong>
              </div>
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 text-xs text-[#64748B]">
                  <Globe size={13} className="text-[#167D70]" aria-hidden="true" />
                  Ngoại ngữ
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {parsedLanguages.length ? (
                    parsedLanguages.map(lang => <Tag key={lang} className="mr-0">{lang}</Tag>)
                  ) : (
                    <span className="text-xs text-[#64748B]">Chưa cập nhật</span>
                  )}
                </div>
              </div>
            </div>
          </aside>
        )}

        {/* Right: Grouped License Details, Editable Contact, Unavailability */}
        <div className="min-w-0 space-y-5">
          {profile && (
            <>
              <div className="gc-card p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <ShieldCheck size={18} className="text-[#167D70]" aria-hidden="true" />
                  <h3 className="m-0 text-base font-bold text-[#103D36]">
                    Thông tin thẻ hành nghề (chỉ đọc)
                  </h3>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-[#E2EAE7] bg-[#FAF9F6] px-4 py-3">
                    <div className="text-xs text-[#64748B]">Số thẻ hướng dẫn viên</div>
                    <div className="gc-num mt-0.5 text-sm font-semibold text-[#172B36]">{profile.licenseNo || '—'}</div>
                  </div>
                  <div className="rounded-xl border border-[#E2EAE7] bg-[#FAF9F6] px-4 py-3">
                    <div className="text-xs text-[#64748B]">Loại thẻ</div>
                    <div className="mt-0.5 text-sm font-semibold text-[#172B36]">
                      {profile.licenseType ? LICENSE_TYPE_LABELS[profile.licenseType] : '—'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#E2EAE7] bg-[#FAF9F6] px-4 py-3">
                    <div className="text-xs text-[#64748B]">Ngày hết hạn thẻ</div>
                    <div className="gc-num mt-0.5 text-sm font-semibold text-[#172B36]">
                      {profile.licenseExpiry ? formatAdminDatetime(profile.licenseExpiry) : '—'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#E2EAE7] bg-[#FAF9F6] px-4 py-3">
                    <div className="text-xs text-[#64748B]">Chuyên tuyến</div>
                    <div className="mt-0.5 text-sm font-semibold text-[#172B36] break-words">
                      {profile.specialties || '—'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="gc-card p-5 space-y-4">
                <h3 className="m-0 text-base font-bold text-[#103D36]">Thông tin cá nhân có thể cập nhật</h3>
                <Form form={profileForm} layout="vertical" onFinish={values => void handleSaveProfile(values)}>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Form.Item name="publicPhone" label="Số điện thoại công khai (hiển thị cho khách trước 24h)">
                      <Input maxLength={20} placeholder="Ví dụ: 0901234567" />
                    </Form.Item>
                    <Form.Item name="avatarUrl" label="Đường dẫn ảnh đại diện">
                      <Input maxLength={500} placeholder="https://..." />
                    </Form.Item>
                  </div>
                  <Form.Item name="languages" label="Ngoại ngữ sử dụng">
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
              </div>
            </>
          )}

          {/* Unavailability / Leave Schedule */}
          <div className="gc-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarOff size={18} className="text-[#167D70]" aria-hidden="true" />
                <h3 className="m-0 text-base font-bold text-[#103D36]">Lịch nghỉ phép / Không sẵn sàng</h3>
              </div>
              <Button type="primary" size="small" icon={<Plus size={14} />} onClick={() => setUnavailModalOpen(true)}>
                Đăng ký lịch nghỉ
              </Button>
            </div>

            {unavailQuery.error && <Alert showIcon type="error" message={unavailQuery.error} />}

            {unavailQuery.loading ? (
              <div className="py-6 text-center"><Spin /></div>
            ) : (unavailQuery.data ?? []).length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có lịch nghỉ nào được đăng ký." />
            ) : (
              <ul className="m-0 list-none divide-y divide-[#EEF3F1] p-0">
                {(unavailQuery.data ?? []).map(item => (
                  <li key={item.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <div className="gc-num text-sm font-semibold text-[#103D36]">
                        {formatAdminDatetime(item.startAt)} → {formatAdminDatetime(item.endAt)}
                      </div>
                      {item.reason && <div className="mt-0.5 text-xs text-[#526477] break-words">{item.reason}</div>}
                    </div>
                    <Popconfirm
                      title="Hủy lịch nghỉ này?"
                      okText="Xác nhận"
                      cancelText="Hủy"
                      onConfirm={() => void handleDeleteUnavailability(item.id)}
                    >
                      <Button type="text" danger size="small" icon={<Trash2 size={14} />}>
                        Hủy
                      </Button>
                    </Popconfirm>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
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
