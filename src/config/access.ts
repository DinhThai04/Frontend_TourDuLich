import type { User } from '@/types/User';

/** Quyền được khớp bằng mã ổn định; đường dẫn API chỉ là metadata nên đổi route không đổi quyền. */
export type RequiredPermission = { code?: string; anyOf?: readonly string[]; adminOnly?: boolean };

export const ADMIN_ONLY: RequiredPermission = { adminOnly: true };

export const GUIDES_READ: RequiredPermission = { code: 'GUIDES_READ' };
export const GUIDES_MANAGE: RequiredPermission = { code: 'GUIDES_MANAGE' };
export const DEPARTURES_OPERATE: RequiredPermission = { code: 'DEPARTURES_OPERATE' };
export const TRIP_REPORTS_REVIEW: RequiredPermission = { code: 'TRIP_REPORTS_REVIEW' };
export const TOUR_GUIDE_OPERATE: RequiredPermission = { code: 'TOUR_GUIDE_OPERATE' };

export const OPERATIONS_ACCESS: RequiredPermission = {
  anyOf: [
    'RECONCILIATION_READ',
    'TOUR_DEPARTURES_GET_LIST',
    'BOOKINGS_GET_ALL',
    'DEPARTURES_OPERATE',
    'TRIP_REPORTS_REVIEW',
  ],
};

/**
 * Cổng vào khu quản trị: mở cho vai trò có ít nhất một quyền của các trang quản trị.
 * Từng trang con vẫn kiểm tra đúng mã quyền của nó; vai trò khách hàng không có mã nào nên không lọt vào.
 */
export const ADMIN_ACCESS: RequiredPermission = {
  anyOf: [
    'INVOICES_GET_ALL',
    'RECONCILIATION_READ',
    'USERS_GET_LIST',
    'TOURS_GET_LIST',
    'BOOKINGS_GET_ALL',
    'ITINERARIES_GET_BY_TOUR',
    'LOCATIONS_GET_DESTINATIONS',
    'TOUR_DEPARTURES_GET_LIST',
    'PRICE_GET_LIST',
    'REVIEWS_GET_LIST',
    'ROLES_GET_LIST',
    'PERMISSIONS_GET_LIST',
    'GUIDES_READ',
    'GUIDES_MANAGE',
    'DEPARTURES_OPERATE',
    'TRIP_REPORTS_REVIEW',
  ],
};

export function hasPermission(user: User | null | undefined, required: RequiredPermission) {
  if (user?.status && user.status !== 'ACTIVE') return false;
  if (user?.role?.active === false) return false;
  if (user?.role?.name?.toLowerCase() === 'admin') return true;
  if (required.adminOnly) return false;
  const wanted = [required.code, ...(required.anyOf ?? [])]
    .filter((code): code is string => !!code)
    .map(code => code.toUpperCase());
  if (!wanted.length) return false;
  const owned = new Set(
    (user?.role?.permissions ?? []).map(permission => permission.code?.toUpperCase()),
  );
  return wanted.some(code => owned.has(code));
}

export const TOUR_GUIDE_ACCESS: RequiredPermission = TOUR_GUIDE_OPERATE;

export const GUIDE_PORTAL_ACCESS: RequiredPermission = {
  anyOf: ['TOUR_GUIDE_OPERATE', 'DEPARTURES_OPERATE', 'TRIP_REPORTS_REVIEW', 'GUIDES_MANAGE'],
};

export function signedInDestination(user: User | null | undefined, fallback = '/') {
  if (hasPermission(user, ADMIN_ACCESS)) return '/admin';
  if (hasPermission(user, TOUR_GUIDE_ACCESS)) return '/van-hanh-chuyen';
  return fallback;
}
