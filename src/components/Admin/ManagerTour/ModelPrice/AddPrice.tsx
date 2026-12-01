import type { PriceFormValues } from '@/types/adminForms';
import React, { useState } from 'react';
import { Form, InputNumber, Button, Space } from 'antd';
import { PlusOutlined } from '@ant-design/icons';

interface AddPriceProps {
  onSubmit?: (values: PriceFormValues) => Promise<void> | void;
}

const AddPrice: React.FC<AddPriceProps> = ({ onSubmit }) => {
  const [form] = Form.useForm<PriceFormValues>();
  const [submitting, setSubmitting] = useState(false);

  const handleFinish = async (values: PriceFormValues) => {
    // Enter in a field and the button both submit; a second write is never wanted.
    if (submitting) return;
    setSubmitting(true);
    try {
      await onSubmit?.(values);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Form
      form={form}
      layout="vertical"
      onFinish={handleFinish}
      size="middle"
      autoComplete="off"
    >
      <Form.Item
        label="Giá người lớn"
        name="adultPrice"
        rules={[{ required: true, message: 'Vui lòng giá người lớn' }]}
      >
        <InputNumber<number> min={0} precision={0} style={{ width: '100%' }} />
      </Form.Item>
      <Form.Item
        label="Giá trẻ em"
        name="childPrice"
        rules={[{ required: true, message: 'Vui lòng giá trẻ em' }]}
      >
        <InputNumber<number> min={0} precision={0} style={{ width: '100%' }} />
      </Form.Item>
      <Form.Item
        label="Giá trẻ nhỏ"
        name="toddlerPrice"
        rules={[{ required: true, message: 'Vui lòng giá trẻ nhỏ' }]}
      >
        <InputNumber<number> min={0} precision={0} style={{ width: '100%' }} />
      </Form.Item>
      <Form.Item
        label="Giá em bé"
        name="infantPrice"
        rules={[{ required: true, message: 'Vui lòng giá em bé ' }]}
      >
        <InputNumber<number> min={0} precision={0} style={{ width: '100%' }} />
      </Form.Item>
      <Form.Item
        label="Giá phụ thu phòng đơn"
        name="singleSupplementPrice"
        rules={[{ required: true, message: 'Vui lòng giá phụ thu phòng đơn' }]}
      >
        <InputNumber<number> min={0} precision={0} style={{ width: '100%' }} />
      </Form.Item>

      <Form.Item className="admin-price-form-footer">
        <Space>
          <Button htmlType="reset">Làm mới</Button>
          <Button type="primary" htmlType="submit" icon={<PlusOutlined />} loading={submitting}>
            Thêm
          </Button>
        </Space>
      </Form.Item>
    </Form>
);
};

export default AddPrice;
