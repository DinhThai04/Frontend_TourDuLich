import { useState } from 'react';
import { Alert, Button, Checkbox, Drawer, Empty, Input, Modal, Skeleton, message } from 'antd';
import { CheckOutlined, LockOutlined, MinusOutlined, PlusOutlined, SaveOutlined } from '@ant-design/icons';
import { ALL_PERMISSIONS as P } from '@/config/permissions';
import { useHasPermission } from '@/config/useHasPermission';
import { useApiQuery } from '@/hooks';
import { getPermissions } from '@/services/permissionService';
import { getRoleById, getRoles, updateRole } from '@/services/rolesServices';
import type { Permission } from '@/types/Permission';
import { errorMessage } from '@/utils/errors';
import ModalAddNewRole from '@/components/Admin/ManagerTour/ModelRole/ModalAddNewRole';

const moduleLabels: Record<string, string> = {
  AUTH: 'Xác thực', USERS: 'Người dùng', ROLES: 'Vai trò', PERMISSIONS: 'Quyền hạn',
  TOURS: 'Tour', TOUR_DEPARTURES: 'Lịch khởi hành', ITINERARIES: 'Lịch trình',
  LOCATIONS: 'Địa điểm', PRICE: 'Bảng giá', BOOKINGS: 'Đặt chỗ', INVOICES: 'Hóa đơn',
  REVIEWS: 'Đánh giá', RECONCILIATION: 'Đối soát', BOOKING_CHANGES: 'Đổi lịch và hỗ trợ',
  OPERATIONS: 'Vận hành',
};

const labelFor = (module: string) => moduleLabels[module] ?? module;
const permissionLabels: Record<string, string> = {
  REVIEWS_GET_LIST: 'Xem danh sách đánh giá trong quản trị',
  REVIEWS_GET_BY_TOUR: 'Xem đánh giá của một tour',
  TOUR_GUIDE_OPERATE: 'Vận hành các chuyến được phân công',
  DEPARTURES_OPERATE: 'Điều hành chuyến khởi hành',
  GUIDES_READ: 'Xem danh sách hướng dẫn viên',
  GUIDES_MANAGE: 'Quản lý hồ sơ hướng dẫn viên',
  USERS_GET_LIST: 'Xem danh sách tài khoản',
  ROLES_UPDATE: 'Chỉnh vai trò và cấp quyền',
};
function permissionLabel(permission: Permission) {
  if (permission.name && permission.name !== permission.code) return permission.name;
  return permissionLabels[permission.code] ?? permission.name ?? permission.code;
}
const roleIds = (role: Role) => (role.permissions ?? []).map(permission => permission.id);
const sortedIds = (ids: number[]) => [...ids].sort((a, b) => a - b).join(',');

const actions = [
  { key: 'view', label: 'Xem' },
  { key: 'create', label: 'Tạo' },
  { key: 'edit', label: 'Sửa' },
  { key: 'delete', label: 'Xóa' },
  { key: 'approve', label: 'Duyệt' },
  { key: 'other', label: 'Khác' },
] as const;

function actionFor(permission: Permission): typeof actions[number]['key'] {
  const code = permission.code ?? '';
  if (/_REVIEW(?:_|$)|_APPROVE|_MODERAT/.test(code)) return 'approve';
  if (permission.method === 'GET') return 'view';
  if (permission.method === 'DELETE' || /_DELETE$|_ARCHIVE$/.test(code)) return 'delete';
  if (permission.method === 'PUT' || permission.method === 'PATCH') return 'edit';
  if (/_CREATE$|_REGISTER$/.test(code)) return 'create';
  return 'other';
}

