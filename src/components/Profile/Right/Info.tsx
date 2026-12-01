import { errorMessage } from '@/utils/errors';
import type { RootState } from '@/store';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { LockOutlined, SaveOutlined } from '@ant-design/icons';
import { Button, DatePicker, Form, Input, message } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useEffect, useState } from 'react';
import ModalChangePW from './ModalChangePW';
import type { IUserUpdate } from '@/types/User';
import { uploadProfile } from '@/store/slices/authSlice';

import VietnamAddressFields from '@/components/Share/VietnamAddressFields';
import {
  formatVietnamAddress,
  parseVietnamAddress,
  validateVietnamAddress,
  type AddressDraft,
} from '@/utils/vietnamAddress';
import { vietnamesePhone } from '@/utils/contactValidation';

type ProfileForm = IUserUpdate & {
  email: string;
  addressDraft?: AddressDraft;
  dob?: Dayjs | null;
};

const Info = () => {
  const [openModal, setOpenModal] = useState(false);
  const dispatch = useAppDispatch();
  const { user, loading } = useAppSelector((state: RootState) => state.auth);
  const [form] = Form.useForm<ProfileForm>();
  const phone = Form.useWatch('phone', form);
  const addressDraft = Form.useWatch('addressDraft', form);
  const dob = Form.useWatch('dob', form);

  const currentAddress = user?.address ?? '';
  const formattedDraft = formatVietnamAddress(addressDraft) ?? '';
  const addressChanged = formattedDraft !== '' && formattedDraft !== currentAddress;
  const dobString = dob ? dob.format('YYYY-MM-DD') : '';
  const currentDob = user?.dateOfBirth ? String(user.dateOfBirth).slice(0, 10) : '';
  const dobChanged = dobString !== '' && dobString !== currentDob;
  const isDirty = (phone ?? '').trim() !== (user?.phone ?? '').trim() || addressChanged || dobChanged;

  useEffect(() => {
    if (user) {
      form.setFieldsValue({
        username: user.username,
        email: user.email,
        phone: user.phone,
        dob: user.dateOfBirth ? dayjs(user.dateOfBirth) : null,
        addressDraft: parseVietnamAddress(user.address),
        file: undefined,
      });
    }
  }, [user, form]);

  const onFinish = async (values: ProfileForm) => {
    if (loading || !isDirty || !user) return;
    const newPhone = (values.phone || '').trim();
    const changedPhone = newPhone === (user.phone ?? '').trim() ? undefined : newPhone;
    const nextAddress = formatVietnamAddress(values.addressDraft);
    const changedAddress = nextAddress && nextAddress !== currentAddress ? nextAddress : undefined;
    const nextDob = values.dob ? values.dob.format('YYYY-MM-DD') : undefined;
    const changedDob = nextDob && nextDob !== currentDob ? nextDob : undefined;

    if (!changedPhone && !changedAddress && !changedDob) return;

    try {
      const updatedUser = await dispatch(
        uploadProfile({
          data: { phone: changedPhone, address: changedAddress, dateOfBirth: changedDob },
          userId: user.id,
        })
      ).unwrap();
      message.success('Cập nhật thông tin tài khoản thành công!');
      form.setFieldsValue({
        username: updatedUser.username,
        email: updatedUser.email,
        phone: updatedUser.phone,
        dob: updatedUser.dateOfBirth ? dayjs(updatedUser.dateOfBirth) : null,
        addressDraft: parseVietnamAddress(updatedUser.address),
      });
    } catch (error: unknown) {
      message.error(errorMessage(error, 'Cập nhật thất bại.'));
    }
  };

  const parsedCurrent = parseVietnamAddress(currentAddress);

  return (
    <div className="rounded-[16px] border border-[#E5E7EB] bg-white p-6 shadow-[0_1px_2px_rgba(16,24,40,.04),0_8px_24px_rgba(16,24,40,.06)]">
      <div className="mb-6">
        <h1 className="m-0 text-[22px] font-semibold leading-[28px] text-[#1F2937]">Thông tin tài khoản</h1>
        <p className="mb-0 mt-1 text-sm text-[#6B7280]">Quản lý thông tin liên hệ, ngày sinh và bảo mật cho tài khoản của bạn.</p>
      </div>

      <Form
        form={form}
        layout="vertical"
        onFinish={onFinish}
        className="w-full"
      >
        <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
          <Form.Item
            label={<span className="text-sm font-medium text-[#1F2937]">Email</span>}
            name="email"
            extra={<span className="text-xs text-[#6B7280]">Không thể thay đổi</span>}
          >
            <Input
              disabled
              suffix={<LockOutlined className="text-[#6B7280]" />}
              className="!h-[40px] !rounded-[10px] !bg-[#F3F4F6] !text-[#6B7280]"
            />
          </Form.Item>

          <Form.Item
            label={<span className="text-sm font-medium text-[#1F2937]">Tên tài khoản</span>}
            name="username"
            extra={<span className="text-xs text-[#6B7280]">Không thể thay đổi</span>}
          >
            <Input
              disabled
              suffix={<LockOutlined className="text-[#6B7280]" />}
              className="!h-[40px] !rounded-[10px] !bg-[#F3F4F6] !text-[#6B7280]"
            />
          </Form.Item>

          <Form.Item
            label={<span className="text-sm font-medium text-[#1F2937]">Số điện thoại</span>}
            name="phone"
            validateTrigger="onBlur"
            rules={[
              { required: !!user?.phone, message: 'Vui lòng nhập số điện thoại.' },
              {
                pattern: vietnamesePhone,
                message: 'Số điện thoại bắt đầu bằng 0 và có 10–11 chữ số.',
              },
            ]}
          >
            <Input placeholder="VD: 0912345678" className="!h-[40px] !rounded-[10px]" />
          </Form.Item>

          <Form.Item
            label={<span className="text-sm font-medium text-[#1F2937]">Ngày sinh</span>}
            name="dob"
          >
            <DatePicker
              format="DD/MM/YYYY"
              placeholder="Chọn ngày sinh"
              disabledDate={current => !!current && current.isAfter(dayjs().endOf('day'))}
              className="!h-[40px] w-full !rounded-[10px]"
            />
          </Form.Item>

          <div className="min-w-0 md:col-span-2">
            {currentAddress && !parsedCurrent.ward && (
              <p className="mb-2 break-words text-xs text-[#6B7280]">
                Địa chỉ đang lưu · {currentAddress}
              </p>
            )}
            <Form.Item
              name="addressDraft"
              className="mb-0"
              rules={[
                {
                  validator: async (_, val?: AddressDraft) => {
                    const hasAny = !!(val?.province || val?.ward || val?.street?.trim());
                    if (!hasAny && !currentAddress) return;
                    if (!addressChanged && currentAddress && !parsedCurrent.ward) return;
                    await validateVietnamAddress(_, val);
                  },
                },
              ]}
              validateTrigger="onSubmit"
            >
              <VietnamAddressFields layout="grid" />
            </Form.Item>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-[#E5E7EB] pt-5">
          <Button
            type="primary"
            htmlType="submit"
            icon={<SaveOutlined />}
            loading={loading}
            disabled={!isDirty}
            className={
              isDirty
                ? '!h-[40px] !rounded-[10px] !bg-[#1F7A6E] hover:!bg-[#176258]'
                : '!h-[40px] !rounded-[10px] !border-[#E5E7EB] !bg-[#E5E7EB] !text-[#9CA3AF]'
            }
          >
            Lưu thay đổi
          </Button>
        </div>
      </Form>

      <section aria-labelledby="profile-security" className="mt-6 border-t border-[#E5E7EB] pt-5">
        <h2 id="profile-security" className="m-0 text-base font-semibold text-[#1F2937]">Bảo mật tài khoản</h2>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#E5E7EB] p-4">
          <div>
            <strong className="text-sm">Mật khẩu đăng nhập</strong>
            <p className="mb-0 mt-1 text-sm text-[#6B7280]">Sau khi đổi mật khẩu, bạn cần đăng nhập lại.</p>
          </div>
          <Button icon={<LockOutlined />} onClick={() => setOpenModal(true)}>Đổi mật khẩu</Button>
        </div>
      </section>
      <ModalChangePW visible={openModal} onClose={() => setOpenModal(false)} />
    </div>
  );
};

export default Info;
