import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  ShieldCheck,
  UserCircle2,
} from 'lucide-react';
import { useTaiKhoan } from '../context/TaiKhoanContext';

function PasswordField({ id, label, value, onChange, show, onToggleShow, placeholder }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-slate-700">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-11 pl-3.5 text-sm text-slate-900 transition outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
        />
        <button
          type="button"
          onClick={onToggleShow}
          className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-700"
          aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
        >
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}

export default function TaiKhoanPage() {
  const { user, changePassword, logout } = useTaiKhoan();

  const [matKhauCu, setMatKhauCu] = useState('');
  const [matKhauMoi, setMatKhauMoi] = useState('');
  const [xacNhanMatKhau, setXacNhanMatKhau] = useState('');
  const [showFields, setShowFields] = useState({ old: false, next: false, confirm: false });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!matKhauCu || !matKhauMoi || !xacNhanMatKhau) {
      setError('Vui lòng nhập đầy đủ mật khẩu cũ, mật khẩu mới và xác nhận mật khẩu mới.');
      return;
    }

    if (matKhauMoi.length < 4) {
      setError('Mật khẩu mới phải có ít nhất 4 ký tự.');
      return;
    }

    if (matKhauMoi !== xacNhanMatKhau) {
      setError('Mật khẩu mới và xác nhận mật khẩu mới không khớp.');
      return;
    }

    if (matKhauMoi === matKhauCu) {
      setError('Mật khẩu mới phải khác mật khẩu hiện tại.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await changePassword({
        mat_khau_cu: matKhauCu,
        mat_khau_moi: matKhauMoi,
        xac_nhan_mat_khau: xacNhanMatKhau,
      });
      setSuccess(res?.message || 'Đổi mật khẩu thành công.');
      setMatKhauCu('');
      setMatKhauMoi('');
      setXacNhanMatKhau('');
    } catch (err) {
      setError(err?.response?.data?.message || 'Không thể đổi mật khẩu. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
            <UserCircle2 className="h-8 w-8" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold text-slate-900">{user?.ho_ten}</h2>
            <p className="truncate text-sm text-slate-500">@{user?.ten_dang_nhap}</p>
          </div>
        </div>

        <div className="mt-5 space-y-2.5 rounded-xl border border-slate-100 bg-slate-50 p-4 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">Mã người dùng:</span>
            <span className="font-semibold text-slate-900">#{user?.ma_nd}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">Tên đăng nhập:</span>
            <code className="font-semibold text-emerald-700">{user?.ten_dang_nhap}</code>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">Trạng thái:</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
              <ShieldCheck className="h-3.5 w-3.5" />
              Đang hoạt động
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={logout}
          className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700 transition hover:bg-rose-100"
        >
          <LogOut className="h-4 w-4" />
          Đăng xuất khỏi hệ thống
        </button>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Đổi mật khẩu</h2>
            <p className="text-xs text-slate-500">
              Mật khẩu mới sẽ được mã hóa bảo mật trước khi lưu trữ.
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mt-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>{success}</span>
          </div>
        )}

        <form onSubmit={handleChangePassword} className="mt-5 space-y-4">
          <PasswordField
            id="mat_khau_cu"
            label="Mật khẩu cũ"
            value={matKhauCu}
            onChange={setMatKhauCu}
            show={showFields.old}
            onToggleShow={() => setShowFields((p) => ({ ...p, old: !p.old }))}
            placeholder="Nhập mật khẩu hiện tại"
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <PasswordField
              id="mat_khau_moi"
              label="Mật khẩu mới"
              value={matKhauMoi}
              onChange={setMatKhauMoi}
              show={showFields.next}
              onToggleShow={() => setShowFields((p) => ({ ...p, next: !p.next }))}
              placeholder="Ít nhất 4 ký tự"
            />

            <PasswordField
              id="xac_nhan_mat_khau"
              label="Xác nhận mật khẩu mới"
              value={xacNhanMatKhau}
              onChange={setXacNhanMatKhau}
              show={showFields.confirm}
              onToggleShow={() => setShowFields((p) => ({ ...p, confirm: !p.confirm }))}
              placeholder="Nhập lại mật khẩu mới"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <KeyRound className="h-4 w-4" />
              {submitting ? 'Đang cập nhật...' : 'Lưu mật khẩu mới'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
