import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Banknote,
  CheckCircle2,
  ClipboardList,
  Eye,
  History,
  Loader2,
  Minus,
  Package,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { doiTraService } from '../services/api';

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

const LY_DO_GOI_Y = [
  'Hàng lỗi / hư hỏng bao bì',
  'Gần hết / hết hạn sử dụng',
  'Khách đổi ý / đổi loại khác',
  'Mua nhầm kích cỡ / hương vị',
];

function LoaiDoiTraBadge({ loai }) {
  if (loai === 'DOI_SAN_PHAM') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
        <ArrowLeftRight className="h-3 w-3" /> Đổi sản phẩm
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
      <RotateCcw className="h-3 w-3" /> Trả hoàn tiền
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  Modal Xem trước & Xác nhận Đổi / Trả hàng                          */
/* ------------------------------------------------------------------ */

function PreviewDoiTraModal({
  invoice,
  loaiDoiTra,
  ngayDoiTra,
  lyDo,
  itemsTra,
  itemsDoi,
  tongTienTra,
  tongTienMoi,
  chenhLech,
  tienHoanLai,
  tienKhachTraThem,
  truCongNo,
  soTienTruNoDuKien,
  tienHoanMatDuKien,
  submitting,
  errorMsg,
  onBack,
  onConfirm,
}) {
  const isDoiHang = loaiDoiTra === 'DOI_SAN_PHAM';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b bg-slate-50 px-6 py-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${isDoiHang ? 'bg-indigo-100 text-indigo-700' : 'bg-amber-100 text-amber-700'
                }`}
            >
              <RefreshCw className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Xem trước & Xác nhận Phiếu Đổi / Trả hàng
              </h2>
              <p className="text-xs text-slate-500">
                Kiểm tra kỹ sản phẩm hoàn kho, hàng đổi mới và số tiền thanh toán / hoàn trả.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onBack}
            disabled={submitting}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-200/70 hover:text-slate-600 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Thông tin hóa đơn gốc & lý do */}
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-2">
            <div className="space-y-1">
              <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Thông tin Hóa đơn gốc
              </div>
              <div>
                <span className="text-slate-500">Hóa đơn:</span>{' '}
                <span className="font-mono font-bold text-emerald-700">#{invoice.ma_hd}</span>
                <span className="ml-2 text-xs text-slate-400">
                  ({formatDateTime(invoice.ngay_lap)})
                </span>
              </div>
              <div>
                <span className="text-slate-500">Khách hàng:</span>{' '}
                <span className="font-semibold text-slate-800">
                  {invoice.ten_kh || 'Khách lẻ'}
                </span>
                {invoice.sdt_kh && <span className="ml-1 text-slate-500">· {invoice.sdt_kh}</span>}
              </div>
              {invoice.so_tien_no_hoa_don > 0 && (
                <div className="text-xs font-semibold text-red-600">
                  Nợ còn lại trên HĐ #{invoice.ma_hd}:{' '}
                  {formatCurrency(invoice.so_tien_no_hoa_don)}
                </div>
              )}
            </div>

            <div className="space-y-1.5 sm:border-l sm:border-slate-200 sm:pl-4">
              <div className="flex items-center gap-2">
                <span className="text-slate-500">Hình thức:</span>
                <LoaiDoiTraBadge loai={loaiDoiTra} />
              </div>
              <div>
                <span className="text-slate-500">Thời gian lập:</span>{' '}
                <span className="font-medium text-slate-800">{formatDateTime(ngayDoiTra)}</span>
              </div>
              <div>
                <span className="text-slate-500">Lý do:</span>{' '}
                <span className="font-medium text-slate-800">{lyDo}</span>
              </div>
            </div>
          </div>

          {/* Danh sách sản phẩm khách trả */}
          <div className="overflow-hidden rounded-xl border border-amber-200">
            <div className="bg-amber-50 px-4 py-2 text-xs font-bold uppercase tracking-wide text-amber-800">
              1. Sản phẩm khách trả lại (Cộng hoàn tồn kho)
            </div>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2 text-left">Sản phẩm</th>
                  <th className="px-3 py-2 text-center">ĐVT</th>
                  <th className="px-3 py-2 text-right">SL trả</th>
                  <th className="px-3 py-2 text-right">Đơn giá mua</th>
                  <th className="px-4 py-2 text-right">Thành tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {itemsTra.map((item, idx) => (
                  <tr key={item.ma_cthd || idx}>
                    <td className="px-4 py-2 font-medium text-slate-800">{item.ten_hh}</td>
                    <td className="px-3 py-2 text-center text-slate-600">{item.ten_dv}</td>
                    <td className="px-3 py-2 text-right font-semibold text-amber-700">
                      +{item.so_luong_tra}
                    </td>
                    <td className="px-3 py-2 text-right text-slate-600">
                      {formatCurrency(item.don_gia)}
                    </td>
                    <td className="px-4 py-2 text-right font-bold text-slate-900">
                      {formatCurrency(item.so_luong_tra * item.don_gia)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Danh sách sản phẩm mới thay thế (nếu đổi hàng) */}
          {isDoiHang && (
            <div className="overflow-hidden rounded-xl border border-indigo-200">
              <div className="bg-indigo-50 px-4 py-2 text-xs font-bold uppercase tracking-wide text-indigo-800">
                2. Sản phẩm mới khách lấy thay thế (Trừ tồn kho FEFO → FIFO)
              </div>
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2 text-left">Sản phẩm mới</th>
                    <th className="px-3 py-2 text-center">ĐVT</th>
                    <th className="px-3 py-2 text-right">SL lấy</th>
                    <th className="px-3 py-2 text-right">Đơn giá</th>
                    <th className="px-4 py-2 text-right">Thành tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {itemsDoi.map((item, idx) => (
                    <tr key={item._id || idx}>
                      <td className="px-4 py-2 font-medium text-slate-800">{item.ten_hh}</td>
                      <td className="px-3 py-2 text-center text-slate-600">{item.ten_dv}</td>
                      <td className="px-3 py-2 text-right font-semibold text-indigo-700">
                        -{item.so_luong_doi}
                      </td>
                      <td className="px-3 py-2 text-right text-slate-600">
                        {formatCurrency(item.don_gia)}
                      </td>
                      <td className="px-4 py-2 text-right font-bold text-slate-900">
                        {formatCurrency(Number(item.so_luong_doi) * Number(item.don_gia))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Tổng kết tài chính */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="text-xs font-medium text-slate-500">Tổng giá trị hàng trả</div>
                <div className="mt-1 text-lg font-extrabold text-amber-700">
                  {formatCurrency(tongTienTra)}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="text-xs font-medium text-slate-500">
                  {isDoiHang ? 'Tổng giá trị hàng mới' : 'Hàng đổi thay thế'}
                </div>
                <div className="mt-1 text-lg font-extrabold text-indigo-700">
                  {formatCurrency(isDoiHang ? tongTienMoi : 0)}
                </div>
              </div>

              {chenhLech > 0 ? (
                <div className="rounded-xl border-2 border-orange-400 bg-orange-50 p-3">
                  <div className="text-xs font-bold uppercase text-orange-700">
                    Khách cần trả thêm
                  </div>
                  <div className="mt-1 text-lg font-extrabold text-orange-700">
                    {formatCurrency(tienKhachTraThem)}
                  </div>
                </div>
              ) : chenhLech < 0 ? (
                <div className="rounded-xl border-2 border-emerald-400 bg-emerald-50 p-3">
                  <div className="text-xs font-bold uppercase text-emerald-700">
                    Cửa hàng hoàn lại khách
                  </div>
                  <div className="mt-1 text-lg font-extrabold text-emerald-700">
                    {formatCurrency(tienHoanLai)}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border-2 border-slate-300 bg-white p-3">
                  <div className="text-xs font-bold uppercase text-slate-600">Chênh lệch</div>
                  <div className="mt-1 text-lg font-extrabold text-slate-800">0 đ (Ngang giá)</div>
                </div>
              )}
            </div>

            {tienHoanLai > 0 && invoice.so_tien_no_hoa_don > 0 && truCongNo && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs text-sky-900">
                <span className="font-semibold">
                  Hóa đơn đang còn nợ: hệ thống sẽ trừ công nợ{' '}
                  <strong>{formatCurrency(soTienTruNoDuKien)}</strong>
                </span>
                <span className="font-bold text-emerald-700">
                  Tiền mặt hoàn thêm: {formatCurrency(tienHoanMatDuKien)}
                </span>
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 border-t bg-slate-50 px-6 py-4">
          <button
            type="button"
            onClick={onBack}
            disabled={submitting}
            className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            Quay lại chỉnh sửa
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={submitting}
            className="flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            {submitting ? 'Đang xử lý...' : 'Xác nhận lưu phiếu & Cập nhật kho'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Modal Chi tiết Phiếu Đổi / Trả (Lịch sử)                           */
/* ------------------------------------------------------------------ */

function ChiTietPhieuDoiTraModal({ phieu, onClose }) {
  if (!phieu) return null;

  const isDoi = phieu.loai_doi_tra === 'DOI_SAN_PHAM';
  const tra = phieu.san_pham_tra;
  const doi = phieu.san_pham_doi;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b bg-slate-50 px-6 py-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${isDoi ? 'bg-indigo-100 text-indigo-700' : 'bg-amber-100 text-amber-700'
                }`}
            >
              <RefreshCw className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-800">
                Phiếu Đổi / Trả #{phieu.ma_dt}
              </h2>
              <p className="text-xs text-slate-500">
                {formatDateTime(phieu.ngay_doi_tra)} · Thu ngân: {phieu.nguoi_lap}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-200/60 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5 text-sm">
          {/* Thông tin hóa đơn gốc */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
            <div className="space-y-1">
              <div className="text-xs font-bold uppercase text-slate-400">Hóa đơn gốc</div>
              <div>
                <span className="text-slate-500">Mã HĐ:</span>{' '}
                <span className="font-mono font-bold text-emerald-700">#{phieu.ma_hd}</span>
              </div>
              <div>
                <span className="text-slate-500">Ngày mua:</span>{' '}
                <span>{formatDateTime(phieu.ngay_lap_hd)}</span>
              </div>
              <div>
                <span className="text-slate-500">Tổng HĐ gốc:</span>{' '}
                <span className="font-semibold">{formatCurrency(phieu.tong_tien_hd)}</span>
              </div>
            </div>

            <div className="space-y-1 sm:border-l sm:border-slate-200 sm:pl-4">
              <div className="text-xs font-bold uppercase text-slate-400">Khách hàng & Lý do</div>
              <div>
                <span className="text-slate-500">Khách hàng:</span>{' '}
                <span className="font-semibold text-slate-800">
                  {phieu.ten_kh || 'Khách lẻ'}
                </span>
                {phieu.sdt_kh && <span className="ml-1 text-slate-400">({phieu.sdt_kh})</span>}
              </div>
              <div className="flex items-center gap-2 pt-0.5">
                <span className="text-slate-500">Loại:</span>
                <LoaiDoiTraBadge loai={phieu.loai_doi_tra} />
              </div>
              <div>
                <span className="text-slate-500">Lý do:</span>{' '}
                <span className="font-medium text-slate-800">{phieu.ly_do}</span>
              </div>
            </div>
          </div>

          {/* Sản phẩm trả */}
          {tra && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4">
              <div className="mb-2 text-xs font-bold uppercase text-amber-800">
                Sản phẩm khách trả (Đã hoàn kho)
              </div>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="font-semibold text-slate-900">{tra.ten_hh}</div>
                  <div className="text-xs text-slate-500">
                    {tra.so_luong} {tra.ten_dv} × {formatCurrency(tra.don_gia)}
                    {tra.ma_vach && <span className="ml-2 font-mono">({tra.ma_vach})</span>}
                  </div>
                </div>
                <div className="text-right font-bold text-amber-700">
                  {formatCurrency(tra.thanh_tien)}
                </div>
              </div>
            </div>
          )}

          {/* Sản phẩm đổi mới */}
          {doi && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
              <div className="mb-2 text-xs font-bold uppercase text-indigo-800">
                Sản phẩm đổi mới (Đã xuất kho FEFO → FIFO)
              </div>
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="font-semibold text-slate-900">{doi.ten_hh}</div>
                  <div className="text-xs text-slate-500">
                    {doi.so_luong} {doi.ten_dv} × {formatCurrency(doi.don_gia)}
                    {doi.ma_vach && <span className="ml-2 font-mono">({doi.ma_vach})</span>}
                  </div>
                </div>
                <div className="text-right font-bold text-indigo-700">
                  {formatCurrency(doi.thanh_tien)}
                </div>
              </div>
            </div>
          )}

          {/* Tổng kết tiền */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            {phieu.tien_khach_tra_them > 0 ? (
              <div className="flex items-center justify-between">
                <span className="font-semibold text-orange-800">Khách đã trả thêm (chênh lệch)</span>
                <span className="text-xl font-extrabold text-orange-700">
                  +{formatCurrency(phieu.tien_khach_tra_them)}
                </span>
              </div>
            ) : phieu.tien_hoan_lai > 0 ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-emerald-800">
                    Tổng tiền cửa hàng hoàn lại
                  </span>
                  <span className="text-xl font-extrabold text-emerald-700">
                    {formatCurrency(phieu.tien_hoan_lai)}
                  </span>
                </div>
                {phieu.tru_cong_no && (
                  <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-800">
                    Đã trừ vào công nợ HĐ #{phieu.ma_hd}:{' '}
                    <strong>{formatCurrency(phieu.tru_cong_no.so_tien)}</strong> · Hoàn tiền mặt:{' '}
                    <strong>
                      {formatCurrency(Math.max(0, phieu.tien_hoan_lai - phieu.tru_cong_no.so_tien))}
                    </strong>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-700">Chênh lệch thanh toán</span>
                <span className="text-lg font-bold text-slate-800">0 đ (Đổi ngang giá)</span>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t bg-slate-50 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Tab 1: Tiếp nhận Đổi / Trả hàng                                    */
/* ------------------------------------------------------------------ */

function TiepNhanDoiTraTab({ refData, onCompleted }) {
  // Bước 1: Tra cứu & chọn hóa đơn gốc
  const [searchKeyword, setSearchKeyword] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState(null);

  // Bước 2: Chọn hình thức xử lý
  const [loaiDoiTra, setLoaiDoiTra] = useState('TRA_HOAN_TIEN'); // 'TRA_HOAN_TIEN' | 'DOI_SAN_PHAM'

  // Bước 3: Chọn sản phẩm trả & lý do & sản phẩm đổi mới
  const [returnQuantities, setReturnQuantities] = useState({}); // { [ma_cthd]: number }
  const [lyDo, setLyDo] = useState('');
  const [ngayDoiTra, setNgayDoiTra] = useState(() => getLocalDateTimeInputValue());
  const [truCongNo, setTruCongNo] = useState(true);

  // Sản phẩm đổi mới (khi DOI_SAN_PHAM)
  const [newProdSearch, setNewProdSearch] = useState('');
  const [itemsDoi, setItemsDoi] = useState([]); // [{ _id, ma_hh, ten_hh, ma_vach, so_luong_ton, units, ma_dv, ten_dv, he_so_quy_doi, don_gia, so_luong_doi }]

  // Bước 4: Xác nhận & phản hồi
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successResult, setSuccessResult] = useState(null);

  const unitsByProduct = useMemo(() => {
    const map = new Map();
    for (const u of refData.units || []) {
      if (!map.has(u.ma_hh)) map.set(u.ma_hh, []);
      map.get(u.ma_hh).push(u);
    }
    return map;
  }, [refData.units]);

  const performInvoiceSearch = useCallback(async (kw = '') => {
    setSearching(true);
    try {
      const res = await doiTraService.traCuuHoaDon({ search: kw });
      setSearchResults(res.data || []);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    performInvoiceSearch('');
  }, [performInvoiceSearch]);

  function handleSelectInvoice(inv) {
    setSelectedInvoice(inv);
    setReturnQuantities({});
    setItemsDoi([]);
    setLyDo('');
    setErrorMsg('');
    setSuccessResult(null);
    setTruCongNo(inv.so_tien_no_hoa_don > 0);
    setNgayDoiTra(getLocalDateTimeInputValue());
  }

  function handleClearInvoice() {
    setSelectedInvoice(null);
    setReturnQuantities({});
    setItemsDoi([]);
    setErrorMsg('');
  }

  // Các dòng hàng khách chọn trả
  const selectedReturnItems = useMemo(() => {
    if (!selectedInvoice) return [];
    return (selectedInvoice.chi_tiet || [])
      .map((line) => {
        const qty = Number(returnQuantities[line.ma_cthd] || 0);
        return {
          ...line,
          so_luong_tra: qty,
        };
      })
      .filter((line) => line.so_luong_tra > 0);
  }, [selectedInvoice, returnQuantities]);

  function setLineReturnQty(line, rawVal) {
    setErrorMsg('');
    const maxQty = Number(line.so_luong_con_co_the_tra || 0);
    if (rawVal === '') {
      setReturnQuantities((prev) => ({ ...prev, [line.ma_cthd]: '' }));
      return;
    }
    const parsed = Number(rawVal);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setReturnQuantities((prev) => ({ ...prev, [line.ma_cthd]: 0 }));
      return;
    }
    const clamped = Math.min(maxQty, parsed);
    setReturnQuantities((prev) => ({ ...prev, [line.ma_cthd]: clamped }));
  }

  // Lọc sản phẩm mới thay thế
  const filteredNewProducts = useMemo(() => {
    const kw = newProdSearch.trim().toLowerCase();
    const list = refData.products || [];
    if (!kw) return list.slice(0, 12);
    return list
      .filter(
        (p) =>
          p.ten_hh.toLowerCase().includes(kw) ||
          (p.ma_vach && p.ma_vach.toLowerCase().includes(kw))
      )
      .slice(0, 12);
  }, [refData.products, newProdSearch]);

  function addReplacementProduct(product) {
    setErrorMsg('');
    if (Number(product.so_luong_ton || 0) <= 0) {
      setErrorMsg(`Sản phẩm "${product.ten_hh}" đã hết hàng trong kho.`);
      return;
    }
    const units = unitsByProduct.get(product.ma_hh) || [];
    if (units.length === 0) {
      setErrorMsg(`Sản phẩm "${product.ten_hh}" chưa có đơn vị tính.`);
      return;
    }
    const baseUnit = units.find((u) => u.la_don_vi_co_so) || units[0];

    setItemsDoi((prev) => {
      const existingIdx = prev.findIndex(
        (x) => x.ma_hh === product.ma_hh && x.ma_dv === baseUnit.ma_dv
      );
      if (existingIdx >= 0) {
        const updated = [...prev];
        updated[existingIdx] = {
          ...updated[existingIdx],
          so_luong_doi: Number(updated[existingIdx].so_luong_doi || 0) + 1,
        };
        return updated;
      }
      return [
        ...prev,
        {
          _id: `${product.ma_hh}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          ma_hh: product.ma_hh,
          ten_hh: product.ten_hh,
          ma_vach: product.ma_vach,
          so_luong_ton: product.so_luong_ton,
          units,
          ma_dv: baseUnit.ma_dv,
          ten_dv: baseUnit.ten_dv,
          he_so_quy_doi: baseUnit.he_so_quy_doi,
          don_gia: baseUnit.gia_ban,
          so_luong_doi: 1,
        },
      ];
    });
  }

  function updateReplacementUnit(rowId, newMaDv) {
    const dvId = Number(newMaDv);
    setItemsDoi((prev) =>
      prev.map((row) => {
        if (row._id !== rowId) return row;
        const unit = row.units.find((u) => u.ma_dv === dvId);
        if (!unit) return row;
        return {
          ...row,
          ma_dv: unit.ma_dv,
          ten_dv: unit.ten_dv,
          he_so_quy_doi: unit.he_so_quy_doi,
          don_gia: unit.gia_ban,
        };
      })
    );
  }

  function updateReplacementQty(rowId, rawVal) {
    const val = rawVal === '' ? '' : Math.max(0, Number(rawVal));
    setItemsDoi((prev) =>
      prev.map((row) => (row._id === rowId ? { ...row, so_luong_doi: val } : row))
    );
  }

  function removeReplacementRow(rowId) {
    setItemsDoi((prev) => prev.filter((row) => row._id !== rowId));
  }

  // Tính toán tài chính
  const tongTienTra = useMemo(
    () =>
      selectedReturnItems.reduce(
        (sum, item) => sum + Math.round(Number(item.so_luong_tra || 0) * Number(item.don_gia || 0)),
        0
      ),
    [selectedReturnItems]
  );

  const tongTienMoi = useMemo(
    () =>
      loaiDoiTra === 'DOI_SAN_PHAM'
        ? itemsDoi.reduce(
          (sum, item) =>
            sum + Math.round(Number(item.so_luong_doi || 0) * Number(item.don_gia || 0)),
          0
        )
        : 0,
    [loaiDoiTra, itemsDoi]
  );

  const chenhLech = useMemo(() => tongTienMoi - tongTienTra, [tongTienMoi, tongTienTra]);
  const tienKhachTraThem = chenhLech > 0 ? chenhLech : 0;
  const tienHoanLai = chenhLech < 0 ? Math.abs(chenhLech) : 0;

  const noHoaDon = Number(selectedInvoice?.so_tien_no_hoa_don || 0);
  const soTienTruNoDuKien =
    tienHoanLai > 0 && noHoaDon > 0 && truCongNo ? Math.min(noHoaDon, tienHoanLai) : 0;
  const tienHoanMatDuKien = Math.max(0, tienHoanLai - soTienTruNoDuKien);

  function handleOpenPreview() {
    setErrorMsg('');
    if (!selectedInvoice) {
      setErrorMsg('Vui lòng tra cứu và chọn hóa đơn gốc ở mục 1 trước khi xác nhận.');
      return;
    }
    if (selectedReturnItems.length === 0) {
      setErrorMsg('Vui lòng nhập số lượng cho ít nhất 1 sản phẩm khách trả.');
      return;
    }
    for (const item of selectedReturnItems) {
      if (item.so_luong_tra > item.so_luong_con_co_the_tra) {
        setErrorMsg(
          `Sản phẩm "${item.ten_hh}" vượt quá số lượng còn có thể trả (${item.so_luong_con_co_the_tra}).`
        );
        return;
      }
    }
    if (!lyDo.trim()) {
      setErrorMsg('Vui lòng nhập lý do đổi / trả hàng.');
      return;
    }
    if (loaiDoiTra === 'DOI_SAN_PHAM') {
      if (itemsDoi.length === 0) {
        setErrorMsg('Vui lòng chọn ít nhất 1 sản phẩm mới khách lấy thay thế.');
        return;
      }
      // Tính tồn khả dụng (bao gồm số lượng vừa trả nếu trùng mã hàng)
      const returnedBaseMap = new Map();
      for (const r of selectedReturnItems) {
        returnedBaseMap.set(
          r.ma_hh,
          (returnedBaseMap.get(r.ma_hh) || 0) + Number(r.so_luong_tra) * Number(r.he_so_quy_doi || 1)
        );
      }
      const neededBaseMap = new Map();
      for (const d of itemsDoi) {
        const sl = Number(d.so_luong_doi);
        if (!Number.isFinite(sl) || sl <= 0) {
          setErrorMsg(`Sản phẩm đổi "${d.ten_hh}": Số lượng phải lớn hơn 0.`);
          return;
        }
        const coSo = sl * Number(d.he_so_quy_doi || 1);
        neededBaseMap.set(d.ma_hh, (neededBaseMap.get(d.ma_hh) || 0) + coSo);
        const available = Number(d.so_luong_ton || 0) + (returnedBaseMap.get(d.ma_hh) || 0);
        if (neededBaseMap.get(d.ma_hh) > available) {
          setErrorMsg(
            `Sản phẩm đổi "${d.ten_hh}" không đủ tồn kho (khả dụng: ${available} đv cơ sở).`
          );
          return;
        }
      }
    }

    setShowPreviewModal(true);
  }

  async function handleConfirmSubmit() {
    setErrorMsg('');
    setSubmitting(true);
    try {
      const payload = {
        ma_hd: selectedInvoice.ma_hd,
        loai_doi_tra: loaiDoiTra,
        ly_do: lyDo.trim(),
        ngay_doi_tra: ngayDoiTra || getLocalDateTimeInputValue(),
        tru_cong_no: truCongNo,
        items_tra: selectedReturnItems.map((item) => ({
          ma_cthd: item.ma_cthd,
          ma_hh: item.ma_hh,
          ma_dv: item.ma_dv,
          so_luong_tra: Number(item.so_luong_tra),
        })),
        items_doi:
          loaiDoiTra === 'DOI_SAN_PHAM'
            ? itemsDoi.map((item) => ({
              ma_hh: item.ma_hh,
              ma_dv: item.ma_dv,
              so_luong_doi: Number(item.so_luong_doi),
              don_gia: Number(item.don_gia || 0),
            }))
            : [],
      };

      const res = await doiTraService.create(payload);
      setShowPreviewModal(false);
      setSuccessResult(res);

      // Reset form & tải lại danh sách hóa đơn + tồn kho mới nhất
      setSelectedInvoice(null);
      setReturnQuantities({});
      setItemsDoi([]);
      setLyDo('');
      performInvoiceSearch(searchKeyword);
      if (onCompleted) onCompleted();
    } catch (err) {
      setErrorMsg(
        err?.response?.data?.message || 'Không thể lưu phiếu đổi trả. Vui lòng thử lại.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Thông báo thành công */}
      {successResult && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm text-emerald-900 shadow-sm">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
            <div>
              <div className="font-bold">{successResult.message}</div>
              <div className="text-xs text-emerald-700">
                Tồn kho đã được cập nhật tự động. Bạn có thể xem lại trong tab Lịch sử Đổi trả.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSuccessResult(null)}
            className="rounded-lg p-1 text-emerald-600 hover:bg-emerald-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* BƯỚC 1: TRA CỨU HÓA ĐƠN GỐC */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
              1
            </span>
            <div>
              <h2 className="text-base font-bold text-slate-800">Tra cứu Hóa đơn gốc</h2>
              <p className="text-xs text-slate-500">
                Nhập mã hóa đơn (#12 hoặc 12), tên khách hàng (nếu quên hóa đơn) hoặc SĐT để tìm.
              </p>
            </div>
          </div>
          {selectedInvoice && (
            <button
              type="button"
              onClick={handleClearInvoice}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Chọn hóa đơn khác
            </button>
          )}
        </div>

        {/* Nếu chưa chọn hóa đơn -> hiển thị thanh tìm kiếm + danh sách kết quả */}
        {!selectedInvoice ? (
          <div className="space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                performInvoiceSearch(searchKeyword);
              }}
              className="flex gap-2"
            >
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchKeyword}
                  onChange={(e) => setSearchKeyword(e.target.value)}
                  placeholder="Nhập mã hóa đơn (#5), tên khách hàng hoặc SĐT..."
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {searching ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                Tra cứu
              </button>
            </form>

            {searching ? (
              <div className="flex items-center justify-center py-10 text-sm text-slate-500">
                <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Đang tra cứu hóa đơn...
              </div>
            ) : searchResults.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white py-10 text-center text-sm text-slate-400">
                Không tìm thấy hóa đơn nào khớp từ khóa.
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="max-h-72 overflow-y-auto divide-y">
                  {searchResults.map((inv) => (
                    <div
                      key={inv.ma_hd}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-emerald-50/50 transition-colors"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-emerald-700">
                            #{inv.ma_hd}
                          </span>
                          <span className="text-xs text-slate-400">
                            {formatDateTime(inv.ngay_lap)}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                            <User className="h-3 w-3 text-slate-400" />
                            {inv.ten_kh || 'Khách lẻ'}
                            {inv.sdt_kh ? ` · ${inv.sdt_kh}` : ''}
                          </span>
                          {inv.so_tien_no_hoa_don > 0 && (
                            <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                              Còn nợ {formatCurrency(inv.so_tien_no_hoa_don)}
                            </span>
                          )}
                          {inv.so_phieu_doi_tra > 0 && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                              Đã đổi trả {inv.so_phieu_doi_tra} lần
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 line-clamp-1">
                          {(inv.chi_tiet || [])
                            .map((c) => `${c.ten_hh} (${c.so_luong} ${c.ten_dv})`)
                            .join(', ')}
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="text-right">
                          <div className="text-sm font-bold text-slate-800">
                            {formatCurrency(inv.tong_tien)}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {inv.chi_tiet?.length || 0} mặt hàng
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={!inv.co_the_doi_tra}
                          onClick={() => handleSelectInvoice(inv)}
                          className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed"
                        >
                          {inv.co_the_doi_tra ? (
                            <>
                              Chọn hóa đơn <ArrowRight className="h-3.5 w-3.5" />
                            </>
                          ) : (
                            'Đã trả hết'
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Banner tóm tắt hóa đơn đang chọn */
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                <Receipt className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-base font-bold text-emerald-700">
                    Hóa đơn #{selectedInvoice.ma_hd}
                  </span>
                  <span className="text-xs text-slate-500">
                    lập lúc {formatDateTime(selectedInvoice.ngay_lap)}
                  </span>
                </div>
                <div className="text-xs text-slate-600">
                  Khách hàng: <strong>{selectedInvoice.ten_kh || 'Khách lẻ'}</strong>
                  {selectedInvoice.sdt_kh && ` · SĐT: ${selectedInvoice.sdt_kh}`}
                  {selectedInvoice.dia_chi_kh && ` · ${selectedInvoice.dia_chi_kh}`}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-4 text-right">
              <div>
                <div className="text-xs text-slate-500">Tổng hóa đơn</div>
                <div className="font-bold text-slate-900">
                  {formatCurrency(selectedInvoice.tong_tien)}
                </div>
              </div>
              {selectedInvoice.so_tien_no_hoa_don > 0 && (
                <div className="rounded-lg bg-red-50 px-3 py-1.5 text-right border border-red-200">
                  <div className="text-[11px] font-semibold text-red-600">Còn nợ trên HĐ</div>
                  <div className="font-bold text-red-700">
                    {formatCurrency(selectedInvoice.so_tien_no_hoa_don)}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* KHI ĐÃ CHỌN HÓA ĐƠN -> HIỂN THỊ BƯỚC 2, BƯỚC 3, BƯỚC 4 */}
      {selectedInvoice && (
        <>
          {/* BƯỚC 2: CHỌN HÌNH THỨC XỬ LÝ */}
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                2
              </span>
              <h2 className="text-base font-bold text-slate-800">Chọn hình thức xử lý</h2>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setLoaiDoiTra('TRA_HOAN_TIEN')}
                className={`flex items-start gap-3 rounded-2xl border-2 p-4 text-left transition-all ${loaiDoiTra === 'TRA_HOAN_TIEN'
                    ? 'border-amber-500 bg-amber-50/70 shadow-sm'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${loaiDoiTra === 'TRA_HOAN_TIEN'
                      ? 'bg-amber-500 text-white'
                      : 'bg-slate-100 text-slate-600'
                    }`}
                >
                  <RotateCcw className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-bold text-slate-900">Trả hàng hoàn tiền</div>
                  <div className="mt-0.5 text-xs text-slate-600">
                    Khách trả hàng, cửa hàng hoàn tiền mặt (hoặc trừ công nợ) và cộng hoàn tồn kho.
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setLoaiDoiTra('DOI_SAN_PHAM')}
                className={`flex items-start gap-3 rounded-2xl border-2 p-4 text-left transition-all ${loaiDoiTra === 'DOI_SAN_PHAM'
                    ? 'border-indigo-500 bg-indigo-50/70 shadow-sm'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${loaiDoiTra === 'DOI_SAN_PHAM'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600'
                    }`}
                >
                  <ArrowLeftRight className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-bold text-slate-900">Đổi sang sản phẩm khác</div>
                  <div className="mt-0.5 text-xs text-slate-600">
                    Hoàn tồn sản phẩm cũ, xuất kho FEFO → FIFO sản phẩm mới và bù trừ tiền chênh lệch.
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* BƯỚC 3: CHỌN SẢN PHẨM TRẢ + LÝ DO + (KHUNG CHỌN SẢN PHẨM MỚI) */}
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                3
              </span>
              <h2 className="text-base font-bold text-slate-800">
                Chọn sản phẩm trả từ hóa đơn & Lý do đổi trả
              </h2>
            </div>

            {/* Bảng hàng hóa trong hóa đơn gốc */}
            <div className="overflow-hidden rounded-xl border border-slate-200">
              <table className="w-full text-sm">
                <thead className="bg-slate-100 text-xs font-bold uppercase text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Mặt hàng đã mua</th>
                    <th className="px-3 py-2.5 text-center">ĐVT</th>
                    <th className="px-3 py-2.5 text-right">Đã mua</th>
                    <th className="px-3 py-2.5 text-right">Đã trả</th>
                    <th className="px-3 py-2.5 text-right">Còn thể trả</th>
                    <th className="px-3 py-2.5 text-right">Đơn giá mua</th>
                    <th className="px-3 py-2.5 text-center">Số lượng trả</th>
                    <th className="px-4 py-2.5 text-right">Thành tiền trả</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(selectedInvoice.chi_tiet || []).map((line) => {
                    const qtyTra = Number(returnQuantities[line.ma_cthd] || 0);
                    const maxTra = Number(line.so_luong_con_co_the_tra || 0);
                    const isDisabled = maxTra <= 0;
                    const thanhTienTra = Math.round(qtyTra * Number(line.don_gia || 0));

                    return (
                      <tr
                        key={line.ma_cthd}
                        className={`${qtyTra > 0
                            ? 'bg-amber-50/70'
                            : isDisabled
                              ? 'bg-slate-50 text-slate-400'
                              : 'hover:bg-slate-50'
                          }`}
                      >
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-800">{line.ten_hh}</div>
                          {line.ma_vach && (
                            <div className="font-mono text-[11px] text-slate-400">
                              {line.ma_vach}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 text-center">{line.ten_dv}</td>
                        <td className="px-3 py-3 text-right">{line.so_luong_da_mua}</td>
                        <td className="px-3 py-3 text-right text-slate-500">
                          {line.so_luong_da_tra}
                        </td>
                        <td className="px-3 py-3 text-right font-semibold text-emerald-700">
                          {maxTra}
                        </td>
                        <td className="px-3 py-3 text-right">{formatCurrency(line.don_gia)}</td>
                        <td className="px-3 py-3">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              disabled={isDisabled || qtyTra <= 0}
                              onClick={() => setLineReturnQty(line, Math.max(0, qtyTra - 1))}
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <input
                              type="number"
                              min="0"
                              max={maxTra}
                              step="any"
                              disabled={isDisabled}
                              value={returnQuantities[line.ma_cthd] ?? 0}
                              onChange={(e) => setLineReturnQty(line, e.target.value)}
                              className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center text-sm font-bold focus:outline-none focus:ring-2 focus:ring-amber-400 disabled:bg-slate-100"
                            />
                            <button
                              type="button"
                              disabled={isDisabled || qtyTra >= maxTra}
                              onClick={() => setLineReturnQty(line, Math.min(maxTra, qtyTra + 1))}
                              className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                            {!isDisabled && qtyTra < maxTra && (
                              <button
                                type="button"
                                onClick={() => setLineReturnQty(line, maxTra)}
                                className="ml-1 rounded-md bg-amber-100 px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-200"
                              >
                                Hết
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-amber-700">
                          {formatCurrency(thanhTienTra)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Khung chọn sản phẩm mới thay thế (chỉ hiện khi DOI_SAN_PHAM) */}
            {loaiDoiTra === 'DOI_SAN_PHAM' && (
              <div className="grid grid-cols-1 gap-4 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 lg:grid-cols-12">
                {/* Bên trái: Tìm & thêm sản phẩm mới */}
                <div className="space-y-3 lg:col-span-5">
                  <div className="text-sm font-bold text-indigo-900">
                    Chọn sản phẩm mới thay thế
                  </div>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={newProdSearch}
                      onChange={(e) => setNewProdSearch(e.target.value)}
                      placeholder="Tìm tên sản phẩm hoặc mã vạch..."
                      className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                    />
                  </div>
                  <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                    {filteredNewProducts.map((p) => {
                      const units = unitsByProduct.get(p.ma_hh) || [];
                      const baseUnit = units.find((u) => u.la_don_vi_co_so) || units[0];
                      return (
                        <button
                          key={p.ma_hh}
                          type="button"
                          onClick={() => addReplacementProduct(p)}
                          className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-xs hover:border-indigo-400 hover:bg-indigo-50/40 transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-slate-800">{p.ten_hh}</div>
                            <div className="text-[11px] text-slate-400">
                              Tồn: {p.so_luong_ton} {baseUnit?.ten_dv || ''}
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <div className="font-bold text-indigo-700">
                              {formatCurrency(baseUnit?.gia_ban || 0)}
                            </div>
                            <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-indigo-600">
                              <Plus className="h-3 w-3" /> Chọn
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Bên phải: Danh sách sản phẩm khách lấy thay thế */}
                <div className="space-y-3 lg:col-span-7">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-indigo-900">
                      Danh sách hàng đổi mới ({itemsDoi.length})
                    </span>
                    {itemsDoi.length > 0 && (
                      <span className="text-xs font-bold text-indigo-700">
                        Tổng: {formatCurrency(tongTienMoi)}
                      </span>
                    )}
                  </div>

                  {itemsDoi.length === 0 ? (
                    <div className="flex h-52 flex-col items-center justify-center rounded-xl border border-dashed border-indigo-300 bg-white/80 text-center text-xs text-slate-400">
                      <Package className="mb-2 h-8 w-8 opacity-40" />
                      Bấm chọn sản phẩm bên trái để thêm vào danh sách đổi mới.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                      {itemsDoi.map((row) => {
                        const lineTotal =
                          Math.round(Number(row.so_luong_doi || 0) * Number(row.don_gia || 0));
                        return (
                          <div
                            key={row._id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-white p-3 text-sm"
                          >
                            <div className="min-w-[140px] flex-1">
                              <div className="font-semibold text-slate-800">{row.ten_hh}</div>
                              <div className="text-xs text-slate-400">
                                Tồn kho: {row.so_luong_ton}
                              </div>
                            </div>

                            <select
                              value={row.ma_dv}
                              onChange={(e) => updateReplacementUnit(row._id, e.target.value)}
                              className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-400"
                            >
                              {row.units.map((u) => (
                                <option key={u.ma_dv} value={u.ma_dv}>
                                  {u.ten_dv} ({formatCurrency(u.gia_ban)})
                                </option>
                              ))}
                            </select>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  updateReplacementQty(
                                    row._id,
                                    Math.max(1, Number(row.so_luong_doi || 1) - 1)
                                  )
                                }
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-300 hover:bg-slate-100"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <input
                                type="number"
                                min="1"
                                step="any"
                                value={row.so_luong_doi}
                                onChange={(e) => updateReplacementQty(row._id, e.target.value)}
                                className="w-14 rounded-lg border border-slate-300 px-2 py-1 text-center text-sm font-bold"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  updateReplacementQty(
                                    row._id,
                                    Number(row.so_luong_doi || 0) + 1
                                  )
                                }
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-300 hover:bg-slate-100"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <div className="w-24 text-right font-bold text-indigo-700">
                              {formatCurrency(lineTotal)}
                            </div>

                            <button
                              type="button"
                              onClick={() => removeReplacementRow(row._id)}
                              className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-500"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Lý do & thời gian */}
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-3">
              <div className="sm:col-span-2 space-y-2">
                <label className="block text-xs font-bold uppercase text-slate-600">
                  Lý do đổi / trả <span className="text-red-500">*</span>
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {LY_DO_GOI_Y.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setLyDo(chip)}
                      className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${lyDo === chip
                          ? 'border-emerald-500 bg-emerald-100 text-emerald-800'
                          : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100'
                        }`}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={lyDo}
                  onChange={(e) => setLyDo(e.target.value)}
                  placeholder="Nhập lý do cụ thể (vd: Hộp sữa bị móp, đổi sang vị ít đường)..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase text-slate-600">
                  Thời gian đổi trả
                </label>
                <input
                  type="datetime-local"
                  value={ngayDoiTra}
                  onChange={(e) => setNgayDoiTra(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
                />
              </div>
            </div>
          </div>

          {/* BƯỚC 4: TỔNG KẾT TÀI CHÍNH & NÚT XEM TRƯỚC */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                4
              </span>
              <h2 className="text-base font-bold text-slate-800">Tổng kết tài chính</h2>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-xs font-semibold uppercase text-slate-500">
                  Tổng giá trị hàng trả
                </div>
                <div className="mt-1 text-2xl font-extrabold text-amber-700">
                  {formatCurrency(tongTienTra)}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-xs font-semibold uppercase text-slate-500">
                  {loaiDoiTra === 'DOI_SAN_PHAM' ? 'Tổng giá trị hàng mới' : 'Hàng đổi mới'}
                </div>
                <div className="mt-1 text-2xl font-extrabold text-indigo-700">
                  {formatCurrency(tongTienMoi)}
                </div>
              </div>

              {chenhLech > 0 ? (
                <div className="rounded-xl border-2 border-orange-400 bg-orange-50 p-4">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-orange-700">
                    <Wallet className="h-4 w-4" /> Khách cần trả thêm
                  </div>
                  <div className="mt-1 text-2xl font-extrabold text-orange-700">
                    {formatCurrency(tienKhachTraThem)}
                  </div>
                </div>
              ) : chenhLech < 0 ? (
                <div className="rounded-xl border-2 border-emerald-400 bg-emerald-50 p-4">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-emerald-700">
                    <Banknote className="h-4 w-4" /> Cửa hàng hoàn lại cho khách
                  </div>
                  <div className="mt-1 text-2xl font-extrabold text-emerald-700">
                    {formatCurrency(tienHoanLai)}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border-2 border-slate-300 bg-slate-50 p-4">
                  <div className="text-xs font-bold uppercase text-slate-500">Chênh lệch</div>
                  <div className="mt-1 text-2xl font-extrabold text-slate-800">0 đ</div>
                </div>
              )}
            </div>

            {/* Tùy chọn trừ công nợ nếu hóa đơn đang còn nợ */}
            {tienHoanLai > 0 && selectedInvoice.so_tien_no_hoa_don > 0 && (
              <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 space-y-2">
                <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-sky-900">
                  <input
                    type="checkbox"
                    checked={truCongNo}
                    onChange={(e) => setTruCongNo(e.target.checked)}
                    className="h-4 w-4 rounded border-sky-400 text-sky-600 focus:ring-sky-500"
                  />
                  <span>
                    Trừ trực tiếp vào công nợ của Hóa đơn #{selectedInvoice.ma_hd} (đang nợ{' '}
                    {formatCurrency(selectedInvoice.so_tien_no_hoa_don)})
                  </span>
                </label>
                {truCongNo ? (
                  <div className="pl-6 text-xs text-sky-800">
                    Sẽ trừ nợ: <strong>{formatCurrency(soTienTruNoDuKien)}</strong> · Hoàn tiền
                    mặt còn lại: <strong>{formatCurrency(tienHoanMatDuKien)}</strong>
                  </div>
                ) : (
                  <div className="pl-6 text-xs text-sky-800">
                    Hoàn toàn bộ bằng tiền mặt: <strong>{formatCurrency(tienHoanLai)}</strong> (giữ
                    nguyên dư nợ cũ)
                  </div>
                )}
              </div>
            )}

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={handleOpenPreview}
                disabled={selectedReturnItems.length === 0}
                className="flex items-center gap-2 rounded-xl bg-emerald-600 px-7 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Eye className="h-4 w-4" />
                Xem trước & Xác nhận Đổi trả
              </button>
            </div>
          </div>
        </>
      )}

      {/* Modal Xem trước */}
      {showPreviewModal && selectedInvoice && (
        <PreviewDoiTraModal
          invoice={selectedInvoice}
          loaiDoiTra={loaiDoiTra}
          ngayDoiTra={ngayDoiTra}
          lyDo={lyDo.trim()}
          itemsTra={selectedReturnItems}
          itemsDoi={itemsDoi}
          tongTienTra={tongTienTra}
          tongTienMoi={tongTienMoi}
          chenhLech={chenhLech}
          tienHoanLai={tienHoanLai}
          tienKhachTraThem={tienKhachTraThem}
          truCongNo={truCongNo}
          soTienTruNoDuKien={soTienTruNoDuKien}
          tienHoanMatDuKien={tienHoanMatDuKien}
          submitting={submitting}
          errorMsg={errorMsg}
          onBack={() => setShowPreviewModal(false)}
          onConfirm={handleConfirmSubmit}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Tab 2: Lịch sử Đổi trả hàng hóa                                    */
/* ------------------------------------------------------------------ */

function LichSuDoiTraTab() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);

  const [search, setSearch] = useState('');
  const [loaiFilter, setLoaiFilter] = useState('');
  const [tuNgay, setTuNgay] = useState('');
  const [denNgay, setDenNgay] = useState('');

  const [detailPhieu, setDetailPhieu] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await doiTraService.getAll({
        search,
        loai: loaiFilter,
        tu_ngay: tuNgay,
        den_ngay: denNgay,
      });
      setRecords(res.data || []);
    } catch {
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [search, loaiFilter, tuNgay, denNgay]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  async function openDetail(maDt) {
    setLoadingDetail(true);
    try {
      const res = await doiTraService.getDetail(maDt);
      setDetailPhieu(res.data);
    } catch {
      /* ignore */
    } finally {
      setLoadingDetail(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Thanh lọc */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="relative min-w-56 flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm mã phiếu (#id), mã HĐ, tên khách hàng, tên sản phẩm..."
            className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
          />
        </div>

        <select
          value={loaiFilter}
          onChange={(e) => setLoaiFilter(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
        >
          <option value="">Tất cả loại</option>
          <option value="TRA_HOAN_TIEN">Trả hàng hoàn tiền</option>
          <option value="DOI_SAN_PHAM">Đổi sang sản phẩm khác</option>
        </select>

        <div className="flex items-center gap-2 text-sm text-slate-600">
          <span>Từ</span>
          <input
            type="date"
            value={tuNgay}
            onChange={(e) => setTuNgay(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
          />
          <span>đến</span>
          <input
            type="date"
            value={denNgay}
            onChange={(e) => setDenNgay(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
          />
        </div>
      </div>

      {/* Bảng lịch sử */}
      {loading ? (
        <div className="flex justify-center py-16 text-slate-500">
          <Loader2 className="mr-2 h-7 w-7 animate-spin" />
          Đang tải...
        </div>
      ) : records.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-slate-400">
          <ClipboardList className="mb-3 h-14 w-14 opacity-30" />
          <p className="text-sm">Chưa có phiếu đổi trả nào.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 text-left">Mã phiếu</th>
                <th className="px-4 py-3 text-left">Thời gian</th>
                <th className="px-4 py-3 text-left">HĐ gốc</th>
                <th className="px-4 py-3 text-left">Khách hàng</th>
                <th className="px-4 py-3 text-left">Loại</th>
                <th className="px-4 py-3 text-left">Sản phẩm trả / đổi</th>
                <th className="px-4 py-3 text-left">Lý do</th>
                <th className="px-4 py-3 text-right">Hoàn / Thu thêm</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {records.map((item) => (
                <tr key={item.ma_dt} className="hover:bg-slate-50 transition-colors">
                  <td className="px-4 py-3 font-mono font-bold text-emerald-700">
                    #{item.ma_dt}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {formatDateTime(item.ngay_doi_tra)}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700">
                    #{item.ma_hd}
                  </td>
                  <td className="px-4 py-3">
                    {item.ten_kh ? (
                      <div>
                        <div className="font-medium text-slate-800">{item.ten_kh}</div>
                        {item.sdt_kh && (
                          <div className="text-[11px] text-slate-400">{item.sdt_kh}</div>
                        )}
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">Khách lẻ</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <LoaiDoiTraBadge loai={item.loai_doi_tra} />
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <div className="font-medium text-amber-800">
                      Trả: {item.ten_hh_tra} (×{item.so_luong_tra} {item.ten_dv_tra})
                    </div>
                    {item.ten_hh_doi && (
                      <div className="mt-0.5 font-medium text-indigo-700">
                        Đổi: {item.ten_hh_doi} (×{item.so_luong_doi} {item.ten_dv_doi})
                      </div>
                    )}
                  </td>
                  <td className="max-w-[180px] truncate px-4 py-3 text-xs text-slate-600">
                    {item.ly_do}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {item.tien_khach_tra_them > 0 ? (
                      <div>
                        <div className="font-bold text-orange-700">
                          +{formatCurrency(item.tien_khach_tra_them)}
                        </div>
                        <div className="text-[11px] text-orange-500">Khách trả thêm</div>
                      </div>
                    ) : item.tien_hoan_lai > 0 ? (
                      <div>
                        <div className="font-bold text-emerald-700">
                          -{formatCurrency(item.tien_hoan_lai)}
                        </div>
                        <div className="text-[11px] text-emerald-600">Hoàn lại khách</div>
                      </div>
                    ) : (
                      <span className="text-xs font-medium text-slate-500">0 đ</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openDetail(item.ma_dt)}
                      disabled={loadingDetail}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-200"
                    >
                      <Eye className="h-3.5 w-3.5" /> Xem
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {detailPhieu && (
        <ChiTietPhieuDoiTraModal phieu={detailPhieu} onClose={() => setDetailPhieu(null)} />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Main Page                                                          */
/* ------------------------------------------------------------------ */

export default function DoiTraPage() {
  const [activeTab, setActiveTab] = useState('tiep-nhan');
  const [refData, setRefData] = useState({ products: [], units: [], categories: [] });
  const [refLoading, setRefLoading] = useState(true);
  const [refError, setRefError] = useState('');

  const loadRefData = useCallback(async () => {
    setRefLoading(true);
    setRefError('');
    try {
      const res = await doiTraService.getReferenceData();
      setRefData(res.data || { products: [], units: [], categories: [] });
    } catch {
      setRefError('Không tải được danh mục sản phẩm. Vui lòng thử lại.');
    } finally {
      setRefLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRefData();
  }, [loadRefData]);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100">
            <RefreshCw className="h-6 w-6 text-emerald-700" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Đổi trả hàng hóa</h1>
            <p className="text-sm text-slate-500">
              Tra cứu hóa đơn gốc, hoàn tiền / trừ công nợ hoặc đổi sang sản phẩm khác & cập nhật tồn kho
            </p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 rounded-2xl border border-slate-200 bg-slate-100 p-1">
        {[
          { key: 'tiep-nhan', label: 'Tiếp nhận Đổi / Trả hàng', icon: RefreshCw },
          { key: 'lich-su', label: 'Lịch sử Đổi trả hàng hóa', icon: History },
        ].map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all ${activeTab === key
                ? 'bg-white text-emerald-700 shadow'
                : 'text-slate-600 hover:text-slate-800'
              }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        {activeTab === 'tiep-nhan' && (
          <>
            {refLoading ? (
              <div className="flex items-center justify-center py-20 text-slate-500">
                <Loader2 className="mr-3 h-7 w-7 animate-spin" /> Đang tải dữ liệu...
              </div>
            ) : refError ? (
              <div className="flex flex-col items-center gap-3 py-16 text-red-600">
                <AlertCircle className="h-8 w-8" />
                <p className="text-sm">{refError}</p>
                <button
                  type="button"
                  onClick={loadRefData}
                  className="mt-2 rounded-xl bg-red-100 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-200"
                >
                  Thử lại
                </button>
              </div>
            ) : (
              <TiepNhanDoiTraTab refData={refData} onCompleted={loadRefData} />
            )}
          </>
        )}
        {activeTab === 'lich-su' && <LichSuDoiTraTab />}
      </div>
    </div>
  );
}
