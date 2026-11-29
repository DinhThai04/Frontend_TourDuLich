import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Avatar, Dropdown, type MenuProps } from 'antd';
import { Bell, ChevronDown, Compass, LogOut, User } from 'lucide-react';
import brandIcon from '@/assets/branding/sgu-tour-icon.svg';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { logoutUser } from '@/store/slices/authSlice';
import { notificationServices } from '@/services/notificationServices';
import './guide-companion.css';

const POLL_INTERVAL_MS = 45_000;

export default function GuideLayout() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const user = useAppSelector(state => state.auth.user);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadUnreadCount = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await notificationServices.unreadCount(signal);
      if (response.code === 1000) {
        const value = typeof response.result === 'number' ? response.result : response.result?.count ?? 0;
        setUnreadCount(Number.isFinite(value) ? value : 0);
      }
    } catch {
      // Bỏ qua lỗi mạng tạm thời trong chu kỳ polling nền
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadUnreadCount(controller.signal);

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadUnreadCount();
      }
    }, POLL_INTERVAL_MS);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void loadUnreadCount();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [loadUnreadCount]);

  const handleLogout = async () => {
    await dispatch(logoutUser());
    navigate('/login', { replace: true });
  };

  const displayName = user?.username || 'Hướng dẫn viên';
  const initials = displayName.trim().charAt(0).toUpperCase();

  const accountMenu: MenuProps['items'] = [
    {
      key: 'profile',
      label: 'Hồ sơ của tôi',
      icon: <User size={15} />,
      onClick: () => navigate('/van-hanh-chuyen/ho-so'),
    },
    {
      key: 'notifications',
      label: unreadCount > 0 ? `Thông báo (${unreadCount})` : 'Thông báo',
      icon: <Bell size={15} />,
      onClick: () => navigate('/van-hanh-chuyen/thong-bao'),
    },
    { type: 'divider' },
    {
      key: 'logout',
      label: 'Đăng xuất',
      icon: <LogOut size={15} />,
      danger: true,
      onClick: () => void handleLogout(),
    },
  ];

  const desktopNav = [
    { to: '/van-hanh-chuyen/chuyen', label: 'Chuyến của tôi', icon: Compass, badge: 0 },
    { to: '/van-hanh-chuyen/thong-bao', label: 'Thông báo', icon: Bell, badge: unreadCount },
    { to: '/van-hanh-chuyen/ho-so', label: 'Hồ sơ', icon: User, badge: 0 },
  ];

  const mobileNav = [
    { to: '/van-hanh-chuyen/chuyen', label: 'Chuyến đi', icon: Compass, badge: 0 },
    { to: '/van-hanh-chuyen/thong-bao', label: 'Thông báo', icon: Bell, badge: unreadCount },
    { to: '/van-hanh-chuyen/ho-so', label: 'Hồ sơ', icon: User, badge: 0 },
  ];

  return (
    <div className="guide-companion pb-24 lg:pb-12">
      <header className="gc-header">
        <div className="mx-auto flex h-[56px] max-w-[1320px] items-center justify-between gap-3 px-4 lg:h-[68px] lg:px-6">
          {/* Left: Brand + Companion Badge */}
          <Link
            to="/van-hanh-chuyen/chuyen"
            className="flex min-w-0 items-center gap-2.5 no-underline"
          >
            <img src={brandIcon} alt="" className="h-8 w-8 shrink-0 rounded-lg" />
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate text-[15px] font-bold tracking-tight text-[#103D36] lg:text-base">
                SGU Tour
              </span>
              <span className="hidden rounded-full border border-[#C3E3DA] bg-[#E7F5F1] px-2.5 py-0.5 text-[11px] font-semibold text-[#104E49] sm:inline-block">
                Guide Companion
              </span>
            </div>
          </Link>

          {/* Center: Desktop Primary Navigation */}
          <nav aria-label="Điều hướng hướng dẫn viên" className="hidden items-center gap-1.5 lg:flex">
            {desktopNav.map(item => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) => `gc-nav-pill ${isActive ? 'is-active' : ''}`}
                >
                  <Icon size={16} aria-hidden="true" />
                  <span>{item.label}</span>
                  {item.badge > 0 && (
                    <span className="gc-num ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#167D70] px-1.5 text-[11px] font-semibold text-white">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>

          {/* Right: Account Dropdown */}
          <Dropdown menu={{ items: accountMenu }} placement="bottomRight" trigger={['click']}>
            <button
              type="button"
              aria-label="Mở menu tài khoản hướng dẫn viên"
              className="flex shrink-0 cursor-pointer items-center gap-2 rounded-full border border-[#E2EAE7] bg-[#FAF9F6] py-1 pl-1.5 pr-2.5 transition hover:border-[#C9DAD4] hover:bg-white"
            >
              <Avatar
                size={30}
                src={user?.avatar || undefined}
                style={{ backgroundColor: '#167D70', color: '#FFFFFF', fontSize: 13, fontWeight: 700 }}
              >
                {initials}
              </Avatar>
              <span className="hidden max-w-[140px] truncate text-sm font-medium text-[#172B36] sm:inline">
                {displayName}
              </span>
              <ChevronDown size={14} className="text-[#64748B]" aria-hidden="true" />
            </button>
          </Dropdown>
        </div>
      </header>

      <main className="mx-auto max-w-[1320px] px-4 py-5 lg:px-6 lg:py-7">
        <Outlet context={{ refreshUnreadCount: loadUnreadCount }} />
      </main>

      {/* Mobile Safe-Area Bottom Navigation */}
      <nav
        aria-label="Điều hướng di động hướng dẫn viên"
        className="gc-bottom-nav grid grid-cols-3 lg:hidden"
      >
        {mobileNav.map(item => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center gap-1 py-2.5 text-xs font-medium no-underline transition ${
                  isActive ? 'bg-[#E7F5F1] text-[#103D36] font-semibold' : 'text-[#526477]'
                }`
              }
            >
              <span className="relative inline-flex">
                <Icon size={18} aria-hidden="true" />
                {item.badge > 0 && (
                  <span className="gc-num absolute -right-2.5 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#167D70] px-1 text-[10px] font-bold text-white">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </span>
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
