import { useCallback, useEffect, useMemo, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';
import { ALL_NAV_ITEMS } from '../../config/navigation';
import { tongQuanService } from '../../services/api';

export default function MainLayout() {
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dbStatus, setDbStatus] = useState({ loading: true, connected: false });

  const checkDb = useCallback(async () => {
    setDbStatus((prev) => ({ ...prev, loading: true }));
    try {
      const res = await tongQuanService.getDbStatus();
      setDbStatus({ loading: false, ...res.data });
    } catch (error) {
      setDbStatus({
        loading: false,
        connected: false,
        error: error?.response?.data?.error || error.message,
      });
    }
  }, []);

  useEffect(() => {
    checkDb();
  }, [checkDb]);

  const currentPage = useMemo(
    () => ALL_NAV_ITEMS.find((item) => item.path === location.pathname) || ALL_NAV_ITEMS[0],
    [location.pathname]
  );

  const isFullWidthPage = location.pathname === '/pos';

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((prev) => !prev)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Header
          currentPage={currentPage}
          dbStatus={dbStatus}
          onRefreshDb={checkDb}
          onOpenMobile={() => setMobileOpen(true)}
        />

        <main className={isFullWidthPage ? 'flex-1 overflow-y-auto p-2 sm:p-3.5' : 'flex-1 overflow-y-auto p-4 sm:p-6'}>
          <div className={isFullWidthPage ? 'w-full' : 'mx-auto max-w-7xl'}>
            <Outlet context={{ dbStatus, refreshDb: checkDb }} />
          </div>
        </main>
      </div>
    </div>
  );
}
