import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import MainLayout from './components/layout/MainLayout';
import TongQuanPage from './pages/TongQuanPage';
import DangNhapPage from './pages/DangNhapPage';
import TaiKhoanPage from './pages/TaiKhoanPage';
import NhaCungCapVaKhoPage from './pages/NhaCungCapVaKhoPage';
import HangHoaPage from './pages/HangHoaPage';
import NhapKhoPage from './pages/NhapKhoPage';
import XuatKhoPage from './pages/XuatKhoPage';
import TonKhoPage from './pages/TonKhoPage';
import BanHangPosPage from './pages/BanHangPosPage';
import DoiTraPage from './pages/DoiTraPage';
import KhachHangCongNoPage from './pages/KhachHangCongNoPage';
import BaoCaoSaoLuuPage from './pages/BaoCaoSaoLuuPage';
import ChoTrienKhaiPage from './pages/ChoTrienKhaiPage';
import { ALL_NAV_ITEMS } from './config/navigation';
import { useTaiKhoan } from './context/TaiKhoanContext';

function FullScreenSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50">
      <div className="flex flex-col items-center gap-3 text-slate-600">
        <div className="h-9 w-9 animate-spin rounded-full border-4 border-emerald-600 border-t-transparent" />
        <p className="text-sm font-medium">Đang kiểm tra phiên đăng nhập...</p>
      </div>
    </div>
  );
}

function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useTaiKhoan();
  const location = useLocation();

  if (loading) return <FullScreenSpinner />;
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  return children;
}

function PublicOnlyRoute({ children }) {
  const { isAuthenticated, loading } = useTaiKhoan();
  if (loading) return <FullScreenSpinner />;
  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }
  return children;
}

export default function App() {
  const placeholderModules = ALL_NAV_ITEMS.filter(
    (item) =>
      item.path !== '/' &&
      item.path !== '/account' &&
      item.path !== '/suppliers' &&
      item.path !== '/products' &&
      item.path !== '/imports' &&
      item.path !== '/exports' &&
      item.path !== '/inventory' &&
      item.path !== '/pos' &&
      item.path !== '/returns' &&
      item.path !== '/customers' &&
      item.path !== '/reports'
  );

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={
            <PublicOnlyRoute>
              <DangNhapPage />
            </PublicOnlyRoute>
          }
        />

        <Route
          path="/"
          element={
            <ProtectedRoute>
              <MainLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<TongQuanPage />} />
          <Route path="account" element={<TaiKhoanPage />} />
          <Route path="suppliers" element={<NhaCungCapVaKhoPage />} />
          <Route path="products" element={<HangHoaPage />} />
          <Route path="imports" element={<NhapKhoPage />} />
          <Route path="exports" element={<XuatKhoPage />} />
          <Route path="inventory" element={<TonKhoPage />} />
          <Route path="pos" element={<BanHangPosPage />} />
          <Route path="returns" element={<DoiTraPage />} />
          <Route path="customers" element={<KhachHangCongNoPage />} />
          <Route path="customers-debt" element={<Navigate to="/customers" replace />} />
          <Route path="reports" element={<BaoCaoSaoLuuPage />} />
          {placeholderModules.map((mod) => (
            <Route
              key={mod.path}
              path={mod.path.slice(1)}
              element={<ChoTrienKhaiPage moduleInfo={mod} />}
            />
          ))}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
