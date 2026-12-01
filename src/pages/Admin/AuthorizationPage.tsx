import { lazy } from 'react';
import { Tabs } from 'antd';
import { useSearchParams } from 'react-router-dom';
import { useHasPermission } from '@/config/useHasPermission';
import { ALL_PERMISSIONS as P } from '@/config/permissions';
import AdminPageHeader from '@/components/Admin/Shared/AdminPageHeader';
const RolePermissionMatrix = lazy(() => import('./RolePermissionMatrix'));
const ManagerRole = lazy(() => import('@/components/Admin/ManagerTour/ManagerRole'));
const ManagerRoleUser = lazy(() => import('@/components/Admin/ManagerRoleUser/ManagerRoleUser'));

export default function AuthorizationPage() {
  const roles = useHasPermission(P.ROLES.GET_LIST);
  const permissions = useHasPermission(P.PERMISSIONS.GET_LIST);
  const [query, setQuery] = useSearchParams();
  const matrix = roles && permissions;
  const requested = query.get('tab');
  const active = requested === 'roles' && roles ? 'roles'
    : requested === 'permissions' && permissions ? 'permissions' : matrix ? 'matrix' : roles ? 'roles' : 'permissions';
  return <div className="admin-dashboard">
    <AdminPageHeader title="Vai trò và phân quyền" />
    <Tabs className="admin-authorization-tabs" activeKey={active} destroyOnHidden onChange={tab => setQuery({ tab })} items={[
      ...(matrix ? [{ key: 'matrix', label: 'Ma trận quyền', children: <RolePermissionMatrix /> }] : []),
      ...(roles ? [{ key: 'roles', label: 'Vai trò', children: <ManagerRole embedded /> }] : []),
      ...(permissions ? [{ key: 'permissions', label: 'Quyền hạn', children: <ManagerRoleUser embedded /> }] : []),
    ]} />
  </div>;
}
