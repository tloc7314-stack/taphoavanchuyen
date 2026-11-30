import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowUpRight,
  BarChart3,
  Boxes,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  DatabaseBackup,
  Download,
  FileSpreadsheet,
  HardDriveDownload,
  History,
  Layers,
  Loader2,
  MapPin,
  Package,
  Phone,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Users,
  Warehouse,
  X,
} from 'lucide-react';
import {
  baoCaoService,
  khuVucKhoService,
  loaiHangService,
} from '../services/api';

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function formatCurrency(value) {
  return `${Math.round(Number(value || 0)).toLocaleString('vi-VN')} đ`;
}

function formatQuantity(value) {
  const num = Number(value || 0);
  if (Number.isInteger(num)) return num.toLocaleString('vi-VN');
  return Number(num.toFixed(2)).toLocaleString('vi-VN');
}

function formatDateVi(value) {
  if (!value) return '—';
  const str = String(value).trim();
  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return str;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

function formatDateTimeVi(value) {
  if (!value) return '—';
  const str = String(value).trim();
  const match = str.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
  if (match && !/(Z|[+-]\d{2}:\d{2})$/i.test(str)) {
    return `${match[4]}:${match[5]} ${match[3]}/${match[2]}/${match[1]}`;
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return str;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function toLocalIsoDate(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function getPresetRange(presetKey) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (presetKey === 'TODAY') {
    const iso = toLocalIsoDate(today);
    return { tu_ngay: iso, den_ngay: iso, kieu_xem: 'NGAY' };
  }
  if (presetKey === '7_DAYS') {
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6);
    return { tu_ngay: toLocalIsoDate(start), den_ngay: toLocalIsoDate(today), kieu_xem: 'NGAY' };
  }
  if (presetKey === 'LAST_MONTH') {
    const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const end = new Date(today.getFullYear(), today.getMonth(), 0);
    return { tu_ngay: toLocalIsoDate(start), den_ngay: toLocalIsoDate(end), kieu_xem: 'NGAY' };
  }
  // THIS_MONTH (default)
  const start = new Date(today.getFullYear(), today.getMonth(), 1);
  return { tu_ngay: toLocalIsoDate(start), den_ngay: toLocalIsoDate(today), kieu_xem: 'NGAY' };
}

function escapeCsvCell(val) {
  const str = String(val ?? '');
  if (/[",\r\n;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadCsvFile(filename, headers, rows) {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function openPrintReport({ title, subtitle, summaryBlocks = [], headers = [], rows = [] }) {
  const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; margin: 24px; font-size: 13px; line-height: 1.45; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px; }
    .shop { font-size: 15px; font-weight: 700; text-transform: uppercase; color: #065f46; }
    .title { font-size: 19px; font-weight: 700; margin: 4px 0 2px; }
    .subtitle { font-size: 12px; color: #475569; }
    .meta { text-align: right; font-size: 12px; color: #475569; }
    .summary-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-bottom: 18px; }
    .summary-card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; background: #f8fafc; }
    .summary-label { font-size: 11px; color: #475569; text-transform: uppercase; }
    .summary-val { font-size: 15px; font-weight: 700; margin-top: 4px; color: #0f172a; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { border: 1px solid #cbd5e1; padding: 7px 8px; text-align: left; }
    th { background: #f1f5f9; font-weight: 700; font-size: 12px; }
    td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
    tr:nth-child(even) td { background: #fafafa; }
    .footer { margin-top: 28px; display: flex; justify-content: space-between; font-size: 12px; color: #475569; }
    @media print {
      body { margin: 12mm; }
      @page { size: A4 landscape; margin: 10mm; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="shop">Tạp Hóa Vân Chuyển</div>
      <div class="title">${escapeHtml(title)}</div>
      <div class="subtitle">${escapeHtml(subtitle)}</div>
    </div>
    <div class="meta">
      <div>Ngày in: ${escapeHtml(formatDateTimeVi(new Date().toISOString()))}</div>
      <div>Hệ thống Quản lý Tạp Hóa</div>
    </div>
  </div>
  ${summaryBlocks.length > 0
      ? `<div class="summary-grid">${summaryBlocks
        .map(
          (b) =>
            `<div class="summary-card"><div class="summary-label">${escapeHtml(
              b.label
            )}</div><div class="summary-val">${escapeHtml(b.value)}</div></div>`
        )
        .join('')}</div>`
      : ''
    }
  <table>
    <thead>
      <tr>${headers
      .map((h) => `<th class="${h.align === 'right' ? 'num' : ''}">${escapeHtml(h.label)}</th>`)
      .join('')}</tr>
    </thead>
    <tbody>
      ${rows
      .map(
        (row) =>
          `<tr>${row
            .map(
              (cell, idx) =>
                `<td class="${headers[idx]?.align === 'right' ? 'num' : ''}">${escapeHtml(
                  cell
                )}</td>`
            )
            .join('')}</tr>`
      )
      .join('')}
    </tbody>
  </table>
  <div class="footer">
    <div>Hệ thống Quản lý Kho &amp; Bán hàng Tạp Hóa Vân Chuyển</div>
    <div>Người lập báo cáo (Ký, ghi rõ họ tên)</div>
  </div>
  <script>
    window.onload = function() { window.print(); };
  </script>
</body>
</html>`;

  const printWin = window.open('', '_blank', 'width=1080,height=720');
  if (printWin) {
    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
  } else {
    window.print();
  }
}

/* ------------------------------------------------------------------ */
/*  Sub-components                                                     */
/* ------------------------------------------------------------------ */

function StockStatusBadge({ status, label }) {
  if (status === 'HET_HANG') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
        <AlertCircle className="h-3.5 w-3.5" />
        {label || 'Hết hàng'}
      </span>
    );
  }
  if (status === 'SAP_HET') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
        <AlertTriangle className="h-3.5 w-3.5" />
        {label || 'Sắp hết'}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
      <ShieldCheck className="h-3.5 w-3.5" />
      {label || 'Bình thường'}
    </span>
  );
}

function BackupHistoryModal({ open, loading, backups, downloadingFile, onClose, onRefresh, onDownload, onCreateBackup, creatingBackup }) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Archive className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Lịch sử Sao lưu Dữ liệu
              </h3>
              <p className="text-xs text-slate-500">
                Danh sách các bản sao lưu dữ liệu cửa hàng đã tạo trên hệ thống.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-6 py-3">
          <span className="text-xs font-medium text-slate-600">
            Tổng cộng: <strong className="text-slate-900">{backups.length}</strong> bản sao lưu
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Làm mới
            </button>
            <button
              type="button"
              onClick={onCreateBackup}
              disabled={creatingBackup}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50"
            >
              {creatingBackup ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <DatabaseBackup className="h-3.5 w-3.5" />
              )}
              {creatingBackup ? 'Đang sao lưu...' : 'Tạo bản sao lưu mới'}
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-sm text-slate-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-indigo-600" />
              Đang tải danh sách bản sao lưu...
            </div>
          ) : backups.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 py-10 text-center">
              <DatabaseBackup className="mx-auto h-10 w-10 text-slate-400" />
              <p className="mt-2 text-sm font-semibold text-slate-700">Chưa có bản sao lưu nào</p>
              <p className="mt-1 text-xs text-slate-500">
                Nhấn "Tạo bản sao lưu mới" để sao lưu toàn bộ dữ liệu cửa hàng.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-3">Tên tệp sao lưu</th>
                    <th className="px-4 py-3">Định dạng</th>
                    <th className="px-4 py-3 text-right">Dung lượng</th>
                    <th className="px-4 py-3">Thời gian tạo</th>
                    <th className="px-4 py-3 text-right">Tải về</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {backups.map((file) => (
                    <tr key={file.file_name} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">
                        {file.file_name}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${file.method === 'SQL_SERVER_BAK'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-800'
                            }`}
                        >
                          {file.method_label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-slate-700 tabular-nums">
                        {file.size_formatted}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {formatDateTimeVi(file.created_at)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onDownload(file.file_name)}
                          disabled={downloadingFile === file.file_name}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                        >
                          {downloadingFile === file.file_name ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Download className="h-3.5 w-3.5" />
                          )}
                          Tải
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Main Page                                                          */
/* ------------------------------------------------------------------ */

export default function BaoCaoSaoLuuPage() {
  const initialRange = useMemo(() => getPresetRange('THIS_MONTH'), []);

  // Top filter state
  const [preset, setPreset] = useState('THIS_MONTH');
  const [tuNgay, setTuNgay] = useState(initialRange.tu_ngay);
  const [denNgay, setDenNgay] = useState(initialRange.den_ngay);
  const [kieuXem, setKieuXem] = useState('NGAY'); // 'NGAY' | 'THANG'
  const [activeTab, setActiveTab] = useState('revenue'); // 'revenue' | 'inventory' | 'debt'

  const [feedback, setFeedback] = useState({ type: '', message: '' });

  // Reference lists
  const [categories, setCategories] = useState([]);
  const [warehouses, setWarehouses] = useState([]);

  // Tab 1 & KPI data
  const [revenueData, setRevenueData] = useState(null);
  const [revenueLoading, setRevenueLoading] = useState(true);

  const [productReport, setProductReport] = useState({ summary: {}, items: [] });
  const [productLoading, setProductLoading] = useState(true);
  const [productSearch, setProductSearch] = useState('');
  const [productCategory, setProductCategory] = useState('');

  // Tab 2: Inventory data
  const [inventoryReport, setInventoryReport] = useState({
    summary: {},
    theo_khu_vuc: [],
    items: [],
  });
  const [inventoryLoading, setInventoryLoading] = useState(true);
  const [invSearch, setInvSearch] = useState('');
  const [invWarehouse, setInvWarehouse] = useState('');
  const [invCategory, setInvCategory] = useState('');
  const [invStatus, setInvStatus] = useState('TAT_CA');

  // Tab 3: Debt data
  const [debtReport, setDebtReport] = useState({ summary: {}, items: [] });
  const [debtLoading, setDebtLoading] = useState(true);
  const [debtSearch, setDebtSearch] = useState('');

  // Backup state
  const [backingUp, setBackingUp] = useState(false);
  const [lastBackupResult, setLastBackupResult] = useState(null);
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [backupsList, setBackupsList] = useState([]);
  const [backupsLoading, setBackupsLoading] = useState(false);
  const [downloadingFile, setDownloadingFile] = useState('');

  // Load reference dropdowns once
  useEffect(() => {
    Promise.all([loaiHangService.getAll(), khuVucKhoService.getAll()])
      .then(([loaiRes, khoRes]) => {
        setCategories(loaiRes?.data || []);
        setWarehouses(khoRes?.data || []);
      })
      .catch(() => { });
  }, []);

  const fetchRevenue = useCallback(async () => {
    setRevenueLoading(true);
    try {
      const res = await baoCaoService.getDoanhThu({
        tu_ngay: tuNgay,
        den_ngay: denNgay,
        kieu_xem: kieuXem,
      });
      setRevenueData(res?.data || null);
      setFeedback((prev) => (prev.type === 'error' ? { type: '', message: '' } : prev));
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Không thể tải báo cáo doanh thu.',
      });
    } finally {
      setRevenueLoading(false);
    }
  }, [tuNgay, denNgay, kieuXem]);

  const fetchProductRevenue = useCallback(async () => {
    setProductLoading(true);
    try {
      const params = { tu_ngay: tuNgay, den_ngay: denNgay };
      if (productSearch.trim()) params.search = productSearch.trim();
      if (productCategory) params.ma_loai = productCategory;
      const res = await baoCaoService.getDoanhThuSanPham(params);
      setProductReport(res?.data || { summary: {}, items: [] });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Không thể tải thống kê doanh thu sản phẩm.',
      });
    } finally {
      setProductLoading(false);
    }
  }, [tuNgay, denNgay, productSearch, productCategory]);

  const fetchInventory = useCallback(async () => {
    setInventoryLoading(true);
    try {
      const params = {};
      if (invSearch.trim()) params.search = invSearch.trim();
      if (invWarehouse) params.ma_khu_vuc = invWarehouse;
      if (invCategory) params.ma_loai = invCategory;
      if (invStatus && invStatus !== 'TAT_CA') params.trang_thai_ton = invStatus;
      const res = await baoCaoService.getTonKho(params);
      setInventoryReport(res?.data || { summary: {}, theo_khu_vuc: [], items: [] });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Không thể tải thống kê hàng tồn kho.',
      });
    } finally {
      setInventoryLoading(false);
    }
  }, [invSearch, invWarehouse, invCategory, invStatus]);

  const fetchDebt = useCallback(async () => {
    setDebtLoading(true);
    try {
      const params = {};
      if (debtSearch.trim()) params.search = debtSearch.trim();
      const res = await baoCaoService.getCongNo(params);
      setDebtReport(res?.data || { summary: {}, items: [] });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Không thể tải thống kê công nợ.',
      });
    } finally {
      setDebtLoading(false);
    }
  }, [debtSearch]);

  useEffect(() => {
    fetchRevenue();
  }, [fetchRevenue]);

  useEffect(() => {
    fetchProductRevenue();
  }, [fetchProductRevenue]);

  useEffect(() => {
    fetchInventory();
  }, [fetchInventory]);

  useEffect(() => {
    fetchDebt();
  }, [fetchDebt]);

  const handleSelectPreset = (key) => {
    const next = getPresetRange(key);
    setPreset(key);
    setTuNgay(next.tu_ngay);
    setDenNgay(next.den_ngay);
    setKieuXem(next.kieu_xem);
  };

  const handleRefreshAll = () => {
    fetchRevenue();
    fetchProductRevenue();
    fetchInventory();
    fetchDebt();
  };

  const fetchBackupsList = useCallback(async () => {
    setBackupsLoading(true);
    try {
      const res = await baoCaoService.getBackups();
      setBackupsList(res?.data || []);
    } catch {
      setBackupsList([]);
    } finally {
      setBackupsLoading(false);
    }
  }, []);

  const handleBackupDatabase = async () => {
    setBackingUp(true);
    setFeedback({ type: '', message: '' });
    try {
      const res = await baoCaoService.backupDatabase();
      const info = res?.data;
      setLastBackupResult(info);
      setFeedback({
        type: 'success',
        message:
          res?.message ||
          `Sao lưu dữ liệu thành công (${info?.file_name} • ${info?.size_formatted}).`,
      });
      if (backupModalOpen) {
        fetchBackupsList();
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Sao lưu cơ sở dữ liệu thất bại.',
      });
    } finally {
      setBackingUp(false);
    }
  };

  const handleOpenBackupHistory = () => {
    setBackupModalOpen(true);
    fetchBackupsList();
  };

  const handleDownloadBackup = async (fileName) => {
    setDownloadingFile(fileName);
    try {
      const blob = await baoCaoService.downloadBackup(fileName);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || `Không thể tải xuống tệp ${fileName}.`,
      });
    } finally {
      setDownloadingFile('');
    }
  };

  /* -------------------- Export Excel & Print -------------------- */

  const handleExportExcel = () => {
    const periodTag = `${tuNgay}_den_${denNgay}`;
    if (activeTab === 'revenue') {
      const items = productReport.items || [];
      downloadCsvFile(
        `bao_cao_doanh_thu_san_pham_${periodTag}.csv`,
        [
          'STT',
          'Mã HH',
          'Mã vạch',
          'Tên sản phẩm',
          'Loại hàng',
          'Khu vực kho',
          'ĐVT cơ sở',
          'SL bán lẻ',
          'SL bán sỉ',
          'Tổng SL (cơ sở)',
          'Doanh thu bán lẻ (đ)',
          'Doanh thu bán sỉ (đ)',
          'Tổng doanh thu (đ)',
          'Giá vốn ước tính (đ)',
          'Lợi nhuận ước tính (đ)',
          'Tỷ trọng (%)',
        ],
        items.map((item, idx) => [
          idx + 1,
          item.ma_hh,
          item.ma_vach,
          item.ten_hh,
          item.ten_loai,
          item.ten_khu_vuc,
          item.don_vi_co_so,
          item.so_luong_ban_le,
          item.so_luong_ban_si,
          item.tong_so_luong_co_so,
          item.doanh_thu_ban_le,
          item.doanh_thu_ban_si,
          item.tong_doanh_thu,
          item.gia_von_uoc_tinh,
          item.loi_nhuan_uoc_tinh,
          item.ty_trong_phan_tram,
        ])
      );
      return;
    }

    if (activeTab === 'inventory') {
      const items = inventoryReport.items || [];
      downloadCsvFile(
        `bao_cao_ton_kho_${toLocalIsoDate(new Date())}.csv`,
        [
          'STT',
          'Mã HH',
          'Mã vạch',
          'Tên sản phẩm',
          'Loại hàng',
          'Khu vực kho',
          'ĐVT cơ sở',
          'Số lượng tồn',
          'Tồn tối thiểu',
          'Giá nhập ĐV cơ sở (đ)',
          'Giá trị vốn tồn kho (đ)',
          'Trạng thái tồn',
        ],
        items.map((item, idx) => [
          idx + 1,
          item.ma_hh,
          item.ma_vach,
          item.ten_hh,
          item.ten_loai,
          item.ten_khu_vuc,
          item.don_vi_tinh,
          item.so_luong_ton,
          item.ton_toi_thieu,
          item.gia_nhap,
          item.tong_gia_tri_von,
          item.nhan_trang_thai,
        ])
      );
      return;
    }

    const items = debtReport.items || [];
    downloadCsvFile(
      `bao_cao_cong_no_khach_hang_${toLocalIsoDate(new Date())}.csv`,
      [
        'STT',
        'Mã KH',
        'Tên khách hàng',
        'Số điện thoại',
        'Địa chỉ',
        'Số khoản chưa tất toán',
        'Ngày phát sinh gần nhất',
        'Tổng nợ ban đầu (đ)',
        'Đã thanh toán (đ)',
        'Còn nợ (đ)',
      ],
      items.map((item, idx) => [
        idx + 1,
        item.ma_kh,
        item.ten_kh,
        item.so_dien_thoai,
        item.dia_chi,
        item.so_khoan_no_chua_tat_toan,
        formatDateTimeVi(item.ngay_phat_sinh_no_gan_nhat),
        item.tong_no_ban_dau,
        item.tong_da_tra,
        item.tong_no,
      ])
    );
  };

  const handlePrintReport = () => {
    const tq = revenueData?.tong_quan || {};
    if (activeTab === 'revenue') {
      const items = productReport.items || [];
      openPrintReport({
        title: 'BÁO CÁO DOANH THU TỔNG & CHI TIẾT THEO SẢN PHẨM',
        subtitle: `Kỳ báo cáo: ${formatDateVi(tuNgay)} → ${formatDateVi(denNgay)} (Nhóm theo ${kieuXem === 'THANG' ? 'Tháng' : 'Ngày'
          })`,
        summaryBlocks: [
          { label: 'Doanh thu thuần', value: formatCurrency(tq.doanh_thu_thuan) },
          { label: 'Bán lẻ + Bán sỉ', value: formatCurrency(tq.doanh_thu_gop) },
          { label: 'Hủy & Hoàn trả', value: formatCurrency(tq.tong_ton_that_va_hoan) },
          { label: 'Lợi nhuận ước tính', value: formatCurrency(tq.loi_nhuan_uoc_tinh) },
        ],
        headers: [
          { label: 'STT' },
          { label: 'Sản phẩm' },
          { label: 'Loại hàng' },
          { label: 'ĐVT' },
          { label: 'SL lẻ', align: 'right' },
          { label: 'SL sỉ', align: 'right' },
          { label: 'Tổng SL', align: 'right' },
          { label: 'Tổng doanh thu', align: 'right' },
          { label: 'LN ước tính', align: 'right' },
          { label: 'Tỷ trọng', align: 'right' },
        ],
        rows: items.map((it, i) => [
          i + 1,
          it.ten_hh,
          it.ten_loai,
          it.don_vi_co_so,
          formatQuantity(it.so_luong_ban_le),
          formatQuantity(it.so_luong_ban_si),
          formatQuantity(it.tong_so_luong_co_so),
          formatCurrency(it.tong_doanh_thu),
          formatCurrency(it.loi_nhuan_uoc_tinh),
          `${it.ty_trong_phan_tram}%`,
        ]),
      });
      return;
    }

    if (activeTab === 'inventory') {
      const items = inventoryReport.items || [];
      const invSum = inventoryReport.summary || {};
      openPrintReport({
        title: 'BÁO CÁO THỐNG KÊ HÀNG TỒN KHO & GIÁ TRỊ VỐN',
        subtitle: `Thời điểm lập: ${formatDateTimeVi(new Date().toISOString())}`,
        summaryBlocks: [
          { label: 'Mặt hàng đang bán', value: `${invSum.tong_mat_hang || 0} SP` },
          { label: 'Tổng SL tồn (cơ sở)', value: formatQuantity(invSum.tong_so_luong_ton) },
          { label: 'Tổng giá trị vốn tồn', value: formatCurrency(invSum.tong_gia_tri_von) },
          {
            label: 'Cảnh báo tồn',
            value: `${invSum.so_sap_het || 0} sắp hết / ${invSum.so_het_hang || 0} hết`,
          },
        ],
        headers: [
          { label: 'STT' },
          { label: 'Sản phẩm' },
          { label: 'Khu vực kho' },
          { label: 'ĐVT' },
          { label: 'Tồn kho', align: 'right' },
          { label: 'Giá nhập ĐV cơ sở', align: 'right' },
          { label: 'Giá trị vốn', align: 'right' },
          { label: 'Trạng thái' },
        ],
        rows: items.map((it, i) => [
          i + 1,
          it.ten_hh,
          it.ten_khu_vuc,
          it.don_vi_tinh,
          formatQuantity(it.so_luong_ton),
          formatCurrency(it.gia_nhap),
          formatCurrency(it.tong_gia_tri_von),
          it.nhan_trang_thai,
        ]),
      });
      return;
    }

    const items = debtReport.items || [];
    const debtSum = debtReport.summary || {};
    openPrintReport({
      title: 'BÁO CÁO CÔNG NỢ KHÁCH HÀNG PHẢI THU',
      subtitle: `Thời điểm lập: ${formatDateTimeVi(new Date().toISOString())}`,
      summaryBlocks: [
        { label: 'Tổng dư nợ phải thu', value: formatCurrency(debtSum.tong_du_no_phai_thu) },
        { label: 'Số khách đang nợ', value: `${debtSum.so_khach_dang_no || 0} khách` },
        {
          label: 'Khoản chưa tất toán',
          value: `${debtSum.tong_khoan_no_chua_tat_toan || 0} khoản`,
        },
        { label: 'Trạng thái', value: 'Đang theo dõi thu nợ' },
      ],
      headers: [
        { label: 'STT' },
        { label: 'Khách hàng' },
        { label: 'Số điện thoại' },
        { label: 'Địa chỉ' },
        { label: 'Khoản nợ', align: 'right' },
        { label: 'Ngày phát sinh gần nhất' },
        { label: 'Tổng nợ ban đầu', align: 'right' },
        { label: 'Đã trả', align: 'right' },
        { label: 'Còn nợ', align: 'right' },
      ],
      rows: items.map((it, i) => [
        i + 1,
        it.ten_kh,
        it.so_dien_thoai || '—',
        it.dia_chi || '—',
        it.so_khoan_no_chua_tat_toan,
        formatDateTimeVi(it.ngay_phat_sinh_no_gan_nhat),
        formatCurrency(it.tong_no_ban_dau),
        formatCurrency(it.tong_da_tra),
        formatCurrency(it.tong_no),
      ]),
    });
  };

  /* -------------------- Derived values -------------------- */

  const tq = revenueData?.tong_quan || {
    doanh_thu_ban_le: 0,
    doanh_thu_ban_si: 0,
    doanh_thu_gop: 0,
    tien_hoan_tra: 0,
    tien_thu_them_doi_hang: 0,
    doanh_thu_thuan: 0,
    gia_tri_xuat_huy: 0,
    tong_ton_that_va_hoan: 0,
    gia_von_uoc_tinh: 0,
    loi_nhuan_gop: 0,
    loi_nhuan_uoc_tinh: 0,
    so_hoa_don: 0,
    so_phieu_ban_si: 0,
    so_phieu_xuat_huy: 0,
    so_phieu_doi_tra: 0,
    tong_du_no_hien_tai: 0,
    so_khach_dang_no: 0,
  };

  const chartSeries = revenueData?.doanhThuTheoThoiGian || [];
  const maxChartVal = Math.max(
    ...chartSeries.map((item) => Math.max(item.doanh_thu_thuan, item.doanh_thu_gop)),
    0
  );
  const hasChartRevenue = maxChartVal > 0;

  const totalDebtDisplay =
    debtReport?.summary?.tong_du_no_phai_thu ?? tq.tong_du_no_hien_tai ?? 0;
  const totalDebtorCount =
    debtReport?.summary?.so_khach_dang_no ?? tq.so_khach_dang_no ?? 0;
  const totalOpenDebtItems = debtReport?.summary?.tong_khoan_no_chua_tat_toan ?? 0;

  const invSummary = inventoryReport?.summary || {};
  const prodSummary = productReport?.summary || {};
  const debtSummary = debtReport?.summary || {};

  return (
    <div className="space-y-6">
      {/* Header & Top Filter + Backup Actions */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <BarChart3 className="h-5 w-5" />
              </span>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                Báo cáo Thống kê &amp; Sao lưu Dữ liệu
              </h1>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Tổng hợp doanh thu bán lẻ/sỉ, lợi nhuận ước tính, tồn kho vốn, công nợ khách hàng và
              sao lưu an toàn dữ liệu cửa hàng.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRefreshAll}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${revenueLoading || productLoading ? 'animate-spin' : ''}`}
              />
              Làm mới
            </button>

            <button
              type="button"
              onClick={handleOpenBackupHistory}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              <History className="h-4 w-4 text-slate-500" />
              Lịch sử sao lưu
            </button>

            <button
              type="button"
              onClick={handleBackupDatabase}
              disabled={backingUp}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {backingUp ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <DatabaseBackup className="h-4 w-4" />
              )}
              {backingUp ? 'Đang sao lưu...' : 'Sao lưu dữ liệu (Backup)'}
            </button>
          </div>
        </div>

        {/* Date Filter Bar */}
        <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 uppercase">
              <Calendar className="h-3.5 w-3.5" />
              Chọn nhanh:
            </span>
            {[
              { key: 'TODAY', label: 'Hôm nay' },
              { key: '7_DAYS', label: '7 ngày qua' },
              { key: 'THIS_MONTH', label: 'Tháng này' },
              { key: 'LAST_MONTH', label: 'Tháng trước' },
            ].map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => handleSelectPreset(p.key)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${preset === p.key
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-slate-600" htmlFor="tu-ngay-input">
                Từ ngày
              </label>
              <input
                id="tu-ngay-input"
                type="date"
                value={tuNgay}
                onChange={(e) => {
                  setPreset('CUSTOM');
                  setTuNgay(e.target.value);
                }}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <span className="text-xs text-slate-400">→</span>

            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-slate-600" htmlFor="den-ngay-input">
                Đến ngày
              </label>
              <input
                id="den-ngay-input"
                type="date"
                value={denNgay}
                onChange={(e) => {
                  setPreset('CUSTOM');
                  setDenNgay(e.target.value);
                }}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setKieuXem('NGAY')}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${kieuXem === 'NGAY'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                Theo Ngày
              </button>
              <button
                type="button"
                onClick={() => setKieuXem('THANG')}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition ${kieuXem === 'THANG'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                Theo Tháng
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Feedback / Backup Result Banner */}
      {feedback.message && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${feedback.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.type === 'error' ? (
              <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
            ) : (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            )}
            <div>
              <p className="font-semibold">{feedback.message}</p>
              {feedback.type === 'success' && lastBackupResult && (
                <p className="mt-0.5 text-xs text-emerald-700">
                  Phương thức: <strong>{lastBackupResult.method_label}</strong> • Tên tệp:{' '}
                  <strong>{lastBackupResult.file_name}</strong> • Thời gian:{' '}
                  {formatDateTimeVi(lastBackupResult.created_at)}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {feedback.type === 'success' && lastBackupResult?.file_name && (
              <button
                type="button"
                onClick={() => handleDownloadBackup(lastBackupResult.file_name)}
                disabled={downloadingFile === lastBackupResult.file_name}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
              >
                <HardDriveDownload className="h-3.5 w-3.5" />
                Tải file sao lưu
              </button>
            )}
            <button
              type="button"
              onClick={() => setFeedback({ type: '', message: '' })}
              className="rounded-lg p-1 text-slate-500 hover:bg-black/5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* 4 KPI Summary Cards */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-start justify-between gap-3">
            <span className="text-sm font-medium text-slate-500">Doanh thu thuần</span>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <TrendingUp className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {revenueLoading ? '...' : formatCurrency(tq.doanh_thu_thuan)}
          </p>
          <p className="mt-1.5 text-xs text-slate-600">
            Lợi nhuận ước tính:{' '}
            <strong
              className={tq.loi_nhuan_uoc_tinh >= 0 ? 'text-emerald-700' : 'text-rose-600'}
            >
              {formatCurrency(tq.loi_nhuan_uoc_tinh)}
            </strong>{' '}
            • Giá vốn: {formatCurrency(tq.gia_von_uoc_tinh)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-start justify-between gap-3">
            <span className="text-sm font-medium text-slate-500">Doanh thu bán lẻ &amp; bán sỉ</span>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <BarChart3 className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {revenueLoading ? '...' : formatCurrency(tq.doanh_thu_gop)}
          </p>
          <p className="mt-1.5 text-xs text-slate-600">
            Bán lẻ: <strong>{formatCurrency(tq.doanh_thu_ban_le)}</strong> ({tq.so_hoa_don} HĐ) •
            Bán sỉ: <strong>{formatCurrency(tq.doanh_thu_ban_si)}</strong> ({tq.so_phieu_ban_si}{' '}
            phiếu)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-start justify-between gap-3">
            <span className="text-sm font-medium text-slate-500">
              Tổn thất hủy &amp; hoàn trả
            </span>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <TrendingDown className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {revenueLoading ? '...' : formatCurrency(tq.tong_ton_that_va_hoan)}
          </p>
          <p className="mt-1.5 text-xs text-slate-600">
            Xuất hủy HSD: <strong>{formatCurrency(tq.gia_tri_xuat_huy)}</strong> (
            {tq.so_phieu_xuat_huy} phiếu) • Hoàn trả:{' '}
            <strong>{formatCurrency(tq.tien_hoan_tra)}</strong> ({tq.so_phieu_doi_tra} lượt)
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('debt')}
          className="rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-rose-300 hover:bg-rose-50/20"
        >
          <div className="flex items-start justify-between gap-3">
            <span className="text-sm font-medium text-slate-500">Tổng dư nợ khách hàng</span>
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${totalDebtDisplay > 0
                  ? 'bg-rose-50 text-rose-600'
                  : 'bg-violet-50 text-violet-600'
                }`}
            >
              <CreditCard className="h-5 w-5" />
            </div>
          </div>
          <p
            className={`mt-3 text-2xl font-bold tracking-tight tabular-nums ${totalDebtDisplay > 0 ? 'text-rose-700' : 'text-slate-900'
              }`}
          >
            {debtLoading && revenueLoading ? '...' : formatCurrency(totalDebtDisplay)}
          </p>
          <p className="mt-1.5 text-xs text-slate-600">
            <strong>{totalDebtorCount}</strong> khách hàng đang nợ •{' '}
            <strong>{totalOpenDebtItems}</strong> khoản chưa tất toán
          </p>
        </button>
      </section>

      {/* Main Content Card: 3 Tabs + Export Excel / Print */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {/* Tab Bar & Export Buttons */}
        <div className="flex flex-col justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5 lg:flex-row lg:items-center">
          <div role="tablist" className="flex flex-wrap gap-2">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'revenue'}
              onClick={() => setActiveTab('revenue')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${activeTab === 'revenue'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
            >
              <BarChart3 className="h-4 w-4" />
              Doanh thu &amp; Sản phẩm
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'inventory'}
              onClick={() => setActiveTab('inventory')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${activeTab === 'inventory'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
            >
              <Boxes className="h-4 w-4" />
              Thống kê Hàng tồn kho
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'debt'}
              onClick={() => setActiveTab('debt')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${activeTab === 'debt'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
            >
              <Users className="h-4 w-4" />
              Thống kê Công nợ
              {totalDebtorCount > 0 && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${activeTab === 'debt'
                      ? 'bg-white/20 text-white'
                      : 'bg-rose-100 text-rose-700'
                    }`}
                >
                  {totalDebtorCount}
                </span>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Xuất Excel (CSV)
            </button>

            <button
              type="button"
              onClick={handlePrintReport}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              <Printer className="h-4 w-4" />
              In báo cáo
            </button>
          </div>
        </div>

        {/* ============================================================ */}
        {/* TAB 1: DOANH THU TỔNG & DOANH THU TỪNG SẢN PHẨM              */}
        {/* ============================================================ */}
        {activeTab === 'revenue' && (
          <div className="space-y-6 p-5">
            {/* Bar Chart */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/40 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Biểu đồ Doanh thu thuần theo {kieuXem === 'THANG' ? 'Tháng' : 'Ngày'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Từ {formatDateVi(tuNgay)} đến {formatDateVi(denNgay)} • Công thức: Doanh thu
                    thuần = Bán lẻ + Bán sỉ − Hoàn trả
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                    <span className="h-3 w-3 rounded-xs bg-emerald-500" />
                    Bán lẻ
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                    <span className="h-3 w-3 rounded-xs bg-blue-500" />
                    Bán sỉ
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                    <span className="h-3 w-3 rounded-xs bg-slate-900" />
                    Doanh thu thuần
                  </span>
                </div>
              </div>

              {revenueLoading ? (
                <div className="flex h-64 items-center justify-center text-sm text-slate-500">
                  <Loader2 className="mr-2 h-5 w-5 animate-spin text-emerald-600" />
                  Đang tổng hợp biểu đồ doanh thu...
                </div>
              ) : chartSeries.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-white py-12 text-center text-sm text-slate-500">
                  Không có dữ liệu trong khoảng thời gian đã chọn.
                </div>
              ) : (
                <div className="mt-5 overflow-x-auto pb-2">
                  <div
                    className="flex h-64 items-end gap-2.5 rounded-xl border border-slate-100 bg-white px-4 pt-9 pb-3"
                    style={{ minWidth: chartSeries.length > 14 ? `${chartSeries.length * 56}px` : '100%' }}
                  >
                    {chartSeries.map((pt) => {
                      const netVal = Math.max(0, pt.doanh_thu_thuan);
                      const heightPct = hasChartRevenue
                        ? Math.max(netVal > 0 ? 8 : 3, Math.round((netVal / maxChartVal) * 100))
                        : 4;
                      const retailRatio =
                        pt.doanh_thu_gop > 0
                          ? Math.round((pt.doanh_thu_ban_le / pt.doanh_thu_gop) * 100)
                          : 100;
                      const wholesaleRatio = 100 - retailRatio;

                      return (
                        <div
                          key={pt.key}
                          className="group relative flex h-full min-w-[42px] flex-1 flex-col items-center justify-end gap-1.5"
                          title={`${pt.fullLabel}\n• Doanh thu thuần: ${formatCurrency(
                            pt.doanh_thu_thuan
                          )}\n• Bán lẻ: ${formatCurrency(pt.doanh_thu_ban_le)} (${pt.so_hoa_don
                            } HĐ)\n• Bán sỉ: ${formatCurrency(pt.doanh_thu_ban_si)} (${pt.so_phieu_ban_si
                            } PX)\n• Hoàn trả: ${formatCurrency(
                              pt.tien_hoan_tra
                            )}\n• Tổn thất hủy: ${formatCurrency(
                              pt.gia_tri_xuat_huy
                            )}\n• Lợi nhuận ước tính: ${formatCurrency(pt.loi_nhuan_uoc_tinh)}`}
                        >
                          <span className="truncate text-[10px] font-semibold text-slate-600 tabular-nums">
                            {pt.doanh_thu_thuan > 0
                              ? pt.doanh_thu_thuan >= 1000000
                                ? `${(pt.doanh_thu_thuan / 1000000).toFixed(1)}tr`
                                : `${Math.round(pt.doanh_thu_thuan / 1000)}k`
                              : '0'}
                          </span>

                          <div className="flex w-full flex-1 items-end justify-center">
                            <div
                              style={{ height: `${heightPct}%` }}
                              className={`flex w-full max-w-11 flex-col overflow-hidden rounded-t-lg transition-all ${netVal > 0
                                  ? 'shadow-xs ring-1 ring-emerald-500/20 group-hover:brightness-95'
                                  : 'bg-slate-100'
                                }`}
                            >
                              {netVal > 0 && (
                                <>
                                  {wholesaleRatio > 0 && (
                                    <div
                                      style={{ height: `${wholesaleRatio}%` }}
                                      className="w-full bg-blue-500"
                                    />
                                  )}
                                  {retailRatio > 0 && (
                                    <div
                                      style={{ height: `${retailRatio}%` }}
                                      className="w-full bg-emerald-500"
                                    />
                                  )}
                                </>
                              )}
                            </div>
                          </div>

                          <span className="text-[11px] font-medium text-slate-600">{pt.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Financial breakdown strip */}
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                  <p className="text-[11px] font-medium text-slate-500">Doanh thu bán lẻ</p>
                  <p className="mt-0.5 text-sm font-bold text-emerald-700 tabular-nums">
                    {formatCurrency(tq.doanh_thu_ban_le)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                  <p className="text-[11px] font-medium text-slate-500">Doanh thu bán sỉ</p>
                  <p className="mt-0.5 text-sm font-bold text-blue-700 tabular-nums">
                    {formatCurrency(tq.doanh_thu_ban_si)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                  <p className="text-[11px] font-medium text-slate-500">Hoàn trả khách</p>
                  <p className="mt-0.5 text-sm font-bold text-amber-700 tabular-nums">
                    − {formatCurrency(tq.tien_hoan_tra)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                  <p className="text-[11px] font-medium text-slate-500">Lợi nhuận gộp</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                    {formatCurrency(tq.loi_nhuan_gop)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                  <p className="text-[11px] font-medium text-slate-500">
                    Lợi nhuận ròng (sau hủy HSD)
                  </p>
                  <p
                    className={`mt-0.5 text-sm font-bold tabular-nums ${tq.loi_nhuan_uoc_tinh >= 0 ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                  >
                    {formatCurrency(tq.loi_nhuan_uoc_tinh)}
                  </p>
                </div>
              </div>
            </div>

            {/* Product Revenue Table */}
            <div className="space-y-4">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Thống kê Doanh thu chi tiết theo từng Mặt sản phẩm
                  </h2>
                  <p className="text-xs text-slate-500">
                    Quy đổi số lượng về đơn vị cơ sở, tổng hợp cả bán lẻ (POS) &amp; xuất bán sỉ,
                    sắp xếp theo doanh thu giảm dần.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Tìm tên SP, mã vạch..."
                      className="w-56 rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  <select
                    value={productCategory}
                    onChange={(e) => setProductCategory(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-emerald-500 focus:outline-none"
                  >
                    <option value="">Tất cả loại hàng</option>
                    {categories.map((cat) => (
                      <option key={cat.ma_loai} value={cat.ma_loai}>
                        {cat.ten_loai}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full border-collapse text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                    <tr>
                      <th className="px-4 py-3 text-center">#</th>
                      <th className="px-4 py-3">Sản phẩm</th>
                      <th className="px-4 py-3">ĐVT cơ sở</th>
                      <th className="px-4 py-3 text-right">SL lẻ</th>
                      <th className="px-4 py-3 text-right">SL sỉ</th>
                      <th className="px-4 py-3 text-right">Tổng SL</th>
                      <th className="px-4 py-3 text-right">DT bán lẻ</th>
                      <th className="px-4 py-3 text-right">DT bán sỉ</th>
                      <th className="px-4 py-3 text-right">Tổng doanh thu</th>
                      <th className="px-4 py-3 text-right">LN ước tính</th>
                      <th className="px-4 py-3 text-right">Tỷ trọng</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {productLoading ? (
                      <tr>
                        <td colSpan={11} className="px-4 py-10 text-center text-sm text-slate-500">
                          <Loader2 className="mr-2 inline h-4 w-4 animate-spin text-emerald-600" />
                          Đang thống kê doanh thu sản phẩm...
                        </td>
                      </tr>
                    ) : (productReport.items || []).length === 0 ? (
                      <tr>
                        <td colSpan={11} className="px-4 py-10 text-center text-sm text-slate-500">
                          Chưa có sản phẩm nào phát sinh doanh thu trong khoảng thời gian này.
                        </td>
                      </tr>
                    ) : (
                      productReport.items.map((item, idx) => (
                        <tr key={item.ma_hh} className="hover:bg-slate-50/80">
                          <td className="px-4 py-3 text-center text-xs font-semibold text-slate-500">
                            {idx + 1}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">{item.ten_hh}</p>
                            <p className="text-xs text-slate-500">
                              {item.ten_loai}
                              {item.ma_vach ? ` • ${item.ma_vach}` : ''}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-slate-700">
                            {item.don_vi_co_so}
                          </td>
                          <td className="px-4 py-3 text-right text-xs text-slate-700 tabular-nums">
                            {formatQuantity(item.so_luong_ban_le)}
                          </td>
                          <td className="px-4 py-3 text-right text-xs text-slate-700 tabular-nums">
                            {formatQuantity(item.so_luong_ban_si)}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-slate-900 tabular-nums">
                            {formatQuantity(item.tong_so_luong_co_so)}
                          </td>
                          <td className="px-4 py-3 text-right text-xs text-slate-700 tabular-nums">
                            {formatCurrency(item.doanh_thu_ban_le)}
                          </td>
                          <td className="px-4 py-3 text-right text-xs text-blue-700 tabular-nums">
                            {formatCurrency(item.doanh_thu_ban_si)}
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-emerald-700 tabular-nums">
                            {formatCurrency(item.tong_doanh_thu)}
                          </td>
                          <td
                            className={`px-4 py-3 text-right text-xs font-semibold tabular-nums ${item.loi_nhuan_uoc_tinh >= 0 ? 'text-emerald-700' : 'text-rose-600'
                              }`}
                          >
                            {formatCurrency(item.loi_nhuan_uoc_tinh)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 tabular-nums">
                              {item.ty_trong_phan_tram}%
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {(productReport.items || []).length > 0 && (
                    <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">
                      <tr>
                        <td colSpan={5} className="px-4 py-3 text-xs uppercase text-slate-600">
                          Tổng cộng ({prodSummary.so_mat_hang_da_ban || 0} mặt hàng)
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {formatQuantity(prodSummary.tong_so_luong_co_so)}
                        </td>
                        <td className="px-4 py-3 text-right text-xs tabular-nums">
                          {formatCurrency(prodSummary.tong_doanh_thu_ban_le)}
                        </td>
                        <td className="px-4 py-3 text-right text-xs text-blue-700 tabular-nums">
                          {formatCurrency(prodSummary.tong_doanh_thu_ban_si)}
                        </td>
                        <td className="px-4 py-3 text-right text-emerald-700 tabular-nums">
                          {formatCurrency(prodSummary.tong_doanh_thu)}
                        </td>
                        <td className="px-4 py-3 text-right text-xs text-emerald-700 tabular-nums">
                          {formatCurrency(prodSummary.tong_loi_nhuan_uoc_tinh)}
                        </td>
                        <td className="px-4 py-3 text-right text-xs tabular-nums">100%</td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 2: THỐNG KÊ HÀNG TỒN KHO                                 */}
        {/* ============================================================ */}
        {activeTab === 'inventory' && (
          <div className="space-y-6 p-5">
            {/* Inventory Summary Cards */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <p className="text-xs font-medium text-slate-500">Tổng mặt hàng đang bán</p>
                <p className="mt-1 text-xl font-bold text-slate-900">
                  {invSummary.tong_mat_hang || 0} sản phẩm
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <p className="text-xs font-medium text-slate-500">Tổng số lượng tồn (cơ sở)</p>
                <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                  {formatQuantity(invSummary.tong_so_luong_ton)}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
                <p className="text-xs font-medium text-emerald-800">Tổng giá trị vốn tồn kho</p>
                <p className="mt-1 text-xl font-bold text-emerald-700 tabular-nums">
                  {formatCurrency(invSummary.tong_gia_tri_von)}
                </p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                <p className="text-xs font-medium text-amber-800">Tình trạng tồn kho</p>
                <p className="mt-1 text-sm font-bold text-amber-900">
                  {invSummary.so_binh_thuong || 0} bình thường • {invSummary.so_sap_het || 0} sắp
                  hết • {invSummary.so_het_hang || 0} hết hàng
                </p>
              </div>
            </div>

            {/* Breakdown by Warehouse */}
            {(inventoryReport.theo_khu_vuc || []).length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Warehouse className="h-4 w-4 text-emerald-600" />
                    Phân bổ Tồn kho &amp; Giá trị vốn theo Khu vực lưu trữ
                  </h3>
                  {invWarehouse && (
                    <button
                      type="button"
                      onClick={() => setInvWarehouse('')}
                      className="text-xs font-semibold text-emerald-700 hover:underline"
                    >
                      Xem tất cả khu vực
                    </button>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {inventoryReport.theo_khu_vuc.map((wh) => {
                    const isSelected = String(invWarehouse) === String(wh.ma_khu_vuc);
                    return (
                      <button
                        key={wh.ma_khu_vuc}
                        type="button"
                        onClick={() =>
                          setInvWarehouse(isSelected ? '' : String(wh.ma_khu_vuc))
                        }
                        className={`rounded-xl border p-3.5 text-left transition ${isSelected
                            ? 'border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-500'
                            : 'border-slate-200 bg-white hover:border-emerald-300'
                          }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-bold text-slate-800">
                            {wh.ten_khu_vuc}
                          </span>
                          <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                            {wh.so_mat_hang} SP
                          </span>
                        </div>
                        <p className="mt-2 text-sm font-bold text-emerald-700 tabular-nums">
                          {formatCurrency(wh.tong_gia_tri_von)}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          SL tồn: {formatQuantity(wh.tong_so_luong_ton)}
                          {wh.so_canh_bao > 0 ? ` • ${wh.so_canh_bao} cảnh báo` : ''}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Filters for Inventory Table */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={invSearch}
                    onChange={(e) => setInvSearch(e.target.value)}
                    placeholder="Tìm tên SP, mã vạch..."
                    className="w-56 rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs text-slate-800 focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <select
                  value={invWarehouse}
                  onChange={(e) => setInvWarehouse(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="">Tất cả khu vực kho</option>
                  {warehouses.map((w) => (
                    <option key={w.ma_khu_vuc} value={w.ma_khu_vuc}>
                      {w.ten_khu_vuc}
                    </option>
                  ))}
                </select>

                <select
                  value={invCategory}
                  onChange={(e) => setInvCategory(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="">Tất cả loại hàng</option>
                  {categories.map((cat) => (
                    <option key={cat.ma_loai} value={cat.ma_loai}>
                      {cat.ten_loai}
                    </option>
                  ))}
                </select>

                <select
                  value={invStatus}
                  onChange={(e) => setInvStatus(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="TAT_CA">Tất cả trạng thái</option>
                  <option value="BINH_THUONG">Bình thường</option>
                  <option value="SAP_HET">Sắp hết hàng</option>
                  <option value="HET_HANG">Hết hàng</option>
                </select>
              </div>

              <Link
                to="/inventory"
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
              >
                Quản lý chi tiết từng lô &amp; HSD
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {/* Inventory Table */}
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-3 text-center">#</th>
                    <th className="px-4 py-3">Sản phẩm</th>
                    <th className="px-4 py-3">Khu vực lưu trữ</th>
                    <th className="px-4 py-3">ĐVT</th>
                    <th className="px-4 py-3 text-right">Tồn kho</th>
                    <th className="px-4 py-3 text-right">Giá nhập (ĐV cơ sở)</th>
                    <th className="px-4 py-3 text-right">Giá trị vốn tồn</th>
                    <th className="px-4 py-3 text-center">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {inventoryLoading ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-500">
                        <Loader2 className="mr-2 inline h-4 w-4 animate-spin text-emerald-600" />
                        Đang tải thống kê tồn kho...
                      </td>
                    </tr>
                  ) : (inventoryReport.items || []).length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-500">
                        Không có sản phẩm nào phù hợp điều kiện lọc.
                      </td>
                    </tr>
                  ) : (
                    inventoryReport.items.map((item, idx) => (
                      <tr key={item.ma_hh} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3 text-center text-xs font-semibold text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{item.ten_hh}</p>
                          <p className="text-xs text-slate-500">
                            {item.ten_loai}
                            {item.ma_vach ? ` • ${item.ma_vach}` : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs font-medium text-slate-700">
                          {item.ten_khu_vuc}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">{item.don_vi_tinh}</td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          <span className="font-bold text-slate-900">
                            {formatQuantity(item.so_luong_ton)}
                          </span>
                          <span className="block text-[11px] text-slate-400">
                            Min: {formatQuantity(item.ton_toi_thieu)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right text-xs text-slate-700 tabular-nums">
                          {formatCurrency(item.gia_nhap)}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-emerald-700 tabular-nums">
                          {formatCurrency(item.tong_gia_tri_von)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <StockStatusBadge
                            status={item.trang_thai_ton}
                            label={item.nhan_trang_thai}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {(inventoryReport.items || []).length > 0 && (
                  <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">
                    <tr>
                      <td colSpan={4} className="px-4 py-3 text-xs uppercase text-slate-600">
                        Tổng cộng ({invSummary.tong_mat_hang || 0} mặt hàng)
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatQuantity(invSummary.tong_so_luong_ton)}
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-slate-400">—</td>
                      <td className="px-4 py-3 text-right text-emerald-700 tabular-nums">
                        {formatCurrency(invSummary.tong_gia_tri_von)}
                      </td>
                      <td className="px-4 py-3" />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* TAB 3: THỐNG KÊ CÔNG NỢ KHÁCH HÀNG                           */}
        {/* ============================================================ */}
        {activeTab === 'debt' && (
          <div className="space-y-6 p-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={debtSearch}
                    onChange={(e) => setDebtSearch(e.target.value)}
                    placeholder="Tìm tên khách hàng, SĐT, địa chỉ..."
                    className="w-72 rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs text-slate-800 focus:border-rose-500 focus:outline-none"
                  />
                </div>

                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-800">
                  Tổng dư nợ phải thu:{' '}
                  <strong className="text-sm text-rose-700">
                    {formatCurrency(debtSummary.tong_du_no_phai_thu)}
                  </strong>{' '}
                  ({debtSummary.so_khach_dang_no || 0} khách •{' '}
                  {debtSummary.tong_khoan_no_chua_tat_toan || 0} khoản)
                </div>
              </div>

              <Link
                to="/customers"
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-rose-700"
              >
                Đi tới Thu nợ &amp; Chi tiết
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-3 text-center">#</th>
                    <th className="px-4 py-3">Khách hàng</th>
                    <th className="px-4 py-3">Số điện thoại</th>
                    <th className="px-4 py-3">Địa chỉ</th>
                    <th className="px-4 py-3 text-center">Khoản chưa tất toán</th>
                    <th className="px-4 py-3">Ngày phát sinh gần nhất</th>
                    <th className="px-4 py-3 text-right">Tổng nợ ban đầu</th>
                    <th className="px-4 py-3 text-right">Đã trả</th>
                    <th className="px-4 py-3 text-right">Còn nợ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {debtLoading ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-10 text-center text-sm text-slate-500">
                        <Loader2 className="mr-2 inline h-4 w-4 animate-spin text-rose-600" />
                        Đang tải thống kê công nợ...
                      </td>
                    </tr>
                  ) : (debtReport.items || []).length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-10 text-center text-sm text-slate-500">
                        Không có khách hàng nào đang còn công nợ.
                      </td>
                    </tr>
                  ) : (
                    debtReport.items.map((item, idx) => (
                      <tr key={item.ma_kh} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3 text-center text-xs font-semibold text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{item.ten_kh}</p>
                          <p className="text-[11px] text-slate-400">Mã KH #{item.ma_kh}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {item.so_dien_thoai ? (
                            <span className="inline-flex items-center gap-1 font-medium">
                              <Phone className="h-3.5 w-3.5 text-slate-400" />
                              {item.so_dien_thoai}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {item.dia_chi ? (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              {item.dia_chi}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                            {item.so_khoan_no_chua_tat_toan} khoản
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {formatDateTimeVi(item.ngay_phat_sinh_no_gan_nhat)}
                        </td>
                        <td className="px-4 py-3 text-right text-xs text-slate-700 tabular-nums">
                          {formatCurrency(item.tong_no_ban_dau)}
                        </td>
                        <td className="px-4 py-3 text-right text-xs text-emerald-700 tabular-nums">
                          {formatCurrency(item.tong_da_tra)}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-rose-700 tabular-nums">
                          {formatCurrency(item.tong_no)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {(debtReport.items || []).length > 0 && (
                  <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900">
                    <tr>
                      <td colSpan={4} className="px-4 py-3 text-xs uppercase text-slate-600">
                        Tổng cộng ({debtSummary.so_khach_dang_no || 0} khách đang nợ)
                      </td>
                      <td className="px-4 py-3 text-center text-xs">
                        {debtSummary.tong_khoan_no_chua_tat_toan || 0} khoản
                      </td>
                      <td className="px-4 py-3" />
                      <td className="px-4 py-3 text-right text-xs tabular-nums">
                        {formatCurrency(
                          (debtReport.items || []).reduce((s, r) => s + r.tong_no_ban_dau, 0)
                        )}
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-emerald-700 tabular-nums">
                        {formatCurrency(
                          (debtReport.items || []).reduce((s, r) => s + r.tong_da_tra, 0)
                        )}
                      </td>
                      <td className="px-4 py-3 text-right text-rose-700 tabular-nums">
                        {formatCurrency(debtSummary.tong_du_no_phai_thu)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Modal Lịch sử Sao lưu */}
      <BackupHistoryModal
        open={backupModalOpen}
        loading={backupsLoading}
        backups={backupsList}
        downloadingFile={downloadingFile}
        creatingBackup={backingUp}
        onClose={() => setBackupModalOpen(false)}
        onRefresh={fetchBackupsList}
        onDownload={handleDownloadBackup}
        onCreateBackup={handleBackupDatabase}
      />
    </div>
  );
}
