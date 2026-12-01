import AdminResult from '@/pages/Admin/AdminResult';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAppSelector } from '@/store/hooks';
import { signedInDestination, hasPermission, type RequiredPermission } from '@/config/access';
type Props = {
  isPrivate?: boolean;
  redirectPath?: string;
  requiredPermission?: RequiredPermission;
  showForbiddenPage?: boolean;
};
export default function RouteGuard({ isPrivate, redirectPath = '/', requiredPermission, showForbiddenPage = false }: Props) {
  const { isAuth, user } = useAppSelector(state => state.auth);
  const location = useLocation();
  // Login sends the visitor back here after authentication; the path is re-validated there.
  const attemptedPath = `${location.pathname}${location.search}${location.hash}`;
  if (isPrivate === true && !isAuth) return <Navigate to="/login" replace state={{ from: attemptedPath }} />;
  if (isPrivate === false && isAuth) return <Navigate to={signedInDestination(user, redirectPath)} replace />;
  if (requiredPermission && !hasPermission(user, requiredPermission)) {
    const useForbiddenPage = showForbiddenPage
      || location.pathname.startsWith('/admin')
      || location.pathname.startsWith('/van-hanh-chuyen');
    return useForbiddenPage ? <AdminResult status={403} /> : <Navigate to={redirectPath} replace />;
  }
  return <Outlet />;
}
