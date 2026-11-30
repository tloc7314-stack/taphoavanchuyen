import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Menu,
  Clock,
  RefreshCw,
  UserCircle2,
  KeyRound,
  LogOut,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { useTaiKhoan } from '../../context/TaiKhoanContext';

function formatCurrentDateTime(date) {
  const timeStr = date.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const dateStr = date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  return `${timeStr} • ${dateStr}`;
}

export default function Header({ currentPage, dbStatus, onRefreshDb, onOpenMobile }) {
  const isConnected = Boolean(dbStatus?.connected);
  const { user, logout } = useTaiKhoan();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6">
      {/* Left: Mobile menu button + Page title */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobile}
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          aria-label="Mở menu điều hướng"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-lg font-bold text-slate-900 sm:text-xl">
              {currentPage?.label || 'Tạp Hóa Vân Chuyển'}
            </h1>
          </div>
          <p className="hidden truncate text-sm text-slate-500 md:block">
            {currentPage?.description}
          </p>
        </div>
      </div>

      {/* Right: Operating status + Date/Time + Account display */}
      <div className="flex items-center gap-2 sm:gap-3">
        <span className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600 md:inline-flex">
          <Clock className="h-3.5 w-3.5 text-slate-400" />
          {formatCurrentDateTime(now)}
        </span>

        <button
          type="button"
          onClick={onRefreshDb}
          title="Kiểm tra trạng thái hệ thống"
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
            isConnected
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
          }`}
        >
          {isConnected ? (
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
          ) : (
            <AlertCircle className="h-3.5 w-3.5 text-rose-600" />
          )}
          <span className="hidden sm:inline">
            {isConnected ? 'Hệ thống sẵn sàng' : 'Đang mất kết nối'}
          </span>
          <RefreshCw
            className={`h-3 w-3 opacity-70 ${dbStatus?.loading ? 'animate-spin' : ''}`}
          />
        </button>

        {/* Khối tài khoản đã đăng nhập */}
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
          <UserCircle2 className="h-6 w-6 text-emerald-600" />
          <div className="hidden text-left leading-tight sm:block">
            <p className="text-xs font-semibold text-slate-800">
              {user?.ho_ten || 'Người dùng'}
            </p>
            <p className="text-[11px] text-slate-500">@{user?.ten_dang_nhap || 'account'}</p>
          </div>
          <div className="flex items-center gap-1 border-l border-slate-200 pl-2">
            <Link
              to="/account"
              title="Đổi mật khẩu / Quản lý tài khoản"
              className="rounded-lg p-1 text-slate-500 hover:bg-white hover:text-slate-800"
            >
              <KeyRound className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={logout}
              title="Đăng xuất"
              className="rounded-lg p-1 text-slate-500 hover:bg-white hover:text-rose-600"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
