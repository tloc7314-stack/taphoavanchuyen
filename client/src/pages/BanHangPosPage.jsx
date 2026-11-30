import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  Barcode,
  CheckCircle2,
  ClipboardList,
  Eye,
  History,
  Loader2,
  Minus,
  Package,
  Plus,
  Printer,
  Receipt,
  Search,
  ShoppingCart,
  Trash2,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { hoaDonService } from '../services/api';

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

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function printReceiptK80(hoaDon) {
  if (!hoaDon) return;
  const rowsHtml = (hoaDon.chi_tiet || [])
    .map(
      (item, idx) => `
      <tr>
        <td style="padding:4px 0; border-bottom:1px dashed #ddd;">
          <div style="font-weight:600;">${idx + 1}. ${escapeHtml(item.ten_hh)}</div>
          <div style="font-size:11px; color:#444;">
            ${item.so_luong} ${escapeHtml(item.ten_dv)} × ${Number(item.don_gia || 0).toLocaleString('vi-VN')}
          </div>
        </td>
        <td style="padding:4px 0; text-align:right; font-weight:600; border-bottom:1px dashed #ddd; vertical-align:bottom;">
          ${Number(item.thanh_tien || 0).toLocaleString('vi-VN')}
        </td>
      </tr>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Hóa đơn #${hoaDon.ma_hd}</title>
  <style>
    @page { size: 80mm auto; margin: 4mm; }
    body {
      font-family: 'Segoe UI', Arial, sans-serif;
      width: 72mm;
      margin: 0 auto;
      color: #111;
      font-size: 12px;
      line-height: 1.4;
    }
    .center { text-align: center; }
    .divider { border-top: 1px dashed #333; margin: 8px 0; }
    table { width: 100%; border-collapse: collapse; }
    .row { display: flex; justify-content: space-between; margin: 3px 0; }
    .bold { font-weight: 700; }
  </style>
</head>
<body>
  <div class="center">
    <div style="font-size:15px; font-weight:800; text-transform:uppercase;">TẠP HÓA VÂN CHUYỂN</div>
    <div style="font-size:11px; color:#555;">Hóa đơn bán lẻ tại quầy</div>
  </div>
  <div class="divider"></div>
  <div><span class="bold">Số HĐ:</span> #${hoaDon.ma_hd}</div>
  <div><span class="bold">Ngày giờ:</span> ${escapeHtml(formatDateTime(hoaDon.ngay_lap))}</div>
  <div><span class="bold">Thu ngân:</span> ${escapeHtml(hoaDon.nguoi_lap || 'Chủ cửa hàng')}</div>
  <div><span class="bold">Khách hàng:</span> ${escapeHtml(hoaDon.ten_kh || 'Khách lẻ')}</div>
  ${hoaDon.sdt_kh ? `<div><span class="bold">SĐT:</span> ${escapeHtml(hoaDon.sdt_kh)}</div>` : ''}
  ${hoaDon.dia_chi_kh ? `<div><span class="bold">Địa chỉ:</span> ${escapeHtml(hoaDon.dia_chi_kh)}</div>` : ''}
  <div class="divider"></div>
  <table>
    <thead>
      <tr style="border-bottom:1px solid #333; font-size:11px;">
        <th style="text-align:left; padding-bottom:4px;">Mặt hàng</th>
        <th style="text-align:right; padding-bottom:4px;">Thành tiền</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="divider"></div>
  <div class="row bold" style="font-size:14px;">
    <span>TỔNG CỘNG:</span>
    <span>${formatCurrency(hoaDon.tong_tien)}</span>
  </div>
  <div class="row">
    <span>Khách đưa:</span>
    <span>${formatCurrency(hoaDon.tien_khach_dua)}</span>
  </div>
  ${Number(hoaDon.so_tien_no || 0) > 0
      ? `<div class="row bold" style="color:#b91c1c;">
           <span>GHI NỢ:</span>
           <span>${formatCurrency(hoaDon.so_tien_no)}</span>
         </div>`
      : `<div class="row bold">
           <span>Tiền thừa:</span>
           <span>${formatCurrency(hoaDon.tien_thua)}</span>
         </div>`
    }
  ${hoaDon.ghi_chu_no
      ? `<div style="margin-top:6px; font-size:11px; color:#444;">Ghi chú: ${escapeHtml(hoaDon.ghi_chu_no)}</div>`
      : ''
    }
  <div class="divider"></div>
  <div class="center" style="font-size:11px; margin-top:6px;">
    Cảm ơn quý khách &amp; Hẹn gặp lại!
  </div>
  <script>
    window.onload = function () {
      window.focus();
      window.print();
    };
  </script>
</body>
</html>`;

  const printWin = window.open('', '_blank', 'width=380,height=680');
  if (printWin) {
    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
  }
}

/* ------------------------------------------------------------------ */
/*  Modal Xem trước & In Hóa đơn khổ K80                               */
/* ------------------------------------------------------------------ */

function HoaDonK80Modal({ hoaDon, onClose, title = 'Hóa đơn bán lẻ (K80)' }) {
  if (!hoaDon) return null;

  const hasDebt = Number(hoaDon.so_tien_no || 0) > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header Modal */}
        <div className="flex items-center justify-between border-b bg-slate-50 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <Receipt className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800">{title}</h2>
              <p className="text-xs text-slate-500">Hóa đơn #{hoaDon.ma_hd}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Nội dung phiếu K80 */}
        <div className="flex-1 overflow-y-auto bg-slate-100 p-4">
          <div className="mx-auto max-w-[320px] rounded-lg border border-slate-200 bg-white p-5 font-mono text-xs text-slate-800 shadow-sm">
            <div className="text-center">
              <div className="text-sm font-extrabold tracking-wide text-slate-900">
                TẠP HÓA VÂN CHUYỂN
              </div>
              <div className="text-[11px] text-slate-500">Hóa đơn bán lẻ tại quầy</div>
            </div>

            <div className="my-3 border-t border-dashed border-slate-300" />

            <div className="space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-500">Số HĐ:</span>
                <span className="font-bold">#{hoaDon.ma_hd}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Thời gian:</span>
                <span>{formatDateTime(hoaDon.ngay_lap)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Thu ngân:</span>
                <span>{hoaDon.nguoi_lap || 'Chủ cửa hàng'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Khách hàng:</span>
                <span className="font-semibold">{hoaDon.ten_kh || 'Khách lẻ'}</span>
              </div>
              {hoaDon.sdt_kh && (
                <div className="flex justify-between">
                  <span className="text-slate-500">SĐT:</span>
                  <span>{hoaDon.sdt_kh}</span>
                </div>
              )}
              {hoaDon.dia_chi_kh && (
                <div className="flex justify-between gap-2">
                  <span className="shrink-0 text-slate-500">Địa chỉ:</span>
                  <span className="text-right">{hoaDon.dia_chi_kh}</span>
                </div>
              )}
            </div>

            <div className="my-3 border-t border-dashed border-slate-300" />

            <div className="space-y-2">
              <div className="flex justify-between border-b border-slate-300 pb-1 text-[11px] font-bold uppercase text-slate-600">
                <span>Mặt hàng</span>
                <span>T.Tiền</span>
              </div>
              {(hoaDon.chi_tiet || []).map((item, idx) => (
                <div key={item.ma_cthd || idx} className="border-b border-dashed border-slate-200 pb-1.5">
                  <div className="font-semibold text-slate-900">
                    {idx + 1}. {item.ten_hh}
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-600">
                    <span>
                      {item.so_luong} {item.ten_dv} × {Number(item.don_gia || 0).toLocaleString('vi-VN')}
                    </span>
                    <span className="font-bold text-slate-900">
                      {Number(item.thanh_tien || 0).toLocaleString('vi-VN')}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="my-3 border-t border-dashed border-slate-300" />

            <div className="space-y-1.5">
              <div className="flex justify-between text-sm font-extrabold text-slate-900">
                <span>TỔNG CỘNG:</span>
                <span>{formatCurrency(hoaDon.tong_tien)}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-600">Khách đưa:</span>
                <span className="font-semibold">{formatCurrency(hoaDon.tien_khach_dua)}</span>
              </div>
              {hasDebt ? (
                <div className="flex justify-between rounded bg-red-50 px-2 py-1 text-xs font-bold text-red-700">
                  <span>GHI NỢ:</span>
                  <span>{formatCurrency(hoaDon.so_tien_no)}</span>
                </div>
              ) : (
                <div className="flex justify-between rounded bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-700">
                  <span>Tiền thừa:</span>
                  <span>{formatCurrency(hoaDon.tien_thua)}</span>
                </div>
              )}
              {hoaDon.ghi_chu_no && (
                <div className="pt-1 text-[11px] italic text-slate-500">
                  Ghi chú: {hoaDon.ghi_chu_no}
                </div>
              )}
            </div>

            <div className="my-3 border-t border-dashed border-slate-300" />
            <div className="text-center text-[11px] text-slate-500">
              Cảm ơn quý khách & Hẹn gặp lại!
            </div>
          </div>
        </div>

        {/* Footer Modal */}
        <div className="flex items-center justify-end gap-2.5 border-t bg-white px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={() => printReceiptK80(hoaDon)}
            className="flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white shadow hover:bg-emerald-700"
          >
            <Printer className="h-4 w-4" />
            In hóa đơn (K80)
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Modal Xem trước & Xác nhận Hóa đơn trước khi thanh toán            */
/* ------------------------------------------------------------------ */

function PreviewHoaDonModal({
  ngayLap,
  customerInfo,
  ghiChu,
  cart,
  tongTien,
  tienKhachDua,
  tienThua,
  soTienNo,
  isGhiNo,
  autoPrintAfterSave,
  onToggleAutoPrint,
  submitting,
  errorMsg,
  onBack,
  onConfirm,
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b bg-emerald-50/70 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
              <Receipt className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Xem trước & Xác nhận Hóa đơn
              </h2>
              <p className="text-xs text-slate-600">
                Kiểm tra lại sản phẩm, khách hàng và tiền thanh toán trước khi lưu hóa đơn.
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
          {/* Thông tin cửa hàng & khách hàng */}
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-2">
            <div className="space-y-1">
              <div className="text-xs font-bold uppercase tracking-wide text-emerald-700">
                Cửa hàng Tạp Hóa Vân Chuyển
              </div>
              <div>
                <span className="text-slate-500">Thời gian lập:</span>{' '}
                <span className="font-semibold text-slate-800">{formatDateTime(ngayLap)}</span>
              </div>
              <div>
                <span className="text-slate-500">Ghi chú:</span>{' '}
                <span className="text-slate-700">
                  {ghiChu?.trim() ? ghiChu.trim() : <span className="italic text-slate-400">Không có</span>}
                </span>
              </div>
            </div>

            <div className="space-y-1 sm:border-l sm:border-slate-200 sm:pl-4">
              <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Thông tin khách hàng
              </div>
              <div>
                <span className="text-slate-500">Khách hàng:</span>{' '}
                <span className="font-bold text-slate-900">
                  {customerInfo?.ten_kh || 'Khách lẻ'}
                </span>
              </div>
              {customerInfo?.so_dien_thoai && (
                <div>
                  <span className="text-slate-500">SĐT:</span>{' '}
                  <span className="font-medium text-slate-800">{customerInfo.so_dien_thoai}</span>
                </div>
              )}
              {customerInfo?.dia_chi && (
                <div>
                  <span className="text-slate-500">Địa chỉ:</span>{' '}
                  <span className="font-medium text-slate-800">{customerInfo.dia_chi}</span>
                </div>
              )}
            </div>
          </div>

          {/* Danh sách sản phẩm khách mua */}
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-100 text-xs font-bold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 text-left">Sản phẩm</th>
                  <th className="px-3 py-2.5 text-center">ĐVT</th>
                  <th className="px-3 py-2.5 text-right">Số lượng</th>
                  <th className="px-3 py-2.5 text-right">Đơn giá</th>
                  <th className="px-4 py-2.5 text-right">Thành tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {cart.map((item, idx) => {
                  const sl = Number(item.so_luong || 0);
                  const donGia = Number(item.don_gia || 0);
                  const thanhTien = sl * donGia;
                  return (
                    <tr key={item._id || idx} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-slate-800">
                          {idx + 1}. {item.ten_hh}
                        </div>
                        {item.ma_vach && (
                          <div className="font-mono text-[11px] text-slate-400">{item.ma_vach}</div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center text-slate-700">{item.ten_dv}</td>
                      <td className="px-3 py-2.5 text-right font-semibold text-slate-800">{sl}</td>
                      <td className="px-3 py-2.5 text-right text-slate-700">
                        {formatCurrency(donGia)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-emerald-700">
                        {formatCurrency(thanhTien)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Tổng kết thanh toán */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="text-xs font-medium text-slate-500">Tổng tiền hóa đơn</div>
                <div className="mt-1 text-lg font-extrabold text-slate-900">
                  {formatCurrency(tongTien)}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="text-xs font-medium text-slate-500">Tiền khách đưa</div>
                <div className="mt-1 text-lg font-extrabold text-sky-700">
                  {formatCurrency(tienKhachDua)}
                </div>
              </div>
              {isGhiNo ? (
                <div className="rounded-xl border-2 border-red-400 bg-red-50 p-3">
                  <div className="text-xs font-bold uppercase text-red-700">Số tiền ghi nợ</div>
                  <div className="mt-1 text-lg font-extrabold text-red-700">
                    {formatCurrency(soTienNo)}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border-2 border-emerald-400 bg-emerald-50 p-3">
                  <div className="text-xs font-bold uppercase text-emerald-700">
                    Tiền thừa trả khách
                  </div>
                  <div className="mt-1 text-lg font-extrabold text-emerald-700">
                    {formatCurrency(tienThua)}
                  </div>
                </div>
              )}
            </div>

            {isGhiNo && (
              <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-100/80 px-4 py-2.5 text-xs font-semibold text-red-800">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                <span>
                  Khách thanh toán thiếu {formatCurrency(soTienNo)} — hệ thống sẽ tự động ghi nợ cho{' '}
                  <strong>{customerInfo?.ten_kh}</strong> và trừ tồn kho ngay khi bạn xác nhận.
                </span>
              </div>
            )}
          </div>

          {/* Tùy chọn in hóa đơn */}
          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 hover:bg-slate-50">
            <input
              type="checkbox"
              checked={autoPrintAfterSave}
              onChange={(e) => onToggleAutoPrint(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <Printer className="h-4 w-4 text-emerald-600" />
            <span className="font-medium">Mở phiếu in Hóa đơn (K80) ngay sau khi xác nhận thanh toán</span>
          </label>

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
            Quay lại sửa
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
            {submitting ? 'Đang lưu hóa đơn...' : 'Xác nhận thanh toán'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Tab 1 — Bán hàng tại quầy (POS)                                    */
/* ------------------------------------------------------------------ */

const QUICK_CASH_VALUES = [50000, 100000, 200000, 500000];

function PosCashierTab({ refData, onSuccess }) {
  const [searchText, setSearchText] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [scanToast, setScanToast] = useState(null);
  const barcodeInputRef = useRef(null);

  // Giỏ hàng: [{ ma_hh, ten_hh, ma_vach, so_luong_ton, units, ma_dv, ten_dv, he_so_quy_doi, don_gia, so_luong }]
  const [cart, setCart] = useState([]);

  // Khách hàng & thanh toán
  const [maKh, setMaKh] = useState('');
  const [khSearchText, setKhSearchText] = useState('');
  const [showKhDropdown, setShowKhDropdown] = useState(false);
  const [tenKhMoi, setTenKhMoi] = useState('');
  const [sdt, setSdt] = useState('');
  const [diaChi, setDiaChi] = useState('');
  const [tienKhachDua, setTienKhachDua] = useState('');
  const [ghiChu, setGhiChu] = useState('');
  const [ngayLap, setNgayLap] = useState(() => getLocalDateTimeInputValue());

  const [submitting, setSubmitting] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [autoPrintAfterSave, setAutoPrintAfterSave] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [completedInvoice, setCompletedInvoice] = useState(null);

  // Map units by product
  const unitsByProduct = useMemo(() => {
    const map = new Map();
    for (const u of refData.units || []) {
      if (!map.has(u.ma_hh)) map.set(u.ma_hh, []);
      map.get(u.ma_hh).push(u);
    }
    return map;
  }, [refData.units]);

  // Filtered product grid
  const filteredProducts = useMemo(() => {
    const kw = searchText.trim().toLowerCase();
    return (refData.products || []).filter((p) => {
      if (selectedCategory !== 'ALL' && Number(p.ma_loai) !== Number(selectedCategory)) {
        return false;
      }
      if (!kw) return true;
      return (
        p.ten_hh.toLowerCase().includes(kw) ||
        (p.ma_vach && p.ma_vach.toLowerCase().includes(kw))
      );
    });
  }, [refData.products, searchText, selectedCategory]);

  // Customer search suggestions
  const khSuggestions = useMemo(() => {
    const kw = khSearchText.trim().toLowerCase();
    const list = refData.customers || [];
    if (!kw) return list.slice(0, 6);
    return list
      .filter(
        (k) =>
          k.ten_kh.toLowerCase().includes(kw) ||
          (k.so_dien_thoai && k.so_dien_thoai.includes(kw))
      )
      .slice(0, 6);
  }, [khSearchText, refData.customers]);

  const selectedKh = useMemo(
    () => (maKh ? (refData.customers || []).find((k) => k.ma_kh === Number(maKh)) || null : null),
    [maKh, refData.customers]
  );

  // Totals
  const tongTien = useMemo(
    () => cart.reduce((sum, item) => sum + Number(item.so_luong || 0) * Number(item.don_gia || 0), 0),
    [cart]
  );

  const tienKhachDuaNum = useMemo(() => {
    if (tienKhachDua === '' || tienKhachDua === null || tienKhachDua === undefined) return 0;
    const n = Number(tienKhachDua);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  }, [tienKhachDua]);

  const chenhLech = useMemo(() => tienKhachDuaNum - tongTien, [tienKhachDuaNum, tongTien]);
  const isGhiNo = cart.length > 0 && chenhLech < 0;
  const soTienNo = isGhiNo ? Math.abs(chenhLech) : 0;
  const tienThua = !isGhiNo && cart.length > 0 ? chenhLech : 0;

  // Show toast briefly
  function triggerToast(type, text) {
    setScanToast({ type, text });
  }

  useEffect(() => {
    if (!scanToast) return undefined;
    const t = setTimeout(() => setScanToast(null), 2200);
    return () => clearTimeout(t);
  }, [scanToast]);

  // Add product to cart (increments if same product & default unit already in cart)
  const addProductToCart = useCallback(
    (product) => {
      setErrorMsg('');
      if (Number(product.so_luong_ton || 0) <= 0) {
        triggerToast('error', `Sản phẩm "${product.ten_hh}" đã hết hàng trong kho!`);
        return;
      }

      const units = unitsByProduct.get(product.ma_hh) || [];
      if (units.length === 0) {
        triggerToast('error', `Sản phẩm "${product.ten_hh}" chưa có đơn vị tính.`);
        return;
      }

      const baseUnit = units.find((u) => u.la_don_vi_co_so) || units[0];

      setCart((prev) => {
        const existingIdx = prev.findIndex(
          (item) => item.ma_hh === product.ma_hh && item.ma_dv === baseUnit.ma_dv
        );

        // Check total base qty already in cart for this product
        const usedCoSoOtherUnits = prev
          .filter((item, idx) => item.ma_hh === product.ma_hh && idx !== existingIdx)
          .reduce((s, item) => s + Number(item.so_luong || 0) * Number(item.he_so_quy_doi || 1), 0);

        if (existingIdx >= 0) {
          const currentItem = prev[existingIdx];
          const nextQty = Number(currentItem.so_luong || 0) + 1;
          const totalCoSo = usedCoSoOtherUnits + nextQty * Number(currentItem.he_so_quy_doi || 1);
          if (totalCoSo > product.so_luong_ton) {
            triggerToast(
              'error',
              `"${product.ten_hh}" chỉ còn tồn ${product.so_luong_ton} đơn vị cơ sở.`
            );
            return prev;
          }
          const updated = [...prev];
          updated[existingIdx] = { ...currentItem, so_luong: nextQty };
          triggerToast('success', `Đã tăng "${product.ten_hh}" lên ${nextQty} ${currentItem.ten_dv}`);
          return updated;
        }

        const totalCoSo = usedCoSoOtherUnits + Number(baseUnit.he_so_quy_doi || 1);
        if (totalCoSo > product.so_luong_ton) {
          triggerToast(
            'error',
            `"${product.ten_hh}" chỉ còn tồn ${product.so_luong_ton} đơn vị cơ sở.`
          );
          return prev;
        }

        triggerToast('success', `Đã thêm: ${product.ten_hh} (1 ${baseUnit.ten_dv})`);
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
            so_luong: 1,
          },
        ];
      });
    },
    [unitsByProduct]
  );

  // Handle Enter in barcode/search box
  function handleBarcodeKeyDown(e) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const kw = searchText.trim().toLowerCase();
    if (!kw) return;

    const exactBarcode = (refData.products || []).find(
      (p) => p.ma_vach && p.ma_vach.toLowerCase() === kw
    );
    const target = exactBarcode || (filteredProducts.length === 1 ? filteredProducts[0] : null);

    if (target) {
      addProductToCart(target);
      setSearchText('');
      barcodeInputRef.current?.focus();
    } else if (filteredProducts.length === 0) {
      triggerToast('error', `Không tìm thấy sản phẩm khớp "${searchText.trim()}".`);
    }
  }

  function updateCartUnit(rowId, newMaDv) {
    const dvId = Number(newMaDv);
    setCart((prev) =>
      prev.map((item) => {
        if (item._id !== rowId) return item;
        const unit = item.units.find((u) => u.ma_dv === dvId);
        if (!unit) return item;
        return {
          ...item,
          ma_dv: unit.ma_dv,
          ten_dv: unit.ten_dv,
          he_so_quy_doi: unit.he_so_quy_doi,
          don_gia: unit.gia_ban,
        };
      })
    );
  }

  function updateCartQty(rowId, rawValue) {
    const val = rawValue === '' ? '' : Math.max(0, Number(rawValue));
    setCart((prev) =>
      prev.map((item) => (item._id === rowId ? { ...item, so_luong: val } : item))
    );
  }

  function stepCartQty(rowId, delta) {
    setCart((prev) =>
      prev.map((item) => {
        if (item._id !== rowId) return item;
        const next = Math.max(1, Number(item.so_luong || 0) + delta);
        return { ...item, so_luong: next };
      })
    );
  }

  function removeCartItem(rowId) {
    setCart((prev) => prev.filter((item) => item._id !== rowId));
  }

  function clearCart() {
    setCart([]);
    setTienKhachDua('');
    setErrorMsg('');
    barcodeInputRef.current?.focus();
  }

  // Kiểm tra hợp lệ & mở Modal Xem trước Hóa đơn (chưa gọi API)
  function handleOpenPreview() {
    setErrorMsg('');
    if (cart.length === 0) {
      setErrorMsg('Giỏ hàng đang trống. Vui lòng chọn sản phẩm.');
      return;
    }

    // Validate line quantities & total stock per ma_hh
    const sumByProduct = new Map();
    for (let i = 0; i < cart.length; i += 1) {
      const row = cart[i];
      const sl = Number(row.so_luong);
      if (!Number.isFinite(sl) || sl <= 0) {
        setErrorMsg(`Sản phẩm "${row.ten_hh}": Số lượng phải lớn hơn 0.`);
        return;
      }
      const coSo = sl * Number(row.he_so_quy_doi || 1);
      const prevSum = sumByProduct.get(row.ma_hh) || 0;
      sumByProduct.set(row.ma_hh, prevSum + coSo);
      if (prevSum + coSo > row.so_luong_ton) {
        setErrorMsg(
          `Sản phẩm "${row.ten_hh}" không đủ tồn kho (cần ${prevSum + coSo}, tồn hiện tại ${row.so_luong_ton}).`
        );
        return;
      }
    }

    // Validate debt customer info
    const effectiveSdt = selectedKh ? selectedKh.so_dien_thoai || sdt.trim() : sdt.trim();
    const effectiveDiaChi = selectedKh ? selectedKh.dia_chi || diaChi.trim() : diaChi.trim();

    if (isGhiNo) {
      if (!selectedKh && !tenKhMoi.trim()) {
        setErrorMsg(
          'Khách thanh toán thiếu (ghi nợ) — vui lòng chọn khách hàng hoặc nhập Tên khách hàng mới.'
        );
        return;
      }
      if (!effectiveSdt && !effectiveDiaChi) {
        setErrorMsg(
          'Khách thanh toán thiếu (ghi nợ) — bắt buộc nhập ít nhất SĐT hoặc Địa chỉ khách hàng.'
        );
        return;
      }
    }

    setShowPreviewModal(true);
  }

  // Thực sự gọi API POST /api/hoa-don khi người dùng bấm "Xác nhận thanh toán" trong Modal
  async function handleConfirmCheckout() {
    setErrorMsg('');
    const effectiveSdt = selectedKh ? selectedKh.so_dien_thoai || sdt.trim() : sdt.trim();
    const effectiveDiaChi = selectedKh ? selectedKh.dia_chi || diaChi.trim() : diaChi.trim();

    setSubmitting(true);
    try {
      const payload = {
        ma_kh: maKh ? Number(maKh) : null,
        ten_khach_hang: !maKh ? tenKhMoi.trim() : '',
        so_dien_thoai: effectiveSdt,
        dia_chi: effectiveDiaChi,
        tien_khach_dua: tienKhachDuaNum,
        ghi_chu: ghiChu.trim(),
        ngay_lap: ngayLap || getLocalDateTimeInputValue(),
        chi_tiet: cart.map((row) => ({
          ma_hh: row.ma_hh,
          ma_dv: row.ma_dv,
          he_so_quy_doi: row.he_so_quy_doi,
          so_luong: Number(row.so_luong),
          don_gia: Number(row.don_gia || 0),
          thanh_tien: Number(row.so_luong) * Number(row.don_gia || 0),
        })),
      };

      const res = await hoaDonService.create(payload);
      setShowPreviewModal(false);
      if (autoPrintAfterSave) {
        setCompletedInvoice(res.data);
      } else {
        triggerToast(
          'success',
          `Đã thanh toán thành công hóa đơn #${res.data?.ma_hd} (${formatCurrency(res.data?.tong_tien)})`
        );
      }

      // Reset POS for next customer
      setCart([]);
      setMaKh('');
      setKhSearchText('');
      setTenKhMoi('');
      setSdt('');
      setDiaChi('');
      setTienKhachDua('');
      setGhiChu('');
      setNgayLap(getLocalDateTimeInputValue());
      onSuccess?.();
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || err.message || 'Thanh toán thất bại.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Toast thông báo quét mã / thêm nhanh */}
      {scanToast && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium ${scanToast.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
            }`}
        >
          {scanToast.type === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          )}
          {scanToast.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[55fr_45fr]">
        {/* ================= BÊN TRÁI (55%): QUÉT MÃ & LƯỚI SẢN PHẨM ================= */}
        <div className="min-w-0 space-y-3.5">
          {/* Ô quét mã vạch / tìm kiếm nhanh */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="relative">
              <Barcode className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-emerald-600" />
              <input
                ref={barcodeInputRef}
                type="text"
                autoFocus
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                onKeyDown={handleBarcodeKeyDown}
                placeholder="Quét mã vạch (nhấn Enter thêm nhanh) hoặc nhập tên sản phẩm..."
                className="w-full rounded-xl border border-slate-300 py-3 pl-11 pr-10 text-sm font-medium focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
              />
              {searchText && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchText('');
                    barcodeInputRef.current?.focus();
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Bộ lọc loại hàng */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedCategory('ALL')}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${selectedCategory === 'ALL'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
              >
                Tất cả ({(refData.products || []).length})
              </button>
              {(refData.categories || []).map((cat) => (
                <button
                  key={cat.ma_loai}
                  type="button"
                  onClick={() => setSelectedCategory(cat.ma_loai)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${Number(selectedCategory) === Number(cat.ma_loai)
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                >
                  {cat.ten_loai}
                </button>
              ))}
            </div>
          </div>

          {/* Lưới sản phẩm bán nhanh */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 shadow-sm">
            <div className="mb-3.5 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-800">
                Chọn nhanh sản phẩm ({filteredProducts.length})
              </h3>
              <span className="text-xs font-medium text-slate-500">
                Ưu tiên hàng bán chạy · Bấm vào thẻ để thêm vào giỏ
              </span>
            </div>

            {filteredProducts.length === 0 ? (
              <div className="flex min-h-[450px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white py-16 text-slate-400">
                <Package className="mb-2 h-11 w-11 opacity-40" />
                <p className="text-sm">Không tìm thấy sản phẩm phù hợp.</p>
              </div>
            ) : (
              <div className="grid min-h-[450px] max-h-[700px] content-start grid-cols-1 gap-3.5 overflow-y-auto pr-1 sm:grid-cols-2 xl:grid-cols-3">
                {filteredProducts.map((p) => {
                  const units = unitsByProduct.get(p.ma_hh) || [];
                  const baseUnit = units.find((u) => u.la_don_vi_co_so) || units[0];
                  const isOut = Number(p.so_luong_ton || 0) <= 0;
                  const isLow = !isOut && Number(p.so_luong_ton || 0) <= Number(p.ton_toi_thieu || 0);

                  return (
                    <button
                      key={p.ma_hh}
                      type="button"
                      disabled={isOut}
                      onClick={() => addProductToCart(p)}
                      className={`group flex min-h-[172px] flex-col justify-between rounded-2xl border-2 p-4 text-left transition-all ${isOut
                          ? 'cursor-not-allowed border-slate-200 bg-slate-100 opacity-65'
                          : isLow
                            ? 'border-amber-300 bg-amber-50/90 hover:border-amber-500 hover:bg-amber-100/80 hover:shadow-md active:scale-[0.99]'
                            : 'border-emerald-200 bg-emerald-50/55 hover:border-emerald-500 hover:bg-emerald-100/65 hover:shadow-md active:scale-[0.99]'
                        }`}
                    >
                      <div>
                        <div className="mb-3 flex items-start justify-between gap-2.5">
                          {p.hinh_anh ? (
                            <img
                              src={p.hinh_anh}
                              alt={p.ten_hh}
                              className="h-14 w-14 shrink-0 rounded-xl border border-white bg-white object-cover shadow-xs"
                            />
                          ) : (
                            <div
                              className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border bg-white shadow-xs ${isOut
                                  ? 'border-slate-200 text-slate-400'
                                  : isLow
                                    ? 'border-amber-200 text-amber-600'
                                    : 'border-emerald-200 text-emerald-600'
                                }`}
                            >
                              <Package className="h-7 w-7" />
                            </div>
                          )}
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-bold shadow-xs ${isOut
                                ? 'bg-red-600 text-white'
                                : isLow
                                  ? 'bg-amber-500 text-white'
                                  : 'bg-emerald-700 text-white'
                              }`}
                          >
                            {isOut ? 'Hết hàng' : `Tồn: ${p.so_luong_ton}`}
                          </span>
                        </div>
                        <div className="line-clamp-2 text-base font-bold leading-snug text-slate-900 group-hover:text-emerald-950">
                          {p.ten_hh}
                        </div>
                        {p.ma_vach && (
                          <div className="mt-1 inline-block rounded bg-white/90 px-2 py-0.5 font-mono text-xs font-medium text-slate-600">
                            {p.ma_vach}
                          </div>
                        )}
                      </div>

                      <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5">
                        <div>
                          <div className="text-lg font-extrabold text-emerald-700">
                            {baseUnit ? formatCurrency(baseUnit.gia_ban) : '—'}
                          </div>
                          {baseUnit && (
                            <div className="text-xs font-medium text-slate-600">
                              /{baseUnit.ten_dv}
                              {units.length > 1 ? ` (+${units.length - 1} ĐVT)` : ''}
                            </div>
                          )}
                        </div>
                        {!isOut && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-colors group-hover:bg-emerald-700">
                            <Plus className="h-4 w-4" />
                            Thêm
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* ================= BÊN PHẢI (45%): GIỎ HÀNG & THANH TOÁN ================= */}
        <div className="min-w-0 space-y-3.5">
          {/* Giỏ hàng */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b px-4 py-3.5">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-5 w-5 text-emerald-600" />
                <h3 className="text-base font-bold text-slate-800">Giỏ hàng ({cart.length})</h3>
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={clearCart}
                  className="rounded-lg bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-100"
                >
                  Xóa hết
                </button>
              )}
            </div>

            {cart.length === 0 ? (
              <div className="flex min-h-[340px] flex-col items-center justify-center px-4 py-10 text-slate-400">
                <ShoppingCart className="mb-3 h-12 w-12 opacity-30" />
                <p className="text-base font-medium">Chưa có sản phẩm trong giỏ.</p>
                <p className="mt-1 text-xs">Quét mã vạch hoặc bấm thẻ sản phẩm bên trái để thêm.</p>
              </div>
            ) : (
              <div className="min-h-[340px] max-h-[480px] divide-y divide-slate-200 overflow-y-auto px-4">
                {cart.map((item) => {
                  const slCoSo = Number(item.so_luong || 0) * Number(item.he_so_quy_doi || 1);
                  const overStock = slCoSo > item.so_luong_ton;
                  const thanhTien = Number(item.so_luong || 0) * Number(item.don_gia || 0);

                  return (
                    <div
                      key={item._id}
                      className={`py-3.5 ${overStock ? 'bg-red-50/70 -mx-4 px-4' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-base font-bold leading-snug text-slate-900">
                            {item.ten_hh}
                          </div>
                          <div className="mt-1 text-xs font-medium text-slate-500">
                            Đơn giá: <span className="font-semibold text-slate-700">{formatCurrency(item.don_gia)}</span> ·{' '}
                            <span className={overStock ? 'font-bold text-red-600' : 'text-slate-600'}>
                              Tồn: {item.so_luong_ton} {overStock && `(cần ${slCoSo})`}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeCartItem(item._id)}
                          className="shrink-0 rounded-xl bg-red-50 p-2 text-red-500 transition-colors hover:bg-red-100 hover:text-red-700"
                          title="Xóa dòng"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
                        {/* Chọn đơn vị tính */}
                        <select
                          value={item.ma_dv}
                          onChange={(e) => updateCartUnit(item._id, e.target.value)}
                          className="min-w-[175px] flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none"
                        >
                          {item.units.map((u) => (
                            <option key={u.ma_dv} value={u.ma_dv}>
                              {u.ten_dv} (×{u.he_so_quy_doi}) — {Number(u.gia_ban).toLocaleString('vi-VN')}đ
                            </option>
                          ))}
                        </select>

                        {/* Tăng / giảm / sửa số lượng */}
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => stepCartQty(item._id, -1)}
                            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200"
                          >
                            <Minus className="h-4 w-4" />
                          </button>
                          <input
                            type="number"
                            min="1"
                            value={item.so_luong}
                            onChange={(e) => updateCartQty(item._id, e.target.value)}
                            className="w-16 rounded-xl border border-slate-300 py-1.5 text-center text-base font-bold text-slate-900 focus:border-emerald-500 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => stepCartQty(item._id, 1)}
                            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200"
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>

                        {/* Thành tiền */}
                        <div className="min-w-[100px] text-right text-base font-extrabold text-emerald-700">
                          {formatCurrency(thanhTien)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Tổng tiền */}
            <div className="flex items-center justify-between border-t bg-slate-50 px-4 py-3 rounded-b-2xl">
              <span className="text-sm font-semibold text-slate-600">Tổng tiền thanh toán</span>
              <span className="text-xl font-extrabold text-emerald-700">
                {formatCurrency(tongTien)}
              </span>
            </div>
          </div>

          {/* Khung Khách hàng & Thanh toán */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
                <Users className="h-4 w-4 text-emerald-600" />
                Khách hàng & Thanh toán
              </div>
              <input
                type="datetime-local"
                value={ngayLap}
                onChange={(e) => setNgayLap(e.target.value)}
                className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {/* Chọn khách hàng cũ / nhập khách mới */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="relative">
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Khách hàng có sẵn
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={khSearchText || (selectedKh ? selectedKh.ten_kh : '')}
                    onChange={(e) => {
                      setKhSearchText(e.target.value);
                      setMaKh('');
                      setShowKhDropdown(true);
                    }}
                    onFocus={() => setShowKhDropdown(true)}
                    onBlur={() => setTimeout(() => setShowKhDropdown(false), 180)}
                    placeholder="Khách lẻ (hoặc tìm tên/SĐT)..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 pr-8 text-xs focus:border-emerald-500 focus:outline-none"
                  />
                  {maKh && (
                    <button
                      type="button"
                      onClick={() => {
                        setMaKh('');
                        setKhSearchText('');
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {showKhDropdown && khSuggestions.length > 0 && (
                  <div className="absolute z-30 mt-1 max-h-48 w-full overflow-y-auto rounded-xl border bg-white shadow-lg">
                    {khSuggestions.map((kh) => (
                      <button
                        key={kh.ma_kh}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setMaKh(kh.ma_kh);
                          setTenKhMoi('');
                          setKhSearchText('');
                          setShowKhDropdown(false);
                        }}
                        className="flex w-full items-center justify-between border-b px-3 py-2 text-left text-xs last:border-0 hover:bg-emerald-50"
                      >
                        <div>
                          <div className="font-semibold text-slate-800">{kh.ten_kh}</div>
                          <div className="text-[11px] text-slate-500">
                            {kh.so_dien_thoai || 'Chưa có SĐT'}
                          </div>
                        </div>
                        {kh.tong_no > 0 && (
                          <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                            Nợ {Number(kh.tong_no).toLocaleString('vi-VN')}đ
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Hoặc nhập tên khách mới
                </label>
                <input
                  type="text"
                  value={tenKhMoi}
                  onChange={(e) => {
                    setTenKhMoi(e.target.value);
                    if (maKh) setMaKh('');
                  }}
                  disabled={!!maKh}
                  placeholder="Tên khách hàng..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
                />
              </div>
            </div>

            {/* SĐT & Địa chỉ — tự động nổi bật bắt buộc khi khách nợ, hoặc khi đang nhập khách mới */}
            {(isGhiNo || tenKhMoi.trim() || selectedKh) && (
              <div
                className={`grid grid-cols-1 gap-2.5 rounded-xl p-2.5 sm:grid-cols-2 ${isGhiNo ? 'border border-red-200 bg-red-50/70' : 'bg-slate-50'
                  }`}
              >
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    SĐT {isGhiNo && <span className="text-red-600">* (hoặc Địa chỉ)</span>}
                  </label>
                  <input
                    type="tel"
                    value={selectedKh ? selectedKh.so_dien_thoai || sdt : sdt}
                    onChange={(e) => setSdt(e.target.value)}
                    disabled={!!(selectedKh && selectedKh.so_dien_thoai)}
                    placeholder="09xx..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                    Địa chỉ {isGhiNo && <span className="text-red-600">* (hoặc SĐT)</span>}
                  </label>
                  <input
                    type="text"
                    value={selectedKh ? selectedKh.dia_chi || diaChi : diaChi}
                    onChange={(e) => setDiaChi(e.target.value)}
                    disabled={!!(selectedKh && selectedKh.dia_chi)}
                    placeholder="Số nhà / ấp / xã..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-emerald-500 focus:outline-none disabled:bg-slate-100"
                  />
                </div>
              </div>
            )}

            {/* Tiền khách đưa & Mệnh giá nhanh */}
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">Tiền khách đưa</label>
                {tongTien > 0 && (
                  <button
                    type="button"
                    onClick={() => setTienKhachDua(String(tongTien))}
                    className="rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700 hover:bg-emerald-200"
                  >
                    Đủ tiền ({Number(tongTien).toLocaleString('vi-VN')}đ)
                  </button>
                )}
              </div>
              <div className="relative">
                <Wallet className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="number"
                  min="0"
                  value={tienKhachDua}
                  onChange={(e) => setTienKhachDua(e.target.value)}
                  placeholder="Nhập số tiền khách đưa..."
                  className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-base font-bold text-slate-800 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                />
              </div>

              {/* Nút mệnh giá nhanh */}
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {QUICK_CASH_VALUES.map((amount) => (
                  <button
                    key={amount}
                    type="button"
                    onClick={() => setTienKhachDua(String(amount))}
                    className="flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 py-1.5 text-xs font-semibold text-slate-700 hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-700"
                  >
                    <Banknote className="h-3.5 w-3.5" />
                    {amount / 1000}k
                  </button>
                ))}
              </div>
            </div>

            {/* Hiển thị Tiền thừa / Số tiền ghi nợ */}
            {cart.length > 0 && (
              <div
                className={`rounded-xl border px-4 py-3 ${isGhiNo
                    ? 'border-red-300 bg-red-50 text-red-800'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase">
                    {isGhiNo ? '⚠️ Số tiền ghi nợ' : 'Tiền thừa trả khách'}
                  </span>
                  <span className="text-lg font-extrabold">
                    {formatCurrency(isGhiNo ? soTienNo : tienThua)}
                  </span>
                </div>
                {isGhiNo && (
                  <p className="mt-1 text-[11px]">
                    Khách trả thiếu {formatCurrency(soTienNo)} — sẽ tự động tạo sổ nợ khi thanh toán.
                  </p>
                )}
              </div>
            )}

            {/* Ghi chú (tùy chọn) */}
            <input
              type="text"
              value={ghiChu}
              onChange={(e) => setGhiChu(e.target.value)}
              placeholder="Ghi chú hóa đơn / hẹn ngày trả nợ (tùy chọn)..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
            />

            {/* Thông báo lỗi */}
            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Nút Thanh toán */}
            <button
              type="button"
              onClick={handleOpenPreview}
              disabled={submitting || cart.length === 0}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Receipt className="h-5 w-5" />
              {isGhiNo
                ? `Thanh toán & Ghi nợ (${formatCurrency(soTienNo)})`
                : `Thanh toán (${formatCurrency(tongTien)})`}
            </button>
          </div>
        </div>
      </div>

      {/* Modal Xem trước & Xác nhận Hóa đơn trước khi lưu */}
      {showPreviewModal && (
        <PreviewHoaDonModal
          ngayLap={ngayLap}
          customerInfo={
            selectedKh
              ? {
                ten_kh: selectedKh.ten_kh,
                so_dien_thoai: selectedKh.so_dien_thoai || sdt.trim(),
                dia_chi: selectedKh.dia_chi || diaChi.trim(),
              }
              : tenKhMoi.trim() || sdt.trim() || diaChi.trim()
                ? {
                  ten_kh: tenKhMoi.trim() || 'Khách lẻ',
                  so_dien_thoai: sdt.trim(),
                  dia_chi: diaChi.trim(),
                }
                : null
          }
          ghiChu={ghiChu}
          cart={cart}
          tongTien={tongTien}
          tienKhachDua={tienKhachDuaNum}
          tienThua={tienThua}
          soTienNo={soTienNo}
          isGhiNo={isGhiNo}
          autoPrintAfterSave={autoPrintAfterSave}
          onToggleAutoPrint={setAutoPrintAfterSave}
          submitting={submitting}
          errorMsg={errorMsg}
          onBack={() => {
            if (!submitting) {
              setErrorMsg('');
              setShowPreviewModal(false);
            }
          }}
          onConfirm={handleConfirmCheckout}
        />
      )}

      {/* Modal Hóa đơn K80 sau khi thanh toán thành công */}
      {completedInvoice && (
        <HoaDonK80Modal
          hoaDon={completedInvoice}
          title="Thanh toán thành công — In Hóa đơn (K80)"
          onClose={() => {
            setCompletedInvoice(null);
            barcodeInputRef.current?.focus();
          }}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Tab 2 — Lịch sử Hóa đơn bán lẻ                                     */
/* ------------------------------------------------------------------ */

function LichSuHoaDonTab({ refreshKey }) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);

  const [search, setSearch] = useState('');
  const [trangThaiNo, setTrangThaiNo] = useState('');
  const [tuNgay, setTuNgay] = useState('');
  const [denNgay, setDenNgay] = useState('');

  const [detailHoaDon, setDetailHoaDon] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const fetchInvoices = useCallback(async () => {
    setLoading(true);
    try {
      const res = await hoaDonService.getAll({
        search,
        trang_thai_no: trangThaiNo,
        tu_ngay: tuNgay,
        den_ngay: denNgay,
      });
      setRecords(res.data || []);
    } catch {
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [search, trangThaiNo, tuNgay, denNgay, refreshKey]);

  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices]);

  async function openInvoiceDetail(maHd) {
    setLoadingDetail(true);
    try {
      const res = await hoaDonService.getDetail(maHd);
      setDetailHoaDon(res.data);
    } catch {
      /* ignore */
    } finally {
      setLoadingDetail(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Thanh tìm kiếm & lọc */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm mã hóa đơn (#id), tên khách hàng, SĐT, tên sản phẩm..."
            className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-4 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-200"
          />
        </div>

        <select
          value={trangThaiNo}
          onChange={(e) => setTrangThaiNo(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
        >
          <option value="">Tất cả trạng thái</option>
          <option value="DA_TRA_DU">Đã trả đủ</option>
          <option value="CO_NO">Có ghi nợ</option>
        </select>

        <div className="flex items-center gap-2 text-sm text-slate-600">
          <span>Từ</span>
          <input
            type="date"
            value={tuNgay}
            onChange={(e) => setTuNgay(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
          />
          <span>đến</span>
          <input
            type="date"
            value={denNgay}
            onChange={(e) => setDenNgay(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Bảng danh sách hóa đơn */}
      {loading ? (
        <div className="flex justify-center py-16 text-slate-500">
          <Loader2 className="mr-2 h-7 w-7 animate-spin" />
          Đang tải danh sách hóa đơn...
        </div>
      ) : records.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-slate-400">
          <ClipboardList className="mb-3 h-14 w-14 opacity-30" />
          <p className="text-sm">Chưa có hóa đơn nào phù hợp.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 text-left">Mã HĐ</th>
                <th className="px-4 py-3 text-left">Ngày lập</th>
                <th className="px-4 py-3 text-left">Khách hàng</th>
                <th className="px-4 py-3 text-left">Sản phẩm đã mua</th>
                <th className="px-4 py-3 text-right">Tổng tiền</th>
                <th className="px-4 py-3 text-right">Khách đưa</th>
                <th className="px-4 py-3 text-right">Thừa / Nợ</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {records.map((hd) => {
                const hasDebt = Number(hd.so_tien_no || 0) > 0;
                return (
                  <tr key={hd.ma_hd} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3 font-mono font-semibold text-emerald-700">
                      #{hd.ma_hd}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{formatDateTime(hd.ngay_lap)}</td>
                    <td className="px-4 py-3">
                      {hd.ten_kh ? (
                        <div>
                          <div className="font-medium text-slate-800">{hd.ten_kh}</div>
                          {hd.sdt_kh && (
                            <div className="text-xs text-slate-400">{hd.sdt_kh}</div>
                          )}
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-slate-400">
                          <User className="h-3.5 w-3.5" /> Khách lẻ
                        </span>
                      )}
                    </td>
                    <td className="max-w-xs whitespace-normal break-words px-4 py-3 text-xs leading-relaxed text-slate-700">
                      {hd.danh_sach_san_pham || '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-slate-800">
                      {formatCurrency(hd.tong_tien)}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-600">
                      {formatCurrency(hd.tien_khach_dua)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {hasDebt ? (
                        <span className="inline-flex items-center rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-700">
                          Nợ {formatCurrency(hd.so_tien_no)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                          Thừa {formatCurrency(hd.tien_thua)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openInvoiceDetail(hd.ma_hd)}
                        disabled={loadingDetail}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-100 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-200 transition-colors"
                      >
                        <Eye className="h-3.5 w-3.5" /> Xem & In
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {detailHoaDon && (
        <HoaDonK80Modal
          hoaDon={detailHoaDon}
          title="Chi tiết & In lại Hóa đơn (K80)"
          onClose={() => setDetailHoaDon(null)}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Main Page                                                          */
/* ------------------------------------------------------------------ */

export default function BanHangPosPage() {
  const [activeTab, setActiveTab] = useState('pos');
  const [refData, setRefData] = useState({
    products: [],
    units: [],
    categories: [],
    customers: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);

  const loadRefData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await hoaDonService.getReferenceData();
      setRefData(
        res.data || { products: [], units: [], categories: [], customers: [] }
      );
    } catch {
      setError('Không tải được dữ liệu bán hàng POS. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRefData();
  }, [loadRefData]);

  return (
    <div className="w-full space-y-3.5 p-1">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
            <ShoppingCart className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Bán hàng tại quầy (POS)</h1>
            <p className="text-sm text-slate-500">
              Quét mã vạch, bán đa đơn vị tính, trừ lô FEFO → FIFO, ghi nợ & in hóa đơn K80
            </p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 rounded-2xl border border-slate-200 bg-slate-100 p-1">
        {[
          { key: 'pos', label: 'Bán hàng tại quầy (POS)', icon: ShoppingCart },
          { key: 'history', label: 'Lịch sử Hóa đơn bán lẻ', icon: History },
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
      {activeTab === 'pos' && (
        <>
          {loading ? (
            <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-20 text-slate-500">
              <Loader2 className="mr-3 h-7 w-7 animate-spin" />
              Đang tải dữ liệu quầy POS...
            </div>
          ) : error ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-red-200 bg-white py-16 text-red-600">
              <AlertTriangle className="h-8 w-8" />
              <p className="text-sm">{error}</p>
              <button
                type="button"
                onClick={loadRefData}
                className="rounded-xl bg-red-100 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-200"
              >
                Thử lại
              </button>
            </div>
          ) : (
            <PosCashierTab
              refData={refData}
              onSuccess={() => {
                loadRefData();
                setHistoryRefreshKey((k) => k + 1);
              }}
            />
          )}
        </>
      )}

      {activeTab === 'history' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <LichSuHoaDonTab refreshKey={historyRefreshKey} />
        </div>
      )}
    </div>
  );
}
