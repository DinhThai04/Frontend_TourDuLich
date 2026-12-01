import { Button, Dropdown, Space } from 'antd';
import { MoreOutlined } from '@ant-design/icons';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

type Action = { key: string; label: ReactNode; onClick: () => void; disabled?: boolean; danger?: boolean; icon?: ReactNode };
export default function RowActions({ subject, href, onDetails, primary, items = [] }: {
  subject: string; href?: string; onDetails?: () => void; primary?: Omit<Action, 'key'> & { accent?: boolean }; items?: Action[];
}) {
  const single = !primary && items.length === 1 ? items[0] : undefined;
  return <Space size={8} className="admin-row-actions">
    {primary && <Button className="admin-row-primary" type={primary.accent ? 'primary' : 'default'} size="small"
      onClick={primary.onClick} disabled={primary.disabled} danger={primary.danger}>{primary.label}</Button>}
    {href ? <Link className="ant-btn ant-btn-default admin-row-detail" to={href}>Chi tiết</Link>
      : onDetails && <Button className="admin-row-detail" onClick={onDetails}>Chi tiết</Button>}
    {single && <Button className="admin-row-detail" disabled={single.disabled} danger={single.danger} onClick={single.onClick}>{single.label}</Button>}
    {items.length > 0 && !single && <Dropdown menu={{ items }} trigger={['click']} placement="bottomRight" rootClassName="admin-row-menu" getPopupContainer={trigger => trigger.ownerDocument.body} align={{ offset: [0, 4] }}>
      <Button type="text" size="small" aria-label={`Thao tác ${subject}`} icon={<MoreOutlined />} title={`Thao tác ${subject}`} />
    </Dropdown>}
  </Space>;
}
