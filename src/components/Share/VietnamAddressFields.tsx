import { Input, Select } from 'antd';
import { provinces, type AddressDraft } from '@/utils/vietnamAddress';

export default function VietnamAddressFields({
  value,
  onChange,
  id,
  layout = 'stack',
}: {
  value?: AddressDraft;
  onChange?: (value: AddressDraft) => void;
  id?: string;
  layout?: 'stack' | 'grid';
}) {
  const province = provinces.find(item => item.value === value?.province);
  const ward = province?.wards.find(item => item.value === value?.ward);

  const handleProvinceChange = (nextProvince?: number) => {
    // Đổi tỉnh/thành phố: xóa cả xã/phường và địa chỉ chi tiết để tránh địa chỉ ảo
    onChange?.({ province: nextProvince, ward: undefined, street: '' });
  };

  const handleWardChange = (nextWard?: number) => {
    // Đổi xã/phường: xóa địa chỉ chi tiết để tránh địa chỉ ảo
    onChange?.({ province: province?.value, ward: nextWard, street: '' });
  };

  const handleStreetChange = (street: string) => {
    onChange?.({ province: province?.value, ward: ward?.value, street });
  };

  if (layout === 'grid') {
    return (
      <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
        <div className="min-w-0">
          <div className="mb-1.5 text-sm font-medium text-[#1F2937]">Tỉnh / Thành phố</div>
          <Select
            id={id}
            allowClear
            className="w-full [&_.ant-select-selector]:!h-[40px] [&_.ant-select-selector]:!rounded-[10px]"
            aria-label="Tỉnh hoặc thành phố"
            placeholder="Chọn tỉnh/thành phố"
            showSearch
            optionFilterProp="label"
            options={provinces}
            value={province?.value}
            onChange={handleProvinceChange}
          />
        </div>
        <div className="min-w-0">
          <div className="mb-1.5 text-sm font-medium text-[#1F2937]">Phường / Xã</div>
          <Select
            allowClear
            className="w-full [&_.ant-select-selector]:!h-[40px] [&_.ant-select-selector]:!rounded-[10px]"
            aria-label="Xã hoặc phường"
            placeholder="Chọn phường/xã"
            showSearch
            optionFilterProp="label"
            options={province?.wards ?? []}
            value={ward?.value}
            disabled={!province}
            onChange={handleWardChange}
          />
        </div>
        <div className="min-w-0 md:col-span-2">
          <div className="mb-1.5 text-sm font-medium text-[#1F2937]">Địa chỉ chi tiết (số nhà, tên đường)</div>
          <Input
            className="!h-[40px] !rounded-[10px]"
            aria-label="Số nhà, tên đường"
            placeholder="Nhập số nhà, tên đường"
            autoComplete="street-address"
            value={value?.street ?? ''}
            disabled={!ward}
            maxLength={255}
            onChange={event => handleStreetChange(event.target.value)}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Select
        id={id}
        allowClear
        aria-label="Tỉnh hoặc thành phố"
        placeholder="Chọn tỉnh/thành phố"
        showSearch
        optionFilterProp="label"
        options={provinces}
        value={province?.value}
        onChange={handleProvinceChange}
      />
      <Select
        allowClear
        aria-label="Xã hoặc phường"
        placeholder="Chọn xã/phường"
        showSearch
        optionFilterProp="label"
        options={province?.wards ?? []}
        value={ward?.value}
        disabled={!province}
        onChange={handleWardChange}
      />
      <Input
        aria-label="Số nhà, tên đường"
        placeholder="Nhập số nhà, tên đường"
        autoComplete="street-address"
        value={value?.street ?? ''}
        disabled={!ward}
        maxLength={255}
        onChange={event => handleStreetChange(event.target.value)}
      />
    </div>
  );
}
