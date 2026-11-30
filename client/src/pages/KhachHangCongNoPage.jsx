import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  Eye,
  FileText,
  History,
  Loader2,
  MapPin,
  Package,
  Pencil,
  Phone,
  Receipt,
  RefreshCw,
  Save,
  Search,
  ShoppingBag,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { khachHangService } from '../services/api';

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function formatCurrency(value) {
  return `${Number(value || 0).toLocaleString('vi-VN')} đ`;
}

function formatDateTime(value) {
  if (!value) return '—';
  const str = String(value).trim();
  const match = str.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
  if (match) {
    const [, yyyy, mm, dd, hh, min] = match;
    return `${hh}:${min} ${dd}/${mm}/${yyyy}`;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return str;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function getLocalDateTimeInputValue() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}`;
}

const GHI_CHU_GOI_Y = ['Tiền mặt tại quầy', 'Chuyển khoản ngân hàng', 'Khách trả bớt một phần'];

/* ------------------------------------------------------------------ */
/*  Modal Thu nợ                                                       */
/* ------------------------------------------------------------------ */

function ThuNoModal({
  open,
  customer,
  khoanNoList = [],
  preselectedMaCn = null,
  submitting,
  errorMsg,
  onClose,
  onSubmit,
}) {
  const openDebts = useMemo(
    () => (khoanNoList || []).filter((d) => Number(d.so_tien_con_no || 0) > 0),
    [khoanNoList]
  );

  const [selectedMaCn, setSelectedMaCn] = useState('');
  const [soTienTra, setSoTienTra] = useState('');
  const [ngayTra, setNgayTra] = useState(getLocalDateTimeInputValue);
  const [ghiChu, setGhiChu] = useState('');

  const tongNoKhach = Number(customer?.tong_no || 0);

  const targetDebt = useMemo(() => {
    if (!selectedMaCn) return null;
    return openDebts.find((d) => String(d.ma_cn) === String(selectedMaCn)) || null;
  }, [openDebts, selectedMaCn]);

  const maxPayable = targetDebt ? Number(targetDebt.so_tien_con_no || 0) : tongNoKhach;

  useEffect(() => {
    if (!open) return;
    const initMaCn = preselectedMaCn ? String(preselectedMaCn) : '';
    setSelectedMaCn(initMaCn);
    const matched = initMaCn
      ? openDebts.find((d) => String(d.ma_cn) === initMaCn)
      : null;
    const defaultAmount = matched ? Number(matched.so_tien_con_no || 0) : tongNoKhach;
    setSoTienTra(defaultAmount > 0 ? String(defaultAmount) : '');
    setNgayTra(getLocalDateTimeInputValue());
    setGhiChu('');
  }, [open, preselectedMaCn, openDebts, tongNoKhach]);

  if (!open || !customer) return null;

  const numericPay = Number(soTienTra || 0);
  const isAmountValid =
    Number.isFinite(numericPay) && numericPay > 0 && numericPay <= maxPayable;
  const remainingAfterPay = Math.max(0, maxPayable - (Number.isFinite(numericPay) ? numericPay : 0));
  const totalRemainingAfterPay = Math.max(
    0,
    tongNoKhach - (Number.isFinite(numericPay) ? numericPay : 0)
  );

  const handleSelectScope = (newMaCn) => {
    setSelectedMaCn(newMaCn);
    if (newMaCn) {
      const d = openDebts.find((item) => String(item.ma_cn) === String(newMaCn));
      if (d) setSoTienTra(String(d.so_tien_con_no));
    } else {
      setSoTienTra(String(tongNoKhach));
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!isAmountValid) return;
    onSubmit({
      ma_cn: selectedMaCn ? Number(selectedMaCn) : null,
      so_tien_tra: numericPay,
      ngay_tra: ngayTra || getLocalDateTimeInputValue(),
      ghi_chu: ghiChu.trim(),
    });
  };

  const quickAmounts = [
    { label: 'Trả hết', value: maxPayable },
    ...(maxPayable >= 100000 ? [{ label: '50%', value: Math.round(maxPayable / 2) }] : []),
    ...[50000, 100000, 200000, 500000]
      .filter((v) => v < maxPayable)
      .map((v) => ({ label: `${(v / 1000).toLocaleString('vi-VN')}k`, value: v })),
  ];

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 bg-emerald-50/70 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
              <Banknote className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">Ghi nhận Thu nợ Khách hàng</h3>
              <p className="text-xs text-slate-600">
                {customer.ten_kh}
                {customer.so_dien_thoai ? ` • ${customer.so_dien_thoai}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          {/* Tổng nợ hiện tại */}
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-rose-200 bg-rose-50/70 p-4">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wide text-rose-700">
                Tổng nợ hiện tại của khách
              </span>
              <p className="mt-1 text-xl font-extrabold text-rose-600">
                {formatCurrency(tongNoKhach)}
              </p>
            </div>
            <div className="border-l border-rose-200 pl-3">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                {targetDebt ? `Còn nợ (${targetDebt.nguon_no})` : 'Phạm vi thu nợ'}
              </span>
              <p className="mt-1 text-lg font-bold text-slate-900">
                {targetDebt ? formatCurrency(targetDebt.so_tien_con_no) : 'Tự động trừ nợ cũ nhất'}
              </p>
            </div>
          </div>

          {/* Chọn khoản nợ (nếu có nhiều khoản nợ) */}
          {openDebts.length > 0 && (
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
                Khoản nợ áp dụng
              </label>
              <select
                value={selectedMaCn}
                onChange={(e) => handleSelectScope(e.target.value)}
                disabled={submitting}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              >
                <option value="">
                  Trả tổng công nợ — Tự động phân bổ từ khoản nợ cũ nhất ({formatCurrency(tongNoKhach)})
                </option>
                {openDebts.map((debt) => (
                  <option key={debt.ma_cn} value={String(debt.ma_cn)}>
                    {debt.nguon_no} • Ngày {formatDateTime(debt.ngay_phat_sinh)} — Còn nợ:{' '}
                    {formatCurrency(debt.so_tien_con_no)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Số tiền khách trả */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                Số tiền khách trả <span className="text-rose-500">*</span>
              </label>
              <span className="text-xs text-slate-500">
                Tối đa: <strong className="text-slate-800">{formatCurrency(maxPayable)}</strong>
              </span>
            </div>
            <div className="relative">
              <input
                type="number"
                min="1"
                max={maxPayable}
                step="1"
                required
                value={soTienTra}
                onChange={(e) => setSoTienTra(e.target.value)}
                disabled={submitting}
                placeholder="Nhập số tiền khách thanh toán..."
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 pr-14 text-base font-bold text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              />
              <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                VNĐ
              </span>
            </div>

            {/* Mệnh giá nhanh */}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {quickAmounts.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => setSoTienTra(String(q.value))}
                  disabled={submitting}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                    Number(soTienTra) === q.value
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-emerald-50 hover:text-emerald-700'
                  }`}
                >
                  {q.label}
                </button>
              ))}
            </div>

            {soTienTra !== '' && numericPay <= 0 && (
              <p className="mt-1.5 text-xs font-medium text-rose-600">
                Số tiền trả phải lớn hơn 0 đ.
              </p>
            )}
            {numericPay > maxPayable && (
              <p className="mt-1.5 text-xs font-medium text-rose-600">
                Số tiền trả không được vượt quá {formatCurrency(maxPayable)}.
              </p>
            )}
          </div>

          {/* Ngày giờ trả thực tế */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                Ngày giờ thu nợ
              </label>
              <button
                type="button"
                onClick={() => setNgayTra(getLocalDateTimeInputValue())}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
              >
                <Clock className="h-3 w-3" /> Lấy giờ hiện tại
              </button>
            </div>
            <input
              type="datetime-local"
              value={ngayTra}
              onChange={(e) => setNgayTra(e.target.value)}
              disabled={submitting}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          {/* Ghi chú */}
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
              Ghi chú thanh toán
            </label>
            <input
              type="text"
              maxLength={200}
              value={ghiChu}
              onChange={(e) => setGhiChu(e.target.value)}
              disabled={submitting}
              placeholder="Ví dụ: Tiền mặt, Chuyển khoản Vietcombank..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
            />
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {GHI_CHU_GOI_Y.map((hint) => (
                <button
                  key={hint}
                  type="button"
                  onClick={() => setGhiChu(hint)}
                  className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:bg-slate-200"
                >
                  + {hint}
                </button>
              ))}
            </div>
          </div>

          {/* Tự động tính số tiền còn nợ sau khi trả */}
          <div
            className={`rounded-xl border p-4 ${
              isAmountValid && totalRemainingAfterPay === 0
                ? 'border-emerald-200 bg-emerald-50'
                : 'border-amber-200 bg-amber-50/70'
            }`}
          >
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-slate-700">
                {targetDebt ? `Nợ còn lại của ${targetDebt.nguon_no}:` : 'Số tiền còn nợ lại sau khi trả:'}
              </span>
              <span
                className={`text-lg font-extrabold ${
                  remainingAfterPay === 0 ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {formatCurrency(remainingAfterPay)}
              </span>
            </div>
            {targetDebt && (
              <div className="mt-1 flex items-center justify-between border-t border-black/5 pt-1 text-xs text-slate-600">
                <span>Tổng dư nợ toàn bộ của khách sau khi trả:</span>
                <span className="font-bold text-slate-900">
                  {formatCurrency(totalRemainingAfterPay)}
                </span>
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Footer actions */}
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting || !isAmountValid}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Đang ghi nhận...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" /> Xác nhận Thu nợ
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Drawer / Modal Chi tiết Khách hàng, Lịch sử mua & Công nợ          */
/* ------------------------------------------------------------------ */

function KhachHangDetailDrawer({
  open,
  detail,
  loading,
  errorMsg,
  onClose,
  onUpdatedCustomer,
  onOpenThuNo,
}) {
  const [sectionTab, setSectionTab] = useState('ALL'); // 'ALL' | 'INFO' | 'ORDERS' | 'DEBT'
  const [form, setForm] = useState({ ten_kh: '', so_dien_thoai: '', dia_chi: '' });
  const [savingInfo, setSavingInfo] = useState(false);
  const [infoFeedback, setInfoFeedback] = useState({ type: '', message: '' });

  const [orderSearch, setOrderSearch] = useState('');
  const [expandedOrderKey, setExpandedOrderKey] = useState(null);

  useEffect(() => {
    if (detail?.khach_hang) {
      setForm({
        ten_kh: detail.khach_hang.ten_kh || '',
        so_dien_thoai: detail.khach_hang.so_dien_thoai || '',
        dia_chi: detail.khach_hang.dia_chi || '',
      });
      setInfoFeedback({ type: '', message: '' });
    }
  }, [detail]);

  useEffect(() => {
    if (!open) {
      setSectionTab('ALL');
      setOrderSearch('');
      setExpandedOrderKey(null);
      setInfoFeedback({ type: '', message: '' });
    }
  }, [open]);

  const filteredOrders = useMemo(() => {
    const orders = detail?.lich_su_mua_hang || [];
    const kw = orderSearch.trim().toLowerCase();
    if (!kw) return orders;
    return orders.filter((o) => {
      const codeMatch =
        String(o.ma_hien_thi || '').toLowerCase().includes(kw) ||
        String(o.ma_phieu || '').includes(kw.replace(/^#/, ''));
      const itemMatch = (o.chi_tiet || []).some(
        (it) =>
          String(it.ten_hh || '').toLowerCase().includes(kw) ||
          String(it.ma_vach || '').toLowerCase().includes(kw)
      );
      return codeMatch || itemMatch;
    });
  }, [detail, orderSearch]);

  if (!open) return null;

  const kh = detail?.khach_hang;
  const khoanNoList = detail?.khoan_no || [];
  const lichSuTraNo = detail?.lich_su_tra_no || [];

  const handleSaveCustomerInfo = async (e) => {
    e.preventDefault();
    if (!kh) return;
    if (!form.ten_kh.trim()) {
      setInfoFeedback({ type: 'error', message: 'Tên khách hàng không được để trống.' });
      return;
    }

    setSavingInfo(true);
    setInfoFeedback({ type: '', message: '' });
    try {
      const res = await khachHangService.update(kh.ma_kh, {
        ten_kh: form.ten_kh.trim(),
        so_dien_thoai: form.so_dien_thoai.trim(),
        dia_chi: form.dia_chi.trim(),
      });
      setInfoFeedback({
        type: 'success',
        message: res?.message || 'Đã cập nhật thông tin khách hàng.',
      });
      onUpdatedCustomer?.(res?.data);
    } catch (err) {
      setInfoFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Không thể cập nhật thông tin khách hàng.',
      });
    } finally {
      setSavingInfo(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex h-full w-full max-w-4xl flex-col bg-slate-50 shadow-2xl">
        {/* Top Drawer Header */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <User className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900">
                  {kh ? kh.ten_kh : 'Chi tiết Khách hàng'}
                </h2>
                {kh && (
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-600">
                    #{kh.ma_kh}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Hồ sơ cá nhân, lịch sử hóa đơn mua hàng và theo dõi chi tiết công nợ / trả nợ
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {kh && kh.tong_no > 0 && (
              <button
                type="button"
                onClick={() => onOpenThuNo?.(kh, khoanNoList, null)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-rose-700"
              >
                <Banknote className="h-4 w-4" /> Thu nợ ({formatCurrency(kh.tong_no)})
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
              aria-label="Đóng"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Section Switcher Bar */}
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-6 py-2.5">
          {[
            { id: 'ALL', label: 'Tất cả 3 phần' },
            { id: 'INFO', label: '1. Thông tin khách hàng' },
            {
              id: 'ORDERS',
              label: `2. Lịch sử mua hàng (${detail?.lich_su_mua_hang?.length || 0})`,
            },
            {
              id: 'DEBT',
              label: `3. Công nợ & Trả nợ (${khoanNoList.length})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSectionTab(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                sectionTab === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Drawer Content */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {loading && (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 text-slate-500">
              <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
              <p className="mt-3 text-sm font-medium">Đang tải hồ sơ khách hàng & công nợ...</p>
            </div>
          )}

          {!loading && errorMsg && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {!loading && !errorMsg && kh && (
            <>
              {/* Quick KPI strip */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                  <span className="text-[11px] font-semibold uppercase text-slate-500">
                    Đơn đã mua
                  </span>
                  <p className="mt-1 text-lg font-bold text-slate-900">{kh.so_giao_dich} đơn</p>
                  <p className="text-[11px] text-slate-400">
                    {kh.so_hoa_don} lẻ • {kh.so_phieu_xuat} sỉ
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                  <span className="text-[11px] font-semibold uppercase text-slate-500">
                    Tổng tiền đã mua
                  </span>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {formatCurrency(kh.tong_tien_da_mua)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                  <span className="text-[11px] font-semibold uppercase text-slate-500">
                    Đã trả nợ
                  </span>
                  <p className="mt-1 text-lg font-bold text-emerald-600">
                    {formatCurrency(kh.tong_da_tra)}
                  </p>
                </div>
                <div
                  className={`rounded-xl border p-3.5 ${
                    kh.tong_no > 0
                      ? 'border-rose-200 bg-rose-50'
                      : 'border-emerald-200 bg-emerald-50/60'
                  }`}
                >
                  <span
                    className={`text-[11px] font-semibold uppercase ${
                      kh.tong_no > 0 ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    Đang còn nợ
                  </span>
                  <p
                    className={`mt-1 text-lg font-extrabold ${
                      kh.tong_no > 0 ? 'text-rose-600' : 'text-emerald-700'
                    }`}
                  >
                    {formatCurrency(kh.tong_no)}
                  </p>
                </div>
              </div>

              {/* PHẦN 1: Sửa thông tin khách hàng */}
              {(sectionTab === 'ALL' || sectionTab === 'INFO') && (
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Pencil className="h-4 w-4 text-emerald-600" />
                      <h3 className="text-base font-bold text-slate-900">
                        1. Thông tin cá nhân khách hàng
                      </h3>
                    </div>
                    <span className="text-xs text-slate-400">Chỉnh sửa trực tiếp</span>
                  </div>

                  <form onSubmit={handleSaveCustomerInfo} className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Tên khách hàng <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={100}
                          value={form.ten_kh}
                          onChange={(e) => setForm((f) => ({ ...f, ten_kh: e.target.value }))}
                          placeholder="Nhập tên khách hàng..."
                          className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Số điện thoại
                        </label>
                        <input
                          type="text"
                          maxLength={15}
                          value={form.so_dien_thoai}
                          onChange={(e) =>
                            setForm((f) => ({ ...f, so_dien_thoai: e.target.value }))
                          }
                          placeholder="09xx..."
                          className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Địa chỉ
                        </label>
                        <input
                          type="text"
                          maxLength={255}
                          value={form.dia_chi}
                          onChange={(e) => setForm((f) => ({ ...f, dia_chi: e.target.value }))}
                          placeholder="Số nhà, đường, ấp/xã..."
                          className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                        />
                      </div>
                    </div>

                    {infoFeedback.message && (
                      <div
                        className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                          infoFeedback.type === 'success'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-rose-200 bg-rose-50 text-rose-700'
                        }`}
                      >
                        {infoFeedback.type === 'success' ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                        ) : (
                          <AlertCircle className="h-4 w-4 shrink-0" />
                        )}
                        <span>{infoFeedback.message}</span>
                      </div>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={savingInfo}
                        className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-50"
                      >
                        {savingInfo ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Đang lưu...
                          </>
                        ) : (
                          <>
                            <Save className="h-3.5 w-3.5" /> Lưu thông tin khách hàng
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </section>
              )}

              {/* PHẦN 2: Lịch sử mua hàng & Tra cứu hóa đơn */}
              {(sectionTab === 'ALL' || sectionTab === 'ORDERS') && (
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2">
                      <ShoppingBag className="h-4 w-4 text-emerald-600" />
                      <h3 className="text-base font-bold text-slate-900">
                        2. Lịch sử mua hàng &amp; Tra cứu hóa đơn (
                        {detail.lich_su_mua_hang.length})
                      </h3>
                    </div>

                    <div className="relative w-full sm:w-64">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={orderSearch}
                        onChange={(e) => setOrderSearch(e.target.value)}
                        placeholder="Tìm mã HĐ/PX hoặc tên SP..."
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 outline-none transition focus:border-emerald-500 focus:bg-white"
                      />
                    </div>
                  </div>

                  {filteredOrders.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-500">
                      {detail.lich_su_mua_hang.length === 0
                        ? 'Khách hàng này chưa có hóa đơn hoặc phiếu xuất nào.'
                        : 'Không tìm thấy đơn hàng khớp với từ khóa tra cứu.'}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filteredOrders.map((order) => {
                        const rowKey = `${order.loai_giao_dich}_${order.ma_phieu}`;
                        const isExpanded =
                          expandedOrderKey === rowKey || filteredOrders.length <= 3;

                        return (
                          <div
                            key={rowKey}
                            className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/50"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedOrderKey(isExpanded ? '__NONE__' : rowKey)
                              }
                              className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-slate-100/70"
                            >
                              <div className="flex flex-wrap items-center gap-2.5">
                                <span className="font-mono text-sm font-bold text-slate-900">
                                  {order.ma_hien_thi}
                                </span>
                                {order.loai_giao_dich === 'HOA_DON' ? (
                                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                                    Hóa đơn bán lẻ
                                  </span>
                                ) : (
                                  <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                                    Phiếu xuất bán sỉ
                                  </span>
                                )}
                                <span className="text-xs text-slate-500">
                                  {formatDateTime(order.ngay_mua)}
                                </span>
                              </div>

                              <div className="flex items-center gap-3">
                                <div className="text-right">
                                  <div className="text-sm font-bold text-slate-900">
                                    {formatCurrency(order.tong_tien)}
                                  </div>
                                  {order.so_tien_no > 0 ? (
                                    <div className="text-[11px] font-bold text-rose-600">
                                      Còn nợ: {formatCurrency(order.so_tien_no)}
                                    </div>
                                  ) : order.so_tien_no_ban_dau > 0 ? (
                                    <div className="text-[11px] font-semibold text-emerald-600">
                                      Đã trả đủ nợ ({formatCurrency(order.so_tien_no_ban_dau)})
                                    </div>
                                  ) : (
                                    <div className="text-[11px] text-slate-400">
                                      Đã thanh toán đủ
                                    </div>
                                  )}
                                </div>
                                {isExpanded ? (
                                  <ChevronUp className="h-4 w-4 text-slate-400" />
                                ) : (
                                  <ChevronDown className="h-4 w-4 text-slate-400" />
                                )}
                              </div>
                            </button>

                            {isExpanded && (
                              <div className="border-t border-slate-200 bg-white px-4 py-3">
                                {order.chi_tiet.length === 0 ? (
                                  <p className="text-xs italic text-slate-400">
                                    Không có chi tiết dòng hàng.
                                  </p>
                                ) : (
                                  <div className="overflow-x-auto">
                                    <table className="w-full text-left text-xs">
                                      <thead>
                                        <tr className="border-b border-slate-100 text-slate-500">
                                          <th className="py-1.5 font-semibold">Sản phẩm</th>
                                          <th className="py-1.5 text-center font-semibold">ĐVT</th>
                                          <th className="py-1.5 text-right font-semibold">SL</th>
                                          <th className="py-1.5 text-right font-semibold">
                                            Đơn giá
                                          </th>
                                          <th className="py-1.5 text-right font-semibold">
                                            Thành tiền
                                          </th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100">
                                        {order.chi_tiet.map((item) => (
                                          <tr key={item.ma_chi_tiet}>
                                            <td className="py-2 font-medium text-slate-800">
                                              {item.ten_hh}
                                            </td>
                                            <td className="py-2 text-center text-slate-600">
                                              {item.ten_dv}
                                            </td>
                                            <td className="py-2 text-right font-semibold text-slate-800">
                                              {item.so_luong}
                                            </td>
                                            <td className="py-2 text-right text-slate-600">
                                              {formatCurrency(item.don_gia)}
                                            </td>
                                            <td className="py-2 text-right font-bold text-slate-900">
                                              {formatCurrency(item.thanh_tien)}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                )}
                                {order.ghi_chu && (
                                  <p className="mt-2 border-t border-slate-100 pt-2 text-xs text-slate-500">
                                    Ghi chú: {order.ghi_chu}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              {/* PHẦN 3: Chi tiết các khoản nợ & Lịch sử trả nợ */}
              {(sectionTab === 'ALL' || sectionTab === 'DEBT') && (
                <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Wallet className="h-4 w-4 text-rose-600" />
                      <h3 className="text-base font-bold text-slate-900">
                        3. Chi tiết các khoản nợ &amp; Lịch sử trả nợ
                      </h3>
                    </div>
                    {kh.tong_no > 0 && (
                      <button
                        type="button"
                        onClick={() => onOpenThuNo?.(kh, khoanNoList, null)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-700"
                      >
                        <Banknote className="h-3.5 w-3.5" /> Thu nợ tổng
                      </button>
                    )}
                  </div>

                  {/* Danh sách các khoản nợ phát sinh */}
                  <div>
                    <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                      Danh sách khoản công nợ ({khoanNoList.length})
                    </h4>

                    {khoanNoList.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-sm text-slate-500">
                        Khách hàng chưa từng phát sinh khoản công nợ nào.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {khoanNoList.map((debt) => (
                          <div
                            key={debt.ma_cn}
                            className={`rounded-xl border p-4 ${
                              debt.so_tien_con_no > 0
                                ? 'border-rose-200 bg-rose-50/40'
                                : 'border-slate-200 bg-slate-50/50'
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-white">
                                    CN #{debt.ma_cn}
                                  </span>
                                  <span className="text-sm font-bold text-slate-900">
                                    {debt.nguon_no}
                                  </span>
                                  {debt.so_tien_con_no > 0 ? (
                                    <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                                      Còn nợ
                                    </span>
                                  ) : (
                                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                                      Đã trả đủ
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-slate-500">
                                  Ngày phát sinh: {formatDateTime(debt.ngay_phat_sinh)}
                                  {debt.ghi_chu ? ` • ${debt.ghi_chu}` : ''}
                                </p>
                              </div>

                              {debt.so_tien_con_no > 0 && (
                                <button
                                  type="button"
                                  onClick={() => onOpenThuNo?.(kh, khoanNoList, debt.ma_cn)}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-rose-700"
                                >
                                  <Banknote className="h-3.5 w-3.5" /> Thu khoản này
                                </button>
                              )}
                            </div>

                            <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg border border-slate-200/80 bg-white p-2.5 text-xs">
                              <div>
                                <span className="text-slate-400">Nợ ban đầu</span>
                                <p className="font-bold text-slate-800">
                                  {formatCurrency(debt.so_tien_no_ban_dau)}
                                </p>
                              </div>
                              <div>
                                <span className="text-slate-400">Đã trả</span>
                                <p className="font-bold text-emerald-600">
                                  {formatCurrency(debt.so_tien_da_tra)}
                                </p>
                              </div>
                              <div>
                                <span className="text-slate-400">Còn nợ</span>
                                <p
                                  className={`font-extrabold ${
                                    debt.so_tien_con_no > 0 ? 'text-rose-600' : 'text-emerald-700'
                                  }`}
                                >
                                  {formatCurrency(debt.so_tien_con_no)}
                                </p>
                              </div>
                            </div>

                            {/* Các lần trả áp dụng vào khoản nợ này */}
                            {debt.lich_su_tra && debt.lich_su_tra.length > 0 && (
                              <div className="mt-2.5 space-y-1 border-t border-slate-200/70 pt-2">
                                <span className="text-[11px] font-semibold text-slate-500">
                                  Các lần trả cho khoản này:
                                </span>
                                {debt.lich_su_tra.map((p, idx) => (
                                  <div
                                    key={`${p.ma_cn}_${idx}`}
                                    className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600"
                                  >
                                    <span>
                                      • {formatDateTime(p.ngay_tra)}
                                      {p.ghi_chu ? ` — ${p.ghi_chu}` : ''}
                                    </span>
                                    <span className="font-bold text-emerald-700">
                                      -{formatCurrency(p.so_tien_tra)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Lịch sử các lần khách quay lại trả nợ */}
                  <div className="border-t border-slate-100 pt-4">
                    <div className="mb-2.5 flex items-center gap-2">
                      <History className="h-4 w-4 text-emerald-600" />
                      <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Lịch sử các lần khách quay lại trả nợ ({lichSuTraNo.length})
                      </h4>
                    </div>

                    {lichSuTraNo.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-sm text-slate-500">
                        Chưa có giao dịch trả nợ nào được ghi nhận.
                      </div>
                    ) : (
                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 text-slate-600">
                            <tr>
                              <th className="px-3.5 py-2.5 font-semibold">Ngày giờ trả</th>
                              <th className="px-3.5 py-2.5 font-semibold">Số tiền khách trả</th>
                              <th className="px-3.5 py-2.5 font-semibold">Áp dụng</th>
                              <th className="px-3.5 py-2.5 font-semibold">Ghi chú</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 bg-white">
                            {lichSuTraNo.map((item) => (
                              <tr key={item.ma_cn} className="hover:bg-slate-50/70">
                                <td className="whitespace-nowrap px-3.5 py-2.5 font-medium text-slate-700">
                                  {formatDateTime(item.ngay_tra)}
                                </td>
                                <td className="whitespace-nowrap px-3.5 py-2.5 font-bold text-emerald-600">
                                  {formatCurrency(item.so_tien_tra)}
                                </td>
                                <td className="whitespace-nowrap px-3.5 py-2.5 text-slate-600">
                                  {item.ma_hd ? `Hóa đơn #${item.ma_hd}` : 'Công nợ chung'}
                                </td>
                                <td className="px-3.5 py-2.5 text-slate-600">
                                  {item.ghi_chu || '—'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Main Page                                                          */
/* ------------------------------------------------------------------ */

export default function KhachHangCongNoPage() {
  const [customers, setCustomers] = useState([]);
  const [summary, setSummary] = useState({
    tong_khach_hang: 0,
    so_khach_dang_no: 0,
    tong_du_no_phai_thu: 0,
  });
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const [search, setSearch] = useState('');
  const [debtFilter, setDebtFilter] = useState('TAT_CA'); // TAT_CA | DANG_NO | KHONG_NO

  // Detail drawer state
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [detailData, setDetailData] = useState(null);

  // Repayment modal state
  const [thuNoModal, setThuNoModal] = useState({
    open: false,
    customer: null,
    khoanNoList: [],
    preselectedMaCn: null,
  });
  const [thuNoSubmitting, setThuNoSubmitting] = useState(false);
  const [thuNoError, setThuNoError] = useState('');

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await khachHangService.getAll({
        search: search.trim(),
        trang_thai_no: debtFilter,
      });
      setCustomers(res?.data || []);
      if (res?.summary) {
        setSummary(res.summary);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Không thể tải danh sách khách hàng & công nợ.',
      });
    } finally {
      setLoading(false);
    }
  }, [search, debtFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchCustomers();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchCustomers]);

  const loadCustomerDetail = useCallback(async (maKh) => {
    setDetailLoading(true);
    setDetailError('');
    try {
      const res = await khachHangService.getDetail(maKh);
      setDetailData(res?.data || null);
      return res?.data || null;
    } catch (err) {
      setDetailError(
        err?.response?.data?.message || 'Không thể tải chi tiết khách hàng & công nợ.'
      );
      return null;
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const handleOpenDetail = async (customer) => {
    setDetailOpen(true);
    setDetailData(null);
    await loadCustomerDetail(customer.ma_kh);
  };

  const handleOpenThuNoFromRow = async (customer) => {
    setThuNoError('');
    // Tải sẵn các khoản nợ để người dùng có thể chọn trả từng khoản hoặc trả tổng
    try {
      const res = await khachHangService.getDetail(customer.ma_kh);
      const detail = res?.data;
      setThuNoModal({
        open: true,
        customer: detail?.khach_hang || customer,
        khoanNoList: detail?.khoan_no || [],
        preselectedMaCn: null,
      });
    } catch {
      setThuNoModal({
        open: true,
        customer,
        khoanNoList: [],
        preselectedMaCn: null,
      });
    }
  };

  const handleOpenThuNoFromDetail = (kh, khoanNoList, maCn) => {
    setThuNoError('');
    setThuNoModal({
      open: true,
      customer: kh,
      khoanNoList: khoanNoList || [],
      preselectedMaCn: maCn || null,
    });
  };

  const handleSubmitThuNo = async (payload) => {
    const targetCustomer = thuNoModal.customer;
    if (!targetCustomer) return;

    setThuNoSubmitting(true);
    setThuNoError('');
    try {
      const res = await khachHangService.traNo(targetCustomer.ma_kh, payload);
      setThuNoModal({ open: false, customer: null, khoanNoList: [], preselectedMaCn: null });
      setFeedback({
        type: 'success',
        message: res?.message || 'Đã ghi nhận thanh toán công nợ thành công.',
      });

      // Refresh danh sách & drawer chi tiết (nếu đang mở đúng khách hàng đó)
      await fetchCustomers();
      if (detailOpen && detailData?.khach_hang?.ma_kh === targetCustomer.ma_kh) {
        if (res?.data?.detail) {
          setDetailData(res.data.detail);
        } else {
          await loadCustomerDetail(targetCustomer.ma_kh);
        }
      }
    } catch (err) {
      setThuNoError(
        err?.response?.data?.message || 'Không thể ghi nhận thanh toán công nợ. Vui lòng thử lại.'
      );
    } finally {
      setThuNoSubmitting(false);
    }
  };

  const handleCustomerUpdatedFromDrawer = async () => {
    await fetchCustomers();
    if (detailData?.khach_hang?.ma_kh) {
      await loadCustomerDetail(detailData.khach_hang.ma_kh);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Khách hàng &amp; Công nợ</h1>
            <p className="text-xs text-slate-500">
              Quản lý hồ sơ khách hàng, tra cứu lịch sử mua lẻ / bán sỉ và thu hồi công nợ tại quầy.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchCustomers}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Làm mới
        </button>
      </div>

      {/* Feedback Banner */}
      {feedback.message && (
        <div
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            ) : (
              <AlertTriangle className="h-5 w-5 shrink-0 text-rose-600" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback({ type: '', message: '' })}
            className="rounded-lg p-1 hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 3 Thẻ thống kê tổng quan */}
      <section className="grid gap-4 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => setDebtFilter('TAT_CA')}
          className="rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-slate-300"
        >
          <div className="flex items-start justify-between gap-3">
            <span className="text-sm font-medium text-slate-500">Tổng số khách hàng</span>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
              <Users className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
            {summary.tong_khach_hang.toLocaleString('vi-VN')} khách
          </p>
          <p className="mt-1 text-xs text-slate-400">Nhấn để xem toàn bộ danh sách</p>
        </button>

        <button
          type="button"
          onClick={() => setDebtFilter('DANG_NO')}
          className="rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-amber-300"
        >
          <div className="flex items-start justify-between gap-3">
            <span className="text-sm font-medium text-slate-500">Số khách hàng đang có nợ</span>
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                summary.so_khach_dang_no > 0
                  ? 'bg-amber-50 text-amber-600'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              <AlertTriangle className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
            {summary.so_khach_dang_no.toLocaleString('vi-VN')} khách
          </p>
          <p className="mt-1 text-xs text-slate-400">Nhấn để lọc khách đang nợ</p>
        </button>

        <div
          className={`rounded-2xl border p-5 shadow-xs ${
            summary.tong_du_no_phai_thu > 0
              ? 'border-rose-200 bg-rose-50/50'
              : 'border-emerald-200 bg-emerald-50/40'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <span className="text-sm font-medium text-slate-600">
              Tổng dư nợ phải thu toàn cửa hàng
            </span>
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                summary.tong_du_no_phai_thu > 0
                  ? 'bg-rose-100 text-rose-600'
                  : 'bg-emerald-100 text-emerald-600'
              }`}
            >
              <CreditCard className="h-5 w-5" />
            </div>
          </div>
          <p
            className={`mt-3 text-2xl font-extrabold tracking-tight ${
              summary.tong_du_no_phai_thu > 0 ? 'text-rose-600' : 'text-emerald-700'
            }`}
          >
            {formatCurrency(summary.tong_du_no_phai_thu)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Cập nhật tự động từ POS, Đổi trả &amp; Thu nợ
          </p>
        </div>
      </section>

      {/* Thanh tìm kiếm & bộ lọc */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm nhanh theo tên khách hàng, số điện thoại, địa chỉ hoặc #mã..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-9 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/20"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'TAT_CA', label: 'Tất cả khách hàng' },
              { id: 'DANG_NO', label: 'Đang có nợ' },
              { id: 'KHONG_NO', label: 'Đã thanh toán đủ' },
            ].map((f) => {
              const active = debtFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setDebtFilter(f.id)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                    active
                      ? f.id === 'DANG_NO'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'bg-slate-900 text-white shadow-xs'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Bảng danh sách Khách hàng & Công nợ */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3.5 font-semibold">Khách hàng</th>
                <th className="px-4 py-3.5 font-semibold">Số điện thoại</th>
                <th className="px-4 py-3.5 font-semibold">Địa chỉ</th>
                <th className="px-4 py-3.5 text-center font-semibold">Số đơn đã mua</th>
                <th className="px-4 py-3.5 text-right font-semibold">Tổng đã mua</th>
                <th className="px-4 py-3.5 text-right font-semibold">Tổng nợ hiện tại</th>
                <th className="px-5 py-3.5 text-right font-semibold">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && (
                <tr>
                  <td colSpan={7} className="py-14 text-center text-slate-500">
                    <div className="inline-flex items-center gap-2">
                      <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
                      <span>Đang tải danh sách khách hàng...</span>
                    </div>
                  </td>
                </tr>
              )}

              {!loading && customers.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-14 text-center text-slate-500">
                    <Users className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                    <p className="font-medium text-slate-700">
                      Không tìm thấy khách hàng nào phù hợp.
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      Khách hàng sẽ tự động được lưu khi bạn chọn hoặc tạo mới ở màn hình Bán hàng POS / Xuất sỉ.
                    </p>
                  </td>
                </tr>
              )}

              {!loading &&
                customers.map((kh) => {
                  const hasDebt = kh.tong_no > 0;
                  return (
                    <tr
                      key={kh.ma_kh}
                      className={`transition hover:bg-slate-50/80 ${
                        hasDebt ? 'bg-rose-50/20' : ''
                      }`}
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
                              hasDebt
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {kh.ten_kh?.trim()?.charAt(0)?.toUpperCase() || 'K'}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900">{kh.ten_kh}</div>
                            <div className="font-mono text-[11px] text-slate-400">
                              Mã KH #{kh.ma_kh}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-4 py-3.5 text-slate-700">
                        {kh.so_dien_thoai ? (
                          <span className="inline-flex items-center gap-1.5 font-medium">
                            <Phone className="h-3.5 w-3.5 text-slate-400" />
                            {kh.so_dien_thoai}
                          </span>
                        ) : (
                          <span className="text-xs italic text-slate-400">Chưa có SĐT</span>
                        )}
                      </td>

                      <td className="max-w-[220px] px-4 py-3.5 text-slate-600">
                        {kh.dia_chi ? (
                          <span className="line-clamp-2 text-xs">{kh.dia_chi}</span>
                        ) : (
                          <span className="text-xs italic text-slate-400">Chưa có địa chỉ</span>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3.5 text-center">
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                          {kh.so_giao_dich} đơn
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-semibold text-slate-700">
                        {formatCurrency(kh.tong_tien_da_mua)}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3.5 text-right">
                        {hasDebt ? (
                          <span className="inline-flex items-center rounded-lg bg-rose-100 px-2.5 py-1 text-sm font-extrabold text-rose-600">
                            {formatCurrency(kh.tong_no)}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3 w-3" /> 0 đ
                          </span>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          {hasDebt && (
                            <button
                              type="button"
                              onClick={() => handleOpenThuNoFromRow(kh)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-rose-700"
                            >
                              <Banknote className="h-3.5 w-3.5" /> Thu nợ
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleOpenDetail(kh)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                          >
                            <Eye className="h-3.5 w-3.5" /> Chi tiết / Lịch sử
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Drawer Chi tiết Khách hàng / Sửa / Lịch sử mua / Công nợ */}
      <KhachHangDetailDrawer
        open={detailOpen}
        detail={detailData}
        loading={detailLoading}
        errorMsg={detailError}
        onClose={() => setDetailOpen(false)}
        onUpdatedCustomer={handleCustomerUpdatedFromDrawer}
        onOpenThuNo={handleOpenThuNoFromDetail}
      />

      {/* Modal Thu nợ */}
      <ThuNoModal
        open={thuNoModal.open}
        customer={thuNoModal.customer}
        khoanNoList={thuNoModal.khoanNoList}
        preselectedMaCn={thuNoModal.preselectedMaCn}
        submitting={thuNoSubmitting}
        errorMsg={thuNoError}
        onClose={() =>
          !thuNoSubmitting &&
          setThuNoModal({ open: false, customer: null, khoanNoList: [], preselectedMaCn: null })
        }
        onSubmit={handleSubmitThuNo}
      />
    </div>
  );
}
