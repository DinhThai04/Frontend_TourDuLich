import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Avatar, Badge, Button, Typography } from 'antd';
import { BellOutlined, CompassOutlined, LogoutOutlined, UserOutlined } from '@ant-design/icons';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { logoutUser } from '@/store/slices/authSlice';
import { notificationServices } from '@/services/notificationServices';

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

  const navItems = [
    { to: '/van-hanh-chuyen/chuyen', label: 'Chuyến đi', icon: <CompassOutlined /> },
    {
      to: '/van-hanh-chuyen/thong-bao',
      label: 'Thông báo',
      icon: (
        <Badge count={unreadCount} size="small" color="#176258" offset={[4, -2]}>
          <BellOutlined />
        </Badge>
      ),
    },
    { to: '/van-hanh-chuyen/ho-so', label: 'Hồ sơ', icon: <UserOutlined /> },
  ];

  const handleLogout = async () => {
    await dispatch(logoutUser());
    navigate('/login', { replace: true });
  };

  const displayName = user?.username || 'Hướng dẫn viên';

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#F3F8F7] pb-20 lg:pb-10">
      <header className="sticky top-0 z-20 border-b border-[#DDE9E6] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-4 py-3 lg:px-6">
          <div className="flex min-w-0 items-center gap-6">
            <Link
              to="/van-hanh-chuyen/chuyen"
              className="flex min-w-0 items-center gap-2.5 text-base font-bold text-[#134E48] no-underline"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1F7A6E] text-xs font-bold text-white">
                HDV
              </span>
              <span className="truncate">SGU Tour · Cổng Hướng dẫn viên</span>
            </Link>

            <nav aria-label="Điều hướng hướng dẫn viên" className="hidden items-center gap-1.5 lg:flex">
              {navItems.map(item => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium no-underline transition ${
                      isActive
                        ? 'border-[#BFDCD6] bg-[#E6F4F1] text-[#134E48]'
                        : 'border-transparent text-[#475569] hover:bg-[#F3F8F7] hover:text-[#134E48]'
                    }`
                  }
                >
                  {item.icon}
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <div className="hidden items-center gap-2 rounded-full border border-[#DDE9E6] bg-[#F8FAFA] py-1 pl-1.5 pr-3 sm:flex">
              <Avatar size={26} style={{ backgroundColor: '#1F7A6E', color: '#FFFFFF', fontSize: 12, fontWeight: 700 }}>
                {displayName.trim().charAt(0).toUpperCase()}
              </Avatar>
              <Typography.Text className="max-w-[160px] truncate text-sm font-medium text-[#1F2937]">
                {displayName}
              </Typography.Text>
            </div>
            <Button size="small" icon={<LogoutOutlined />} onClick={() => void handleLogout()}>
              <span className="hidden sm:inline">Đăng xuất</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-4 py-5 lg:px-6 lg:py-6">
        <Outlet context={{ refreshUnreadCount: loadUnreadCount }} />
      </main>

      <nav
        aria-label="Điều hướng di động hướng dẫn viên"
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-3 border-t border-[#DDE9E6] bg-white lg:hidden"
      >
        {navItems.map(item => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-1 py-2.5 text-xs font-medium no-underline ${
                isActive ? 'bg-[#E6F4F1] text-[#134E48]' : 'text-[#475569]'
              }`
            }
          >
            <span className="text-base">{item.icon}</span>
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