export default function RolePermissionMatrix() {
  const canCreate = useHasPermission(P.ROLES.CREATE);
  const canUpdate = useHasPermission(P.ROLES.UPDATE);
  const canReadRole = useHasPermission(P.ROLES.GET_DETAIL);
  const canEdit = canUpdate && canReadRole;
  const [modal, modalContext] = Modal.useModal();
  const [roleId, setRoleId] = useState<number>();
  const [createOpen, setCreateOpen] = useState(false);
  const [cell, setCell] = useState<{ module: string; label: string; permissions: Permission[] }>();
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<{ roleId: number; before: number[]; chosen: Set<number> }>();
  const { data, loading, error, refresh } = useApiQuery(async () => {
    const [roles, permissions] = await Promise.all([getRoles(), getPermissions()]);
    if (roles.code !== 1000 || !roles.result) throw new Error(roles.message || 'Chưa tải được vai trò.');
    if (permissions.code !== 1000 || !permissions.result) throw new Error(permissions.message || 'Chưa tải được danh mục quyền.');
    return { roles: roles.result, permissions: permissions.result };
  });

  const role = data?.roles.find(item => item.id === roleId) ?? data?.roles[0];
  const activeDraft = draft?.roleId === role?.id ? draft : undefined;
  const granted = new Set(role ? roleIds(role) : []);
  const selected = activeDraft?.chosen ?? granted;
  const protectedRole = role?.name.trim().toLowerCase() === 'admin';
  const editable = canEdit && !protectedRole && !saving;
  const query = search.trim().toLocaleLowerCase('vi');
  const groups = new Map<string, Permission[]>();
  for (const permission of data?.permissions ?? []) {
    const group = groups.get(permission.module) ?? [];
    group.push(permission);
    groups.set(permission.module, group);
  }
  const preferredModules = ['TOURS', 'TOUR_DEPARTURES', 'ITINERARIES', 'LOCATIONS', 'PRICE', 'BOOKINGS',
    'INVOICES', 'RECONCILIATION', 'USERS', 'ROLES', 'REVIEWS'];
  const ordered = [...new Set([...preferredModules, ...groups.keys()])]
    .filter(key => groups.has(key) && (!query || labelFor(key).toLocaleLowerCase('vi').includes(query)
      || groups.get(key)?.some(permission => [permissionLabel(permission), permission.code]
        .some(value => value?.toLocaleLowerCase('vi').includes(query)))));

  const changes = [...new Set([...granted, ...selected])].filter(id => granted.has(id) !== selected.has(id));
  const added = changes.filter(id => selected.has(id)).length;

  function toggle(id: number, checked: boolean) {
    if (!role || !editable) return;
    const chosen = new Set(selected);
    if (checked) chosen.add(id);
    else chosen.delete(id);
    setDraft({ roleId: role.id, before: activeDraft?.before ?? [...granted], chosen });
  }

  function selectRole(id: number) {
    if (id === role?.id || saving) return;
    const select = () => { setDraft(undefined); setRoleId(id); };
    if (changes.length) {
      modal.confirm({ title: 'Bỏ thay đổi chưa lưu?', okText: 'Bỏ thay đổi', cancelText: 'Ở lại', onOk: select });
    } else select();
  }

  function save() {
    if (!role || !editable || !activeDraft || !changes.length) return;
    modal.confirm({
      title: `Cập nhật quyền của ${role.name}?`,
      content: `Cấp ${added} quyền, thu hồi ${changes.length - added} quyền. Tài khoản thuộc vai trò này sẽ cần đăng nhập lại.`,
      okText: 'Lưu quyền', cancelText: 'Quay lại',
      onOk: async () => {
        setSaving(true);
        try {
          const current = await getRoleById(role.id);
          if (current.code !== 1000 || !current.result) throw new Error(current.message || 'Chưa kiểm tra được vai trò.');
          const latest = current.result;
          if (sortedIds(roleIds(latest)) !== sortedIds(activeDraft.before) || latest.name !== role.name || latest.active !== role.active) {
            setDraft(undefined);
            await refresh();
            throw new Error('Vai trò vừa được cập nhật. Hãy kiểm tra quyền hiện tại rồi thao tác lại.');
          }
          const result = await updateRole({
            id: latest.id, name: latest.name, description: latest.description, active: latest.active,
            permissions: [...activeDraft.chosen].map(id => ({ id })),
          });
          if (result.code !== 1000) throw new Error(result.message || 'Chưa lưu được quyền.');
          setDraft(undefined);
          await refresh();
          message.success('Đã cập nhật quyền của vai trò.');
        } catch (failure) {
          message.error(errorMessage(failure, 'Chưa lưu được quyền.'));
        } finally {
          setSaving(false);
        }
      },
    });
  }

  if (error) return <Alert showIcon type="error" message={error}
    action={<Button size="small" onClick={() => void refresh()}>Thử lại</Button>} />;
  if (!data || loading && !role) return <Skeleton active />;
  if (!role) return <Empty description="Chưa có vai trò" />;

  return <div className="admin-role-workspace">
    {modalContext}
    <aside className="admin-role-list" aria-label="Chọn vai trò">
      <div className="admin-role-list-heading">
        <h2>Vai trò</h2>
        {canCreate && <Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => setCreateOpen(true)}>Thêm</Button>}
      </div>
      {data.roles.map(item => <button key={item.id} type="button" className="admin-role-choice"
        aria-pressed={item.id === role.id} disabled={saving} onClick={() => selectRole(item.id)}>
        <div><strong>{item.name}</strong>{item.description && <small title={item.description}>{item.description}</small>}</div>
        <span>{roleIds(item).length} quyền</span>
      </button>)}
    </aside>
    <section className="admin-role-matrix" aria-labelledby="admin-matrix-title">
      <div className="admin-role-matrix-header">
        <h2 id="admin-matrix-title">Ma trận quyền</h2>
        <strong className="admin-role-selected">{role.name}</strong>
      </div>
      <div className="admin-role-filters">
        <Input size="small" allowClear aria-label="Tìm quyền" placeholder="Tìm module hoặc mã quyền"
          value={search} onChange={event => setSearch(event.target.value)} />
        <span>Chọn ô để xem quyền chi tiết</span>
      </div>
      <div className="admin-role-scroll" tabIndex={0} role="region" aria-label="Bảng cấp quyền">
        <table className="admin-role-grid">
          <thead><tr><th scope="col">Module</th>{actions.map(action => <th key={action.key} scope="col">{action.label}</th>)}</tr></thead>
          <tbody>{ordered.map(key => <tr key={key}>
            <th scope="row">{labelFor(key)}</th>
            {actions.map(action => {
              const permissions = (groups.get(key) ?? []).filter(permission => actionFor(permission) === action.key);
              const count = protectedRole ? permissions.length : permissions.filter(permission => selected.has(permission.id)).length;
              if (!permissions.length && key === 'REVIEWS' && action.key === 'approve' && protectedRole) {
                return <td key={action.key}><span className="admin-role-system-grant" role="img"
                  aria-label="Duyệt đánh giá · Quyền quản trị viên hệ thống" title="Quyền quản trị viên hệ thống">
                  <CheckOutlined aria-hidden="true" />
                </span></td>;
              }
              if (!permissions.length) return <td key={action.key}><span aria-hidden="true" className="admin-role-none">—</span></td>;
              const full = count === permissions.length;
              const status = full ? 'Đã cấp đủ' : count ? `Đã cấp ${count}/${permissions.length}` : 'Chưa cấp';
              return <td key={action.key}><button type="button" className="admin-role-cell" data-level={full ? 'full' : count ? 'partial' : 'none'}
                aria-label={`${labelFor(key)} · ${action.label} · ${status}`}
                title={`${labelFor(key)} · ${action.label} · ${status}`}
                onClick={() => setCell({ module: key, label: action.label, permissions })}>
                {full ? <CheckOutlined aria-hidden="true" /> : count ? <span>{count}/{permissions.length}</span> : <MinusOutlined aria-hidden="true" />}
              </button></td>;
            })}
          </tr>)}</tbody>
        </table>
        {!ordered.length && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có quyền khớp bộ lọc" />}
      </div>
      <footer className="admin-role-matrix-footer">
        {protectedRole ? <span><LockOutlined /> Quản trị viên hệ thống có đầy đủ quyền truy cập.</span> :
          <span aria-live="polite">{changes.length ? `Cấp ${added} · Thu hồi ${changes.length - added}` : `${selected.size} quyền được cấp`}</span>}
        {!protectedRole && canEdit && <div>
          <Button size="small" disabled={!changes.length || saving} onClick={() => setDraft(undefined)}>Hoàn tác</Button>
          <Button size="small" type="primary" icon={<SaveOutlined aria-hidden="true" />} disabled={!changes.length} loading={saving} onClick={save}>Lưu quyền</Button>
        </div>}
      </footer>
    </section>
    <Drawer width="min(480px, 100vw)" open={Boolean(cell)} title={cell ? `${labelFor(cell.module)} · ${cell.label}` : undefined}
      onClose={() => setCell(undefined)} extra={<Button size="small" onClick={() => setCell(undefined)}>Xong</Button>}>
      {cell && <div className="admin-role-cell-detail">
        <p>{role.name}{editable && ' · Các thay đổi được áp dụng khi bấm Lưu quyền.'}</p>
        {cell.permissions.map(permission => <Checkbox key={permission.id} disabled={!editable}
          checked={protectedRole || selected.has(permission.id)}
          onChange={event => toggle(permission.id, event.target.checked)}>
          <strong>{permissionLabel(permission)}</strong><small>{permission.code}</small>
        </Checkbox>)}
      </div>}
    </Drawer>
    {canCreate && <ModalAddNewRole open={createOpen} setOpen={setCreateOpen} fetchRoles={() => void refresh()} />}
  </div>;
}
