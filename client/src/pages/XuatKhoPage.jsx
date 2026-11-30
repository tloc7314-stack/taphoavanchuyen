import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpFromLine,
  Barcode,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Eye,
  History,
  Loader2,
  MapPin,
  PackageMinus,
  Plus,
  Search,
  Trash2,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { phieuXuatService } from '../services/api';

/* ------------------------------------------------------------------ */
/*  Helpers                                                              */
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

function formatDateOnly(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

function getLocalDateTimeInputValue() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}`;
}

/* ------------------------------------------------------------------ */
/*  Constants                                                            */
/* ------------------------------------------------------------------ */

const LOAI_XUAT_OPTIONS = [
  {
    value: 'XUAT_SI',
    label: 'Xuất bán sỉ số lượng lớn',
    color: 'emerald',
    icon: '📦',
    desc: 'Mua theo Thùng / Lốc / Bao, hỗ trợ ghi nợ khách hàng.',
  },
  {
    value: 'XUAT_HUY_HET_HAN',
    label: 'Xuất hủy hàng hết hạn / hư hỏng',
    color: 'red',
    icon: '🗑️',
    desc: 'Xuất khỏi kho các lô hàng hết hạn, hư hỏng. Bắt buộc nhập lý do.',
  },
];

function loaiBadge(loai) {
  if (loai === 'XUAT_SI')
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">
        📦 Bán sỉ
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">
      🗑️ Xuất hủy
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  Modal chi tiết phiếu xuất                                           */
/* ------------------------------------------------------------------ */

function ChiTietPhieuXuatModal({ phieu, onClose }) {
  if (!phieu) return null;

  const tongThanhTien = phieu.chi_tiet?.reduce((s, r) => s + Number(r.thanh_tien || 0), 0) || 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between border-b bg-slate-50 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-100">
              <ArrowUpFromLine className="h-5 w-5 text-orange-600" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-800">
                Phiếu Xuất Kho #{phieu.ma_px}
              </h2>
              <p className="text-sm text-slate-500">{formatDateTime(phieu.ngay_xuat)}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Thông tin chung */}
        <div className="border-b bg-white px-6 py-4 grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-slate-500">Loại xuất:</span>{' '}
            {loaiBadge(phieu.loai_xuat)}
          </div>
          <div>
            <span className="text-slate-500">Người lập:</span>{' '}
            <span className="font-medium">{phieu.nguoi_lap || '—'}</span>
          </div>
          {phieu.ten_kh && (
            <div>
              <span className="text-slate-500">Khách hàng:</span>{' '}
              <span className="font-medium text-emerald-700">{phieu.ten_kh}</span>
              {phieu.sdt_kh && <span className="ml-1 text-slate-400">({phieu.sdt_kh})</span>}
            </div>
          )}
          {phieu.tien_no && (
            <div>
              <span className="text-slate-500">Tiền nợ:</span>{' '}
              <span className="font-semibold text-red-600">{formatCurrency(phieu.tien_no)}</span>
            </div>
          )}
          {phieu.ghi_chu && (
            <div className="col-span-2">
              <span className="text-slate-500">Ghi chú:</span>{' '}
              <span className="italic">{phieu.ghi_chu}</span>
            </div>
          )}
        </div>

        {/* Danh sách dòng hàng */}
        <div className="flex-1 overflow-auto px-6 py-4">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs font-semibold uppercase text-slate-500">
                <th className="pb-2 pr-3">Hàng hóa</th>
                <th className="pb-2 pr-3 text-center">Khu vực</th>
                <th className="pb-2 pr-3 text-center">ĐVT</th>
                <th className="pb-2 pr-3 text-right">SL</th>
                <th className="pb-2 pr-3 text-right">Đơn giá</th>
                <th className="pb-2 text-right">Thành tiền</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(phieu.chi_tiet || []).map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50">
                  <td className="py-2 pr-3">
                    <div className="font-medium text-slate-800">{row.ten_hh}</div>
                    {row.ma_vach && (
                      <div className="text-xs text-slate-400">{row.ma_vach}</div>
                    )}
                    {row.lo_han_su_dung && (
                      <div className="text-xs text-orange-500">
                        Lô HSD: {formatDateOnly(row.lo_han_su_dung)}
                      </div>
                    )}
                  </td>
                  <td className="py-2 pr-3 text-center text-slate-600">
                    {row.ten_khu_vuc || '—'}
                  </td>
                  <td className="py-2 pr-3 text-center text-slate-600">{row.ten_dv}</td>
                  <td className="py-2 pr-3 text-right font-medium">{row.so_luong}</td>
                  <td className="py-2 pr-3 text-right">{formatCurrency(row.don_gia)}</td>
                  <td className="py-2 text-right font-semibold text-emerald-700">
                    {formatCurrency(row.thanh_tien)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Footer tổng tiền */}
        <div className="border-t bg-slate-50 px-6 py-4 flex justify-between items-center">
          <span className="text-sm text-slate-500">
            {phieu.chi_tiet?.length || 0} mặt hàng
          </span>
          <div className="text-right">
            <div className="text-sm text-slate-500">
              {phieu.loai_xuat === 'XUAT_HUY_HET_HAN'
                ? 'Tổng giá trị tổn thất xuất hủy'
                : 'Tổng tiền'}
            </div>
            <div
              className={`text-xl font-bold ${
                phieu.loai_xuat === 'XUAT_HUY_HET_HAN' ? 'text-red-600' : 'text-emerald-700'
              }`}
            >
              {formatCurrency(tongThanhTien)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Modal xem trước & xác nhận trước khi xuất kho                     */
/* ------------------------------------------------------------------ */

function PreviewPhieuXuatModal({
  loaiXuat,
  ngayXuat,
  ghiChu,
  chiTiet,
  customerInfo,
  tongTien,
  tienKhachTra,
  tienThua,
  tienNo,
  submitting,
  onBack,
  onConfirm,
}) {
  const isBanSi = loaiXuat === 'XUAT_SI';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b bg-slate-50 px-6 py-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                isBanSi ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
              }`}
            >
              <ArrowUpFromLine className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-800">
                Xem trước & Xác nhận Phiếu Xuất Kho
              </h2>
              <p className="text-xs text-slate-500">
                Vui lòng kiểm tra kỹ thông tin hàng hóa, số lượng quy đổi và tài chính trước khi xuất kho.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onBack}
            disabled={submitting}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Thông tin chung */}
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm sm:grid-cols-3">
            <div>
              <div className="text-xs font-semibold uppercase text-slate-400">Loại phiếu xuất</div>
              <div className="mt-1">
                {isBanSi ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                    📦 Xuất bán sỉ
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-700">
                    🗑️ Xuất hủy hết hạn / hư hỏng
                  </span>
                )}
              </div>
            </div>
            <div>
              <div className="text-xs font-semibold uppercase text-slate-400">Ngày giờ xuất</div>
              <div className="mt-1 font-semibold text-slate-800">{formatDateTime(ngayXuat)}</div>
            </div>
            <div>
              <div className="text-xs font-semibold uppercase text-slate-400">
                {isBanSi ? 'Ghi chú' : 'Lý do xuất hủy'}
              </div>
              <div className="mt-1 text-slate-700">
                {ghiChu?.trim() ? ghiChu.trim() : <span className="italic text-slate-400">Không có</span>}
              </div>
            </div>
          </div>

          {/* Thông tin khách hàng (nếu Bán sỉ) */}
          {isBanSi && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-sm">
              <div className="mb-2 flex items-center gap-2 font-semibold text-emerald-800">
                <Users className="h-4 w-4" /> Thông tin khách hàng
              </div>
              {customerInfo ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div>
                    <span className="text-slate-500">Tên khách:</span>{' '}
                    <span className="font-semibold text-slate-800">{customerInfo.ten_kh}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">SĐT:</span>{' '}
                    <span className="font-medium text-slate-800">
                      {customerInfo.so_dien_thoai || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">Địa chỉ:</span>{' '}
                    <span className="font-medium text-slate-800">
                      {customerInfo.dia_chi || '—'}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="italic text-slate-500">Khách mua lẻ / Không lưu hồ sơ khách hàng</p>
              )}
            </div>
          )}

          {/* Bảng tóm tắt các mặt hàng sẽ xuất */}
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2.5 text-left">Sản phẩm / Mã vạch</th>
                  <th className="px-3 py-2.5 text-left">Khu vực kho</th>
                  <th className="px-3 py-2.5 text-center">ĐVT</th>
                  <th className="px-3 py-2.5 text-right">SL xuất (Quy đổi)</th>
                  <th className="px-3 py-2.5 text-right">
                    {isBanSi ? 'Đơn giá' : 'Đơn giá (Giá vốn)'}
                  </th>
                  <th className="px-3 py-2.5 text-right">
                    {isBanSi ? 'Thành tiền' : 'Thành tiền tổn thất'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {chiTiet.map((row) => {
                  const sl = Number(row.so_luong || 0);
                  const heSo = Number(row.he_so_quy_doi || 1);
                  const slCoSo = sl * heSo;
                  const thanhTien = sl * Number(row.don_gia || 0);
                  return (
                    <tr key={row._id} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-slate-800">{row.ten_hh}</div>
                        {row.ma_vach && (
                          <div className="text-xs text-slate-400">Mã vạch: {row.ma_vach}</div>
                        )}
                        {row.ma_ctpn && (
                          <div className="text-xs font-medium text-orange-600">
                            {row.ghi_chu_lo
                              ? row.ghi_chu_lo
                              : `Lô chỉ định: #${row.ma_ctpn}`}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-600">
                        {row.ten_khu_vuc ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-blue-700">
                            <MapPin className="h-3 w-3" /> {row.ten_khu_vuc}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-center text-slate-700">{row.ten_dv}</td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="font-semibold text-slate-800">{sl}</div>
                        <div className="text-xs text-slate-500">(-{slCoSo} đv cơ sở)</div>
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-700">
                        {formatCurrency(row.don_gia)}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-semibold ${
                          isBanSi ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {formatCurrency(thanhTien)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Tổng kết tài chính */}
          {isBanSi ? (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-sm">
                <div className="rounded-lg bg-white p-3 border border-slate-200">
                  <div className="text-xs text-slate-500">Tổng tiền phiếu xuất</div>
                  <div className="mt-1 text-lg font-bold text-slate-800">
                    {formatCurrency(tongTien)}
                  </div>
                </div>
                <div className="rounded-lg bg-white p-3 border border-slate-200">
                  <div className="text-xs text-slate-500">Tiền khách thanh toán</div>
                  <div className="mt-1 text-lg font-bold text-emerald-700">
                    {formatCurrency(tienKhachTra)}
                  </div>
                </div>
                {tienNo > 0 ? (
                  <div className="rounded-lg border-2 border-red-400 bg-red-50 p-3">
                    <div className="text-xs font-semibold text-red-700">Số tiền ghi nợ</div>
                    <div className="mt-1 text-lg font-bold text-red-700">
                      {formatCurrency(tienNo)}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                    <div className="text-xs font-semibold text-emerald-700">Tiền thừa trả khách</div>
                    <div className="mt-1 text-lg font-bold text-emerald-700">
                      {formatCurrency(tienThua)}
                    </div>
                  </div>
                )}
              </div>

              {tienNo > 0 && (
                <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-100/80 px-4 py-2.5 text-sm font-medium text-red-800">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
                  Cảnh báo công nợ: Phiếu xuất này phát sinh khoản nợ{' '}
                  <span className="font-bold">{formatCurrency(tienNo)}</span> và sẽ tự động ghi vào sổ công nợ của khách hàng{' '}
                  <span className="font-bold">{customerInfo?.ten_kh}</span>.
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm">
              <span className="font-medium text-red-800">
                Tổng giá trị ghi nhận xuất hủy ({chiTiet.length} mặt hàng)
              </span>
              <span className="text-lg font-bold text-red-700">{formatCurrency(tongTien)}</span>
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
            className={`flex items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-semibold text-white shadow disabled:opacity-50 ${
              isBanSi ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'
            }`}
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            {submitting ? 'Đang xuất kho...' : 'Xuất kho'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Tab 1 — Lập Phiếu Xuất Kho                                          */
/* ------------------------------------------------------------------ */

function LapPhieuXuatTab({ refData, initialBatchTransfer, onBatchTransferConsumed, onSuccess }) {
  const [loaiXuat, setLoaiXuat] = useState('XUAT_SI');
  const [ngayXuat, setNgayXuat] = useState(() => getLocalDateTimeInputValue());
  const [ghiChu, setGhiChu] = useState('');

  // Danh sách dòng hàng
  const [chiTiet, setChiTiet] = useState([]);

  // Tìm kiếm sản phẩm
  const [searchText, setSearchText] = useState('');
  const [showSearchResults, setShowSearchResults] = useState(false);
  const searchRef = useRef(null);

  // Thông tin khách hàng (BAN_SI)
  const [maKh, setMaKh] = useState('');
  const [tenKhMoi, setTenKhMoi] = useState('');
  const [sdtKhMoi, setSdtKhMoi] = useState('');
  const [diaChiKhMoi, setDiaChiKhMoi] = useState('');
  const [tienKhachTra, setTienKhachTra] = useState('');
  const [showKhSearch, setShowKhSearch] = useState(false);
  const [khSearchText, setKhSearchText] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const [errors, setErrors] = useState([]);
  const [successMsg, setSuccessMsg] = useState('');

  /* -- Nạp danh sách lô hàng xuất hủy truyền từ TonKhoPage -- */
  useEffect(() => {
    const incomingBatches = initialBatchTransfer?.selectedBatches;
    if (!Array.isArray(incomingBatches) || incomingBatches.length === 0) return;

    const productsList = refData.products || [];
    const unitsList = refData.units || [];

    const mappedLines = incomingBatches.map((batch, idx) => {
      const product = productsList.find((p) => p.ma_hh === Number(batch.ma_hh));
      const productUnits = unitsList.filter((u) => u.ma_hh === Number(batch.ma_hh));
      const fallbackUnit = {
        ma_dv: Number(batch.ma_dv) || '',
        ten_dv: batch.ten_dv || 'Đơn vị',
        he_so_quy_doi: Number(batch.he_so_quy_doi || 1),
        gia_ban: 0,
        la_don_vi_co_so: true,
      };
      const baseUnit =
        productUnits.find((u) => u.la_don_vi_co_so) ||
        productUnits.find((u) => u.ma_dv === Number(batch.ma_dv)) ||
        productUnits[0] ||
        fallbackUnit;

      const hsdLabel = batch.han_su_dung
        ? `HSD: ${formatDateOnly(batch.han_su_dung)}`
        : 'Không HSD';
      const giaNhapCoSo = Number(batch.gia_nhap ?? product?.gia_nhap ?? 0);
      const baseFactor = Number(batch.he_so_quy_doi || baseUnit.he_so_quy_doi || 1);

      return {
        _id: Date.now() + idx,
        ma_hh: Number(batch.ma_hh),
        ten_hh: batch.ten_hh || product?.ten_hh || `Sản phẩm #${batch.ma_hh}`,
        ma_vach: batch.ma_vach || product?.ma_vach || '',
        so_luong_ton: product?.so_luong_ton ?? Number(batch.so_luong_con_lai || 0),
        ten_khu_vuc: batch.ten_khu_vuc || product?.ten_khu_vuc || '',
        ma_khu_vuc: product?.ma_khu_vuc || null,
        gia_nhap_co_so: giaNhapCoSo,
        units: productUnits.length > 0 ? productUnits : [fallbackUnit],
        ma_dv: baseUnit.ma_dv || '',
        ten_dv: baseUnit.ten_dv || batch.ten_dv || 'Đơn vị',
        he_so_quy_doi: baseFactor,
        don_gia: Math.round(giaNhapCoSo * baseFactor),
        so_luong: Number(batch.so_luong_con_lai || 1),
        ma_ctpn: String(batch.ma_ctpn),
        ma_pn: batch.ma_pn,
        han_su_dung: batch.han_su_dung || null,
        ghi_chu_lo: `Lô nhập #${batch.ma_pn} · ${hsdLabel}`,
      };
    });

    setLoaiXuat('XUAT_HUY_HET_HAN');
    setGhiChu(
      incomingBatches.length > 1
        ? 'Xuất hủy đồng loạt hàng hết hạn sử dụng'
        : 'Xuất hủy hàng hết hạn sử dụng'
    );
    setChiTiet(mappedLines);
    setErrors([]);
    setSuccessMsg('');

    if (initialBatchTransfer?.autoPreview) {
      setShowPreviewModal(true);
    }

    onBatchTransferConsumed?.();
  }, [initialBatchTransfer, refData.products, refData.units, onBatchTransferConsumed]);

  /* -- Filtered search results -- */
  const searchResults = useMemo(() => {
    const kw = searchText.trim().toLowerCase();
    if (!kw) return [];
    return (refData.products || [])
      .filter(
        (p) =>
          p.ten_hh.toLowerCase().includes(kw) ||
          (p.ma_vach && p.ma_vach.toLowerCase().includes(kw))
      )
      .slice(0, 8);
  }, [searchText, refData.products]);

  const khSearchResults = useMemo(() => {
    const kw = khSearchText.trim().toLowerCase();
    const all = refData.customers || [];
    if (!kw) return all.slice(0, 6);
    return all
      .filter(
        (k) =>
          k.ten_kh.toLowerCase().includes(kw) ||
          (k.so_dien_thoai && k.so_dien_thoai.includes(kw))
      )
      .slice(0, 6);
  }, [khSearchText, refData.customers]);

  /* -- Tổng tiền -- */
  const tongTien = useMemo(
    () => chiTiet.reduce((s, r) => s + Number(r.so_luong || 0) * Number(r.don_gia || 0), 0),
    [chiTiet]
  );

  const tienKhachTraVal = useMemo(() => {
    if (loaiXuat !== 'XUAT_SI') return tongTien;
    if (tienKhachTra === '' || tienKhachTra === null || tienKhachTra === undefined) return 0;
    return Number(tienKhachTra || 0);
  }, [loaiXuat, tienKhachTra, tongTien]);

  const tienThua = useMemo(() => {
    if (loaiXuat !== 'XUAT_SI') return 0;
    return tienKhachTraVal > tongTien ? tienKhachTraVal - tongTien : 0;
  }, [loaiXuat, tienKhachTraVal, tongTien]);

  const tienNo = useMemo(() => {
    if (loaiXuat !== 'XUAT_SI') return 0;
    return tienKhachTraVal < tongTien ? tongTien - tienKhachTraVal : 0;
  }, [loaiXuat, tienKhachTraVal, tongTien]);

  const selectedCustomerInfo = useMemo(() => {
    if (loaiXuat !== 'XUAT_SI') return null;
    if (maKh) {
      return (refData.customers || []).find((k) => k.ma_kh === Number(maKh)) || null;
    }
    if (tenKhMoi.trim()) {
      return {
        ten_kh: tenKhMoi.trim(),
        so_dien_thoai: sdtKhMoi.trim(),
        dia_chi: diaChiKhMoi.trim(),
      };
    }
    return null;
  }, [loaiXuat, maKh, refData.customers, tenKhMoi, sdtKhMoi, diaChiKhMoi]);

  /* -- Thêm sản phẩm vào danh sách -- */
  function addProduct(product) {
    setSearchText('');
    setShowSearchResults(false);

    // Nếu đã có, không thêm lại
    if (chiTiet.find((r) => r.ma_hh === product.ma_hh)) {
      return;
    }

    // Lấy đơn vị tính cho sản phẩm này
    const units = (refData.units || []).filter((u) => u.ma_hh === product.ma_hh);

    // Với BAN_SI: ưu tiên đơn vị to nhất (he_so_quy_doi lớn nhất)
    // Với XUAT_HUY: ưu tiên đơn vị cơ sở
    let defaultUnit;
    if (loaiXuat === 'XUAT_SI') {
      defaultUnit =
        units.reduce((best, u) => (!best || u.he_so_quy_doi > best.he_so_quy_doi ? u : best), null) ||
        units[0];
    } else {
      defaultUnit = units.find((u) => u.la_don_vi_co_so) || units[0];
    }

    const giaNhapCoSo = Number(product.gia_nhap || 0);
    const defaultFactor = Number(defaultUnit?.he_so_quy_doi || 1);
    const defaultPrice =
      loaiXuat === 'XUAT_HUY_HET_HAN'
        ? Math.round(giaNhapCoSo * defaultFactor)
        : defaultUnit?.gia_ban || 0;

    setChiTiet((prev) => [
      ...prev,
      {
        _id: Date.now(),
        ma_hh: product.ma_hh,
        ten_hh: product.ten_hh,
        ma_vach: product.ma_vach,
        so_luong_ton: product.so_luong_ton,
        ten_khu_vuc: product.ten_khu_vuc,
        ma_khu_vuc: product.ma_khu_vuc,
        gia_nhap_co_so: giaNhapCoSo,
        units,
        ma_dv: defaultUnit?.ma_dv || '',
        ten_dv: defaultUnit?.ten_dv || '',
        he_so_quy_doi: defaultFactor,
        don_gia: defaultPrice,
        so_luong: 1,
        ma_ctpn: '',
      },
    ]);
  }

  function removeProduct(id) {
    setChiTiet((prev) => prev.filter((r) => r._id !== id));
  }

  function updateLine(id, field, value) {
    setChiTiet((prev) =>
      prev.map((r) => {
        if (r._id !== id) return r;
        if (field === 'ma_dv') {
          const unit = r.units.find((u) => u.ma_dv === Number(value));
          const unitFactor = Number(unit?.he_so_quy_doi || 1);
          const unitPrice =
            loaiXuat === 'XUAT_HUY_HET_HAN'
              ? Math.round(Number(r.gia_nhap_co_so || 0) * unitFactor)
              : unit?.gia_ban || 0;
          return {
            ...r,
            ma_dv: Number(value),
            ten_dv: unit?.ten_dv || r.ten_dv,
            he_so_quy_doi: unitFactor,
            don_gia: unitPrice,
          };
        }
        return { ...r, [field]: value };
      })
    );
  }

  /* -- Kiểm tra hợp lệ & mở Modal xem trước -- */
  function handleOpenPreview() {
    setErrors([]);
    setSuccessMsg('');

    const errs = [];
    if (!ngayXuat) errs.push('Vui lòng chọn ngày xuất.');
    if (loaiXuat === 'XUAT_HUY_HET_HAN' && !ghiChu.trim())
      errs.push('Vui lòng nhập lý do xuất hủy vào ô Ghi chú.');
    if (chiTiet.length === 0) errs.push('Chưa có hàng hóa nào trong phiếu xuất.');
    chiTiet.forEach((r, i) => {
      if (!r.so_luong || Number(r.so_luong) <= 0)
        errs.push(`Dòng ${i + 1} (${r.ten_hh}): Số lượng phải > 0.`);
      if (!r.ma_dv) errs.push(`Dòng ${i + 1} (${r.ten_hh}): Chưa chọn đơn vị tính.`);
      const soLuongCoSo = Number(r.so_luong) * Number(r.he_so_quy_doi || 1);
      if (soLuongCoSo > r.so_luong_ton)
        errs.push(
          `Dòng ${i + 1} (${r.ten_hh}): Xuất ${soLuongCoSo} nhưng tồn kho chỉ còn ${r.so_luong_ton}.`
        );
    });
    if (loaiXuat === 'XUAT_SI' && tienNo > 0) {
      if (!selectedCustomerInfo) {
        errs.push('Khách hàng còn nợ — vui lòng chọn hoặc nhập thông tin khách hàng.');
      } else if (
        !String(selectedCustomerInfo.so_dien_thoai || '').trim() &&
        !String(selectedCustomerInfo.dia_chi || '').trim()
      ) {
        errs.push('Khách hàng còn nợ — vui lòng bổ sung SĐT hoặc Địa chỉ để lưu hồ sơ ghi nợ.');
      }
    }

    if (errs.length > 0) {
      setErrors(errs);
      return;
    }

    setShowPreviewModal(true);
  }

  /* -- Xác nhận gọi API tạo phiếu xuất -- */
  async function handleConfirmCreate() {
    setSubmitting(true);
    setErrors([]);
    try {
      await phieuXuatService.create({
        loai_xuat: loaiXuat,
        ngay_xuat: ngayXuat,
        ghi_chu: ghiChu.trim() || null,
        chi_tiet: chiTiet.map((r) => ({
          ma_hh: r.ma_hh,
          ma_dv: r.ma_dv,
          so_luong: Number(r.so_luong),
          don_gia: Number(r.don_gia || 0),
          ma_ctpn: r.ma_ctpn ? Number(r.ma_ctpn) : undefined,
        })),
        ma_kh: maKh ? Number(maKh) : undefined,
        ten_kh_moi: tenKhMoi.trim() || undefined,
        sdt_kh_moi: sdtKhMoi.trim() || undefined,
        dia_chi_kh_moi: diaChiKhMoi.trim() || undefined,
        tien_khach_tra: loaiXuat === 'XUAT_SI' ? tienKhachTraVal : undefined,
      });

      setShowPreviewModal(false);
      setSuccessMsg(
        loaiXuat === 'XUAT_SI'
          ? '✅ Phiếu xuất bán sỉ đã được lưu thành công!'
          : '✅ Phiếu xuất hủy đã được lưu thành công!'
      );
      // Reset form
      setChiTiet([]);
      setGhiChu('');
      setMaKh('');
      setTenKhMoi('');
      setSdtKhMoi('');
      setDiaChiKhMoi('');
      setTienKhachTra('');
      setNgayXuat(getLocalDateTimeInputValue());
      onSuccess?.();
    } catch (err) {
      const msg = err?.response?.data?.message || err.message || 'Có lỗi xảy ra.';
      setShowPreviewModal(false);
      setErrors([msg]);
    } finally {
      setSubmitting(false);
    }
  }

  /* -- Close search results on outside click -- */
  useEffect(() => {
    function handleClick(e) {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setShowSearchResults(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  /* ---- Render ---- */
  return (
    <div className="space-y-6">
      {/* Errors / Success */}
      {successMsg && (
        <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          {successMsg}
        </div>
      )}
      {errors.length > 0 && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4">
          <div className="flex items-center gap-2 font-semibold text-red-700 mb-2">
            <AlertCircle className="h-5 w-5" /> Có lỗi cần sửa
          </div>
          <ul className="list-disc pl-5 space-y-1 text-sm text-red-600">
            {errors.map((e, i) => <li key={i}>{e}</li>)}
          </ul>
        </div>
      )}

      {/* Chọn loại xuất */}
      <div>
        <label className="mb-2 block text-sm font-semibold text-slate-700">
          Loại phiếu xuất <span className="text-red-500">*</span>
        </label>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {LOAI_XUAT_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => { setLoaiXuat(opt.value); setChiTiet([]); }}
              className={`flex items-start gap-3 rounded-xl border-2 p-4 text-left transition-all ${
                loaiXuat === opt.value
                  ? opt.value === 'XUAT_SI'
                    ? 'border-emerald-500 bg-emerald-50'
                    : 'border-red-500 bg-red-50'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <span className="text-2xl">{opt.icon}</span>
              <div>
                <div className={`font-semibold text-sm ${
                  loaiXuat === opt.value
                    ? opt.value === 'XUAT_SI' ? 'text-emerald-800' : 'text-red-800'
                    : 'text-slate-700'
                }`}>
                  {opt.label}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">{opt.desc}</div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Ngày xuất + Ghi chú */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm font-semibold text-slate-700">Ngày giờ xuất</label>
          <input
            type="datetime-local"
            value={ngayXuat}
            onChange={(e) => setNgayXuat(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-semibold text-slate-700">
            Ghi chú {loaiXuat === 'XUAT_HUY_HET_HAN' && <span className="text-red-500">* (Lý do hủy)</span>}
          </label>
          <input
            type="text"
            value={ghiChu}
            onChange={(e) => setGhiChu(e.target.value)}
            placeholder={loaiXuat === 'XUAT_HUY_HET_HAN' ? 'VD: Hết hạn sử dụng tháng 11/2026...' : 'Ghi chú tổng (tùy chọn)'}
            className={`w-full rounded-xl border px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400 ${
              loaiXuat === 'XUAT_HUY_HET_HAN' && !ghiChu.trim()
                ? 'border-red-300 bg-red-50'
                : 'border-slate-300'
            }`}
          />
        </div>
      </div>

      {/* Thanh tìm kiếm sản phẩm */}
      <div ref={searchRef} className="relative">
        <label className="mb-1 block text-sm font-semibold text-slate-700">
          Tìm kiếm / Quét mã vạch sản phẩm
        </label>
        <div className="relative">
          <Barcode className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => { setSearchText(e.target.value); setShowSearchResults(true); }}
            onFocus={() => setShowSearchResults(true)}
            placeholder="Nhập tên hoặc mã vạch sản phẩm..."
            className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
          />
        </div>
        {showSearchResults && searchResults.length > 0 && (
          <div className="absolute z-30 mt-1 w-full rounded-xl border border-slate-200 bg-white shadow-lg">
            {searchResults.map((p) => {
              const soLuongCoSo = p.so_luong_ton;
              const isLow = soLuongCoSo <= 0;
              return (
                <button
                  key={p.ma_hh}
                  type="button"
                  onClick={() => addProduct(p)}
                  className={`flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-orange-50 border-b last:border-0 ${
                    isLow ? 'opacity-60' : ''
                  }`}
                >
                  <div className="flex-1">
                    <div className="font-medium text-sm text-slate-800">{p.ten_hh}</div>
                    <div className="text-xs text-slate-500">
                      {p.ma_vach && <span className="mr-2">{p.ma_vach}</span>}
                      {p.ten_khu_vuc && (
                        <span className="text-blue-600">
                          <MapPin className="inline h-3 w-3" /> {p.ten_khu_vuc}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className={`text-sm font-semibold ${isLow ? 'text-red-500' : 'text-emerald-600'}`}>
                    Tồn: {soLuongCoSo}
                  </div>
                </button>
              );
            })}
          </div>
        )}
        {showSearchResults && searchText.trim() && searchResults.length === 0 && (
          <div className="absolute z-30 mt-1 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-500 shadow-lg">
            Không tìm thấy sản phẩm nào.
          </div>
        )}
      </div>

      {/* Danh sách dòng hàng */}
      {chiTiet.length > 0 && (
        <div className="rounded-xl border border-slate-200 overflow-hidden">
          <div className="bg-slate-50 px-4 py-2 text-xs font-semibold uppercase text-slate-500 grid grid-cols-12 gap-2">
            <span className="col-span-3">Hàng hóa</span>
            <span className="col-span-2">Khu vực</span>
            <span className="col-span-2">Đơn vị xuất</span>
            <span className="col-span-1 text-center">SL</span>
            <span className="col-span-2 text-right">
              {loaiXuat === 'XUAT_HUY_HET_HAN' ? 'Đơn giá (Giá vốn)' : 'Đơn giá'}
            </span>
            <span className="col-span-1 text-right">
              {loaiXuat === 'XUAT_HUY_HET_HAN' ? 'Tổn thất' : 'Thành tiền'}
            </span>
            <span className="col-span-1"></span>
          </div>
          <div className="divide-y">
            {chiTiet.map((row) => {
              const soLuongCoSo = Number(row.so_luong || 0) * Number(row.he_so_quy_doi || 1);
              const isOver = soLuongCoSo > row.so_luong_ton;
              const thanhTien = Number(row.so_luong || 0) * Number(row.don_gia || 0);

              return (
                <div
                  key={row._id}
                  className={`grid grid-cols-12 gap-2 px-4 py-3 items-start text-sm ${
                    isOver ? 'bg-red-50' : 'hover:bg-slate-50'
                  }`}
                >
                  {/* Hàng hóa */}
                  <div className="col-span-3">
                    <div className="font-medium text-slate-800 leading-tight">{row.ten_hh}</div>
                    {row.ma_vach && (
                      <div className="text-xs text-slate-400">{row.ma_vach}</div>
                    )}
                    <div className={`text-xs mt-0.5 font-medium ${isOver ? 'text-red-600' : 'text-slate-500'}`}>
                      Tồn: {row.so_luong_ton} {isOver && '⚠️ Không đủ'}
                    </div>
                    {loaiXuat === 'XUAT_HUY_HET_HAN' && (
                      <div className="mt-1 space-y-1">
                        {row.ghi_chu_lo && (
                          <div className="rounded bg-orange-50 px-2 py-0.5 text-[11px] font-medium text-orange-700">
                            {row.ghi_chu_lo}
                          </div>
                        )}
                        <input
                          type="number"
                          value={row.ma_ctpn}
                          onChange={(e) => updateLine(row._id, 'ma_ctpn', e.target.value)}
                          placeholder="Mã lô (tùy chọn)"
                          className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                        />
                      </div>
                    )}
                  </div>

                  {/* Khu vực */}
                  <div className="col-span-2 text-slate-600 text-xs flex items-center gap-1 pt-1">
                    {row.ten_khu_vuc ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-blue-700">
                        <MapPin className="h-3 w-3" /> {row.ten_khu_vuc}
                      </span>
                    ) : '—'}
                  </div>

                  {/* Đơn vị */}
                  <div className="col-span-2">
                    <select
                      value={row.ma_dv}
                      onChange={(e) => updateLine(row._id, 'ma_dv', e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-orange-400"
                    >
                      {row.units.map((u) => (
                        <option key={u.ma_dv} value={u.ma_dv}>
                          {u.ten_dv} (×{u.he_so_quy_doi})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Số lượng */}
                  <div className="col-span-1">
                    <input
                      type="number"
                      min="1"
                      value={row.so_luong}
                      onChange={(e) => updateLine(row._id, 'so_luong', e.target.value)}
                      className={`w-full rounded-lg border px-2 py-1.5 text-center text-sm focus:outline-none focus:ring-1 focus:ring-orange-400 ${
                        isOver ? 'border-red-400 bg-red-50' : 'border-slate-300'
                      }`}
                    />
                  </div>

                  {/* Đơn giá */}
                  <div className="col-span-2 text-right">
                    <input
                      type="number"
                      min="0"
                      value={row.don_gia}
                      onChange={(e) => updateLine(row._id, 'don_gia', e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-right text-sm focus:outline-none focus:ring-1 focus:ring-orange-400"
                    />
                  </div>

                  {/* Thành tiền */}
                  <div
                    className={`col-span-1 text-right font-semibold pt-2 ${
                      loaiXuat === 'XUAT_HUY_HET_HAN' ? 'text-red-600' : 'text-emerald-700'
                    }`}
                  >
                    {Number(thanhTien).toLocaleString('vi-VN')}
                  </div>

                  {/* Xóa */}
                  <div className="col-span-1 text-right">
                    <button
                      type="button"
                      onClick={() => removeProduct(row._id)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Tổng */}
          <div className="border-t bg-slate-50 px-4 py-3 flex justify-end gap-6 text-sm">
            <span className="text-slate-500">{chiTiet.length} mặt hàng</span>
            <div className="text-right">
              <span className="text-slate-500 mr-2">
                {loaiXuat === 'XUAT_HUY_HET_HAN'
                  ? 'Tổng giá trị tổn thất xuất hủy:'
                  : 'Tổng tiền:'}
              </span>
              <span
                className={`text-lg font-bold ${
                  loaiXuat === 'XUAT_HUY_HET_HAN' ? 'text-red-600' : 'text-emerald-700'
                }`}
              >
                {formatCurrency(tongTien)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Thông tin khách hàng (chỉ BAN_SI) */}
      {loaiXuat === 'XUAT_SI' && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 space-y-4">
          <div className="flex items-center gap-2 font-semibold text-emerald-800">
            <Users className="h-5 w-5" /> Thông tin khách hàng & Thanh toán
          </div>

          {/* Chọn / nhập khách hàng */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Chọn khách hàng có sẵn
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={khSearchText || (maKh ? (refData.customers || []).find(k => k.ma_kh === Number(maKh))?.ten_kh || '' : '')}
                  onChange={(e) => { setKhSearchText(e.target.value); setMaKh(''); setShowKhSearch(true); }}
                  onFocus={() => setShowKhSearch(true)}
                  onBlur={() => setTimeout(() => setShowKhSearch(false), 180)}
                  placeholder="Tìm hoặc chọn khách hàng..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 pr-8 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
                />
                {maKh && (
                  <button
                    type="button"
                    onClick={() => { setMaKh(''); setKhSearchText(''); }}
                    title="Bỏ chọn khách hàng"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
                {showKhSearch && khSearchResults.length > 0 && (
                  <div className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border bg-white shadow-lg">
                    {khSearchResults.map((kh) => (
                      <button
                        key={kh.ma_kh}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setMaKh(kh.ma_kh);
                          setTenKhMoi('');
                          setSdtKhMoi('');
                          setDiaChiKhMoi('');
                          setKhSearchText('');
                          setShowKhSearch(false);
                        }}
                        className="flex w-full items-center gap-2 border-b px-4 py-2.5 text-left text-sm last:border-0 hover:bg-emerald-50"
                      >
                        <User className="h-4 w-4 shrink-0 text-slate-400" />
                        <div>
                          <div className="font-medium text-slate-800">{kh.ten_kh}</div>
                          {(kh.so_dien_thoai || kh.dia_chi) && (
                            <div className="text-xs text-slate-500">
                              {[kh.so_dien_thoai, kh.dia_chi].filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Hoặc nhập tên khách hàng mới
              </label>
              <input
                type="text"
                value={tenKhMoi}
                onChange={(e) => { setTenKhMoi(e.target.value); if (maKh) setMaKh(''); }}
                placeholder="Gõ tên khách hàng mới..."
                disabled={!!maKh}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400 disabled:bg-slate-100 disabled:opacity-60"
              />
            </div>
          </div>

          {/* SĐT + Địa chỉ (luôn hiển thị khi Bán sỉ) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">SĐT khách hàng</label>
              <input
                type="tel"
                value={maKh ? selectedCustomerInfo?.so_dien_thoai || '' : sdtKhMoi}
                onChange={(e) => setSdtKhMoi(e.target.value)}
                placeholder="09xx..."
                disabled={!!maKh}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400 disabled:bg-slate-100 disabled:opacity-70"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Địa chỉ khách hàng</label>
              <input
                type="text"
                value={maKh ? selectedCustomerInfo?.dia_chi || '' : diaChiKhMoi}
                onChange={(e) => setDiaChiKhMoi(e.target.value)}
                placeholder="Địa chỉ giao hàng / liên hệ..."
                disabled={!!maKh}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400 disabled:bg-slate-100 disabled:opacity-70"
              />
            </div>
          </div>

          {/* Thanh toán */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Tổng tiền hàng</label>
              <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-emerald-700">
                {formatCurrency(tongTien)}
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Khách đưa <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Wallet className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="number"
                  min="0"
                  value={tienKhachTra}
                  onChange={(e) => setTienKhachTra(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-400"
                />
              </div>
            </div>
            <div>
              {tienThua > 0 ? (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-emerald-700">Tiền thừa trả khách</label>
                  <div className="rounded-xl border border-emerald-300 bg-emerald-100 px-3 py-2 text-sm font-bold text-emerald-700">
                    {formatCurrency(tienThua)}
                  </div>
                </div>
              ) : tienNo > 0 ? (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-red-700">Tiền khách còn nợ</label>
                  <div className="rounded-xl border border-red-300 bg-red-100 px-3 py-2 text-sm font-bold text-red-700">
                    {formatCurrency(tienNo)}
                  </div>
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-500">Trạng thái</label>
                  <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-500">
                    Nhập số tiền khách đưa
                  </div>
                </div>
              )}
            </div>
          </div>

          {tienNo > 0 && (
            <div className="flex items-center gap-2 rounded-lg bg-orange-100 px-4 py-2 text-sm text-orange-800">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Khách còn nợ {formatCurrency(tienNo)} — sẽ được ghi vào sổ công nợ.
              {!maKh && !tenKhMoi.trim() && ' Vui lòng nhập thông tin khách hàng.'}
            </div>
          )}
        </div>
      )}

      {/* Nút xuất kho */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleOpenPreview}
          disabled={submitting || chiTiet.length === 0}
          className="flex items-center gap-2 rounded-xl bg-orange-600 px-8 py-3 font-semibold text-white shadow hover:bg-orange-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          <ArrowUpFromLine className="h-5 w-5" />
          Xác nhận Xuất kho
        </button>
      </div>

      {/* Modal xem trước & xác nhận xuất kho */}
      {showPreviewModal && (
        <PreviewPhieuXuatModal
          loaiXuat={loaiXuat}
          ngayXuat={ngayXuat}
          ghiChu={ghiChu}
          chiTiet={chiTiet}
          customerInfo={selectedCustomerInfo}
          tongTien={tongTien}
          tienKhachTra={tienKhachTraVal}
          tienThua={tienThua}
          tienNo={tienNo}
          submitting={submitting}
          onBack={() => setShowPreviewModal(false)}
          onConfirm={handleConfirmCreate}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Tab 2 — Lịch sử Phiếu Xuất                                          */
/* ------------------------------------------------------------------ */

function LichSuPhieuXuatTab() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);

  const [search, setSearch] = useState('');
  const [loaiXuatFilter, setLoaiXuatFilter] = useState('');
  const [tuNgay, setTuNgay] = useState('');
  const [denNgay, setDenNgay] = useState('');

  const [detailPhieu, setDetailPhieu] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await phieuXuatService.getAll({
        search,
        loai_xuat: loaiXuatFilter,
        tu_ngay: tuNgay,
        den_ngay: denNgay,
      });
      setRecords(res.data || []);
    } catch {
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [search, loaiXuatFilter, tuNgay, denNgay]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  async function openDetail(maPx) {
    setLoadingDetail(true);
    try {
      const res = await phieuXuatService.getDetail(maPx);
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
      <div className="flex flex-wrap gap-3 items-end">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm mã phiếu, tên khách hàng, tên sản phẩm..."
            className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
          />
        </div>

        <select
          value={loaiXuatFilter}
          onChange={(e) => setLoaiXuatFilter(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
        >
          <option value="">Tất cả loại xuất</option>
          <option value="XUAT_SI">Bán sỉ</option>
          <option value="XUAT_HUY_HET_HAN">Xuất hủy</option>
        </select>

        <div className="flex items-center gap-2 text-sm text-slate-600">
          <span>Từ</span>
          <input
            type="date"
            value={tuNgay}
            onChange={(e) => setTuNgay(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
          />
          <span>đến</span>
          <input
            type="date"
            value={denNgay}
            onChange={(e) => setDenNgay(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
          />
        </div>
      </div>

      {/* Bảng danh sách */}
      {loading ? (
        <div className="flex justify-center py-16 text-slate-500">
          <Loader2 className="h-7 w-7 animate-spin mr-2" />
          Đang tải...
        </div>
      ) : records.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-slate-400">
          <ClipboardList className="h-14 w-14 mb-3 opacity-30" />
          <p className="text-sm">Chưa có phiếu xuất nào.</p>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 text-left">Mã phiếu</th>
                <th className="px-4 py-3 text-left">Ngày xuất</th>
                <th className="px-4 py-3 text-left">Loại</th>
                <th className="px-4 py-3 text-left">Khách hàng</th>
                <th className="px-4 py-3 text-left">Sản phẩm xuất</th>
                <th className="px-4 py-3 text-center">Mặt hàng</th>
                <th className="px-4 py-3 text-right">Tổng tiền</th>
                <th className="px-4 py-3 text-right">Tiền nợ</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {records.map((px) => (
                <tr key={px.ma_px} className="hover:bg-slate-50 transition-colors">
                  <td className="px-4 py-3 font-mono font-medium text-orange-700">
                    #{px.ma_px}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{formatDateTime(px.ngay_xuat)}</td>
                  <td className="px-4 py-3">{loaiBadge(px.loai_xuat)}</td>
                  <td className="px-4 py-3">
                    {px.ten_kh ? (
                      <div>
                        <div className="font-medium text-slate-800">{px.ten_kh}</div>
                        {px.sdt_kh && <div className="text-xs text-slate-400">{px.sdt_kh}</div>}
                      </div>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 max-w-xs whitespace-normal break-words text-xs leading-relaxed text-slate-700">
                    {px.danh_sach_san_pham || <span className="text-slate-400">—</span>}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium">
                      {px.so_mat_hang}
                    </span>
                  </td>
                  <td
                    className={`px-4 py-3 text-right font-semibold ${
                      px.loai_xuat === 'XUAT_HUY_HET_HAN' ? 'text-red-600' : 'text-emerald-700'
                    }`}
                  >
                    <div>{formatCurrency(px.tong_tien)}</div>
                    {px.loai_xuat === 'XUAT_HUY_HET_HAN' && (
                      <div className="text-[11px] font-normal text-red-500">Giá trị tổn thất</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {px.tien_no ? (
                      <span className="font-semibold text-red-600">{formatCurrency(px.tien_no)}</span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => openDetail(px.ma_px)}
                      disabled={loadingDetail}
                      className="flex items-center gap-1.5 rounded-lg bg-orange-100 px-3 py-1.5 text-xs font-semibold text-orange-700 hover:bg-orange-200 transition-colors"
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

      {/* Modal chi tiết */}
      {detailPhieu && (
        <ChiTietPhieuXuatModal phieu={detailPhieu} onClose={() => setDetailPhieu(null)} />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Main Page                                                             */
/* ------------------------------------------------------------------ */

export default function XuatKhoPage() {
  const location = useLocation();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('lap');
  const [refData, setRefData] = useState({ products: [], units: [], warehouses: [], customers: [] });
  const [refLoading, setRefLoading] = useState(true);
  const [refError, setRefError] = useState('');
  const [pendingBatchTransfer, setPendingBatchTransfer] = useState(null);

  useEffect(() => {
    const state = location.state;
    if (state?.selectedBatches && state.selectedBatches.length > 0) {
      setActiveTab('lap');
      setPendingBatchTransfer(state);
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.state, location.pathname, navigate]);

  const loadRefData = useCallback(async () => {
    setRefLoading(true);
    setRefError('');
    try {
      const res = await phieuXuatService.getReferenceData();
      setRefData(res.data || {});
    } catch (err) {
      setRefError('Không tải được dữ liệu danh mục. Vui lòng thử lại.');
    } finally {
      setRefLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRefData();
  }, [loadRefData]);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      {/* Page header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-100">
            <ArrowUpFromLine className="h-6 w-6 text-orange-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Xuất kho</h1>
            <p className="text-sm text-slate-500">Bán sỉ số lượng lớn & Xuất hủy hàng hết hạn / hư hỏng</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 rounded-2xl border border-slate-200 bg-slate-100 p-1">
        {[
          { key: 'lap', label: 'Lập Phiếu Xuất Kho', icon: PackageMinus },
          { key: 'lich-su', label: 'Lịch sử Phiếu Xuất', icon: History },
        ].map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all ${
              activeTab === key
                ? 'bg-white text-orange-700 shadow'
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
        {activeTab === 'lap' && (
          <>
            {refLoading ? (
              <div className="flex items-center justify-center py-20 text-slate-500">
                <Loader2 className="h-7 w-7 animate-spin mr-3" /> Đang tải dữ liệu danh mục...
              </div>
            ) : refError ? (
              <div className="flex flex-col items-center gap-3 py-16 text-red-600">
                <AlertCircle className="h-8 w-8" />
                <p className="text-sm">{refError}</p>
                <button
                  onClick={loadRefData}
                  className="mt-2 rounded-xl bg-red-100 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-200"
                >
                  Thử lại
                </button>
              </div>
            ) : (
              <LapPhieuXuatTab
                refData={refData}
                initialBatchTransfer={pendingBatchTransfer}
                onBatchTransferConsumed={() => setPendingBatchTransfer(null)}
                onSuccess={() => loadRefData()}
              />
            )}
          </>
        )}
        {activeTab === 'lich-su' && <LichSuPhieuXuatTab />}
      </div>
    </div>
  );
}
