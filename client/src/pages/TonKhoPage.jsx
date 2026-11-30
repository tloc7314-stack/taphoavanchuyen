import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Layers,
  MapPin,
  Package,
  Pencil,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Warehouse,
  X,
} from 'lucide-react';
import { khuVucKhoService, loaiHangService, tonKhoService } from '../services/api';

function formatCurrency(value) {
  return `${Number(value || 0).toLocaleString('vi-VN')} đ`;
}

function formatQuantity(value) {
  const num = Number(value || 0);
  if (Number.isInteger(num)) return num.toLocaleString('vi-VN');
  return Number(num.toFixed(2)).toLocaleString('vi-VN');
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

function StockStatusBadge({ status }) {
  if (status === 'HET_HANG') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">
        <AlertCircle className="h-3.5 w-3.5" />
        Hết hàng
      </span>
    );
  }
  if (status === 'SAP_HET') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
        <AlertTriangle className="h-3.5 w-3.5" />
        Sắp hết
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
      <ShieldCheck className="h-3.5 w-3.5" />
      An toàn
    </span>
  );
}

function ExpiryBadge({ status, days }) {
  if (status === 'KHONG_HSD' || days === null || days === undefined) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
        Không HSD
      </span>
    );
  }

  if (status === 'DA_HET_HAN') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">
        <AlertCircle className="h-3.5 w-3.5" />
        Quá hạn {Math.abs(days)} ngày
      </span>
    );
  }

  if (status === 'SAP_HET_HAN') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
        <Clock className="h-3.5 w-3.5" />
        {days === 0 ? 'Hết hạn hôm nay' : `Còn ${days} ngày`}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
      <CheckCircle2 className="h-3.5 w-3.5" />
      Còn {days} ngày
    </span>
  );
}

export default function TonKhoPage() {
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('products'); // 'products' | 'batches'
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  // Thống kê tổng quan & danh mục lọc
  const [stats, setStats] = useState({
    tong_mat_hang: 0,
    tong_gia_tri_ton: 0,
    so_mat_hang_canh_bao_ton: 0,
    so_mat_hang_sap_het: 0,
    so_mat_hang_het_hang: 0,
    tong_lo_con_hang: 0,
    so_lo_canh_bao_hsd: 0,
    so_lo_da_het_han: 0,
    so_lo_sap_het_han: 0,
  });
  const [warehouses, setWarehouses] = useState([]);
  const [categories, setCategories] = useState([]);

  // Tab 1: Tồn kho sản phẩm
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productFilters, setProductFilters] = useState({
    search: '',
    ma_khu_vuc: '',
    ma_loai: '',
    trang_thai_ton: 'TAT_CA',
  });

  // Inline edit mức tồn tối thiểu
  const [editingMinId, setEditingMinId] = useState(null);
  const [editingMinValue, setEditingMinValue] = useState('');
  const [savingMinId, setSavingMinId] = useState(null);

  // Tab 2: Lô hàng & Hạn sử dụng
  const [batches, setBatches] = useState([]);
  const [batchesLoading, setBatchesLoading] = useState(false);
  const [batchFilters, setBatchFilters] = useState({
    search: '',
    ma_khu_vuc: '',
    ma_loai: '',
    tinh_trang_hsd: 'TAT_CA',
  });
  const [selectedBatchIds, setSelectedBatchIds] = useState([]);
  const [disposalPreviewBatches, setDisposalPreviewBatches] = useState(null);

  const showFeedback = (type, message) => {
    setFeedback({ type, message });
  };

  const fetchStatsAndRefs = useCallback(async () => {
    try {
      const [statsRes, khoRes, loaiRes] = await Promise.all([
        tonKhoService.getThongKe(),
        khuVucKhoService.getAll(),
        loaiHangService.getAll(),
      ]);
      if (statsRes?.data) setStats(statsRes.data);
      setWarehouses(khoRes?.data || []);
      setCategories(loaiRes?.data || []);
    } catch (err) {
      showFeedback(
        'error',
        err?.response?.data?.message || 'Không thể tải dữ liệu thống kê tồn kho.'
      );
    }
  }, []);

  const fetchProducts = useCallback(async () => {
    setProductsLoading(true);
    try {
      const params = {};
      if (productFilters.search.trim()) params.search = productFilters.search.trim();
      if (productFilters.ma_khu_vuc) params.ma_khu_vuc = productFilters.ma_khu_vuc;
      if (productFilters.ma_loai) params.ma_loai = productFilters.ma_loai;
      if (productFilters.trang_thai_ton && productFilters.trang_thai_ton !== 'TAT_CA') {
        params.trang_thai_ton = productFilters.trang_thai_ton;
      }
      const res = await tonKhoService.getSanPhamTonKho(params);
      setProducts(res?.data || []);
    } catch (err) {
      showFeedback(
        'error',
        err?.response?.data?.message || 'Không thể tải danh sách tồn kho sản phẩm.'
      );
    } finally {
      setProductsLoading(false);
    }
  }, [productFilters]);

  const fetchBatches = useCallback(async () => {
    setBatchesLoading(true);
    try {
      const params = {};
      if (batchFilters.search.trim()) params.search = batchFilters.search.trim();
      if (batchFilters.ma_khu_vuc) params.ma_khu_vuc = batchFilters.ma_khu_vuc;
      if (batchFilters.ma_loai) params.ma_loai = batchFilters.ma_loai;
      if (batchFilters.tinh_trang_hsd && batchFilters.tinh_trang_hsd !== 'TAT_CA') {
        params.tinh_trang_hsd = batchFilters.tinh_trang_hsd;
      }
      const res = await tonKhoService.getLoHang(params);
      const nextBatches = res?.data || [];
      setBatches(nextBatches);
      setSelectedBatchIds((prev) =>
        prev.filter((id) => nextBatches.some((b) => b.ma_ctpn === id))
      );
    } catch (err) {
      showFeedback(
        'error',
        err?.response?.data?.message || 'Không thể tải danh sách lô hàng & hạn sử dụng.'
      );
    } finally {
      setBatchesLoading(false);
    }
  }, [batchFilters]);

  useEffect(() => {
    fetchStatsAndRefs();
  }, [fetchStatsAndRefs]);

  useEffect(() => {
    if (activeTab === 'products') {
      fetchProducts();
    }
  }, [activeTab, fetchProducts]);

  useEffect(() => {
    if (activeTab === 'batches') {
      fetchBatches();
    }
  }, [activeTab, fetchBatches]);

  const handleRefreshAll = async () => {
    await fetchStatsAndRefs();
    if (activeTab === 'products') {
      await fetchProducts();
    } else {
      await fetchBatches();
    }
  };

  const handleStartEditMin = (item) => {
    setEditingMinId(item.ma_hh);
    setEditingMinValue(String(item.ton_toi_thieu ?? 0));
  };

  const handleCancelEditMin = () => {
    setEditingMinId(null);
    setEditingMinValue('');
  };

  const handleSaveMinStock = async (item) => {
    const parsed = Number(editingMinValue);
    if (!Number.isFinite(parsed) || parsed < 0) {
      showFeedback('error', 'Mức tồn tối thiểu phải là số không âm.');
      return;
    }

    setSavingMinId(item.ma_hh);
    try {
      const res = await tonKhoService.updateTonToiThieu(item.ma_hh, parsed);
      showFeedback('success', res?.message || 'Đã cập nhật mức tồn tối thiểu.');
      setEditingMinId(null);
      setEditingMinValue('');
      await Promise.all([fetchProducts(), fetchStatsAndRefs()]);
    } catch (err) {
      showFeedback(
        'error',
        err?.response?.data?.message || 'Không thể cập nhật mức tồn tối thiểu.'
      );
    } finally {
      setSavingMinId(null);
    }
  };

  const handleQuickFilterLowStock = () => {
    setActiveTab('products');
    setProductFilters((prev) => ({
      ...prev,
      trang_thai_ton: 'CANH_BAO',
    }));
  };

  const handleQuickFilterExpiryAlert = () => {
    setActiveTab('batches');
    setBatchFilters((prev) => ({
      ...prev,
      tinh_trang_hsd: 'CANH_BAO',
    }));
  };

  const allDisplayedSelected =
    batches.length > 0 && batches.every((b) => selectedBatchIds.includes(b.ma_ctpn));

  const handleToggleSelectAllBatches = () => {
    if (allDisplayedSelected) {
      setSelectedBatchIds([]);
    } else {
      setSelectedBatchIds(batches.map((b) => b.ma_ctpn));
    }
  };

  const handleToggleBatch = (maCtpn) => {
    setSelectedBatchIds((prev) =>
      prev.includes(maCtpn) ? prev.filter((id) => id !== maCtpn) : [...prev, maCtpn]
    );
  };

  const handleSelectExpiredBatches = () => {
    const expiredIds = batches
      .filter((b) => b.tinh_trang_hsd === 'DA_HET_HAN')
      .map((b) => b.ma_ctpn);
    setSelectedBatchIds(expiredIds);
  };

  const openDisposalPreviewModal = (batchList) => {
    if (!batchList || batchList.length === 0) return;
    setDisposalPreviewBatches(batchList);
  };

  const handleRemoveFromDisposalPreview = (maCtpn) => {
    setDisposalPreviewBatches((prev) => {
      if (!prev) return null;
      const next = prev.filter((b) => b.ma_ctpn !== maCtpn);
      return next.length > 0 ? next : null;
    });
    setSelectedBatchIds((prev) => prev.filter((id) => id !== maCtpn));
  };

  const handleConfirmMoveToExports = () => {
    if (!disposalPreviewBatches || disposalPreviewBatches.length === 0) return;
    const batchesToExport = disposalPreviewBatches;
    setDisposalPreviewBatches(null);
    navigate('/exports', {
      state: {
        loai_xuat: 'XUAT_HUY_HET_HAN',
        autoPreview: false,
        selectedBatches: batchesToExport.map((b) => ({
          ma_ctpn: b.ma_ctpn,
          ma_pn: b.ma_pn,
          ma_hh: b.ma_hh,
          ten_hh: b.ten_hh,
          ma_vach: b.ma_vach || '',
          ten_dv: b.don_vi_co_so || b.ten_dv_nhap || 'Đơn vị',
          ma_dv: b.ma_dv_co_so || b.ma_dv_nhap || '',
          he_so_quy_doi: 1,
          so_luong_con_lai: b.so_luong_con_lai,
          gia_nhap: b.gia_nhap_co_so ?? b.gia_nhap ?? 0,
          han_su_dung: b.han_su_dung || null,
          ten_khu_vuc: b.ten_khu_vuc || '',
        })),
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <Boxes className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Quản lý Tồn kho &amp; Cảnh báo
            </h1>
            <p className="text-sm text-slate-500">
              Giám sát định mức tồn kho tối thiểu và theo dõi hạn sử dụng từng lô theo chuẩn FEFO.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleRefreshAll}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50"
        >
          <RefreshCw className="h-4 w-4" />
          Làm mới dữ liệu
        </button>
      </div>

      {/* Feedback Banner */}
      {feedback.message && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'error'
              ? 'border-red-200 bg-red-50 text-red-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback({ type: '', message: '' })}
            className="rounded-lg p-1 hover:bg-black/5"
            aria-label="Đóng thông báo"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 4 Thẻ thống kê tổng quan */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Tổng mặt hàng */}
        <button
          type="button"
          onClick={() => {
            setActiveTab('products');
            setProductFilters((prev) => ({ ...prev, trang_thai_ton: 'TAT_CA' }));
          }}
          className="group flex items-start justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-emerald-300 hover:shadow"
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Tổng mặt hàng
            </p>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {stats.tong_mat_hang.toLocaleString('vi-VN')}
            </p>
            <p className="mt-1 text-xs text-slate-500">Đang kinh doanh tại cửa hàng</p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600 transition group-hover:bg-blue-100">
            <Package className="h-5 w-5" />
          </div>
        </button>

        {/* Card 2: Tổng giá trị vốn tồn kho */}
        <div className="flex items-start justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Tổng giá trị vốn tồn kho
            </p>
            <p className="mt-2 text-2xl font-bold text-emerald-700">
              {formatCurrency(stats.tong_gia_tri_ton)}
            </p>
            <p className="mt-1 text-xs text-slate-500">Tính theo tồn kho × giá nhập</p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <Layers className="h-5 w-5" />
          </div>
        </div>

        {/* Card 3: Cảnh báo Sắp hết / Hết hàng */}
        <button
          type="button"
          onClick={handleQuickFilterLowStock}
          className={`group flex items-start justify-between rounded-2xl border p-5 text-left shadow-sm transition hover:shadow ${
            stats.so_mat_hang_canh_bao_ton > 0
              ? 'border-amber-200 bg-amber-50/60 hover:border-amber-400'
              : 'border-slate-200 bg-white hover:border-emerald-300'
          }`}
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
              Sắp hết / Hết hàng
            </p>
            <p className="mt-2 text-2xl font-bold text-amber-900">
              {stats.so_mat_hang_canh_bao_ton.toLocaleString('vi-VN')}
            </p>
            <p className="mt-1 text-xs text-amber-700">
              {stats.so_mat_hang_het_hang} hết hàng · {stats.so_mat_hang_sap_het} sắp hết (Bấm để lọc)
            </p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <AlertTriangle className="h-5 w-5" />
          </div>
        </button>

        {/* Card 4: Cảnh báo Lô sắp hết hạn / Đã hết hạn */}
        <button
          type="button"
          onClick={handleQuickFilterExpiryAlert}
          className={`group flex items-start justify-between rounded-2xl border p-5 text-left shadow-sm transition hover:shadow ${
            stats.so_lo_canh_bao_hsd > 0
              ? 'border-red-200 bg-red-50/60 hover:border-red-400'
              : 'border-slate-200 bg-white hover:border-emerald-300'
          }`}
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-red-700">
              Lô hết hạn / Sắp hết hạn
            </p>
            <p className="mt-2 text-2xl font-bold text-red-800">
              {stats.so_lo_canh_bao_hsd.toLocaleString('vi-VN')}
            </p>
            <p className="mt-1 text-xs text-red-700">
              {stats.so_lo_da_het_han} đã hết hạn · {stats.so_lo_sap_het_han} còn ≤30 ngày (Xem lô)
            </p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-100 text-red-600">
            <ShieldAlert className="h-5 w-5" />
          </div>
        </button>
      </div>

      {/* Tabs Navigation */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 pt-3">
          <button
            type="button"
            onClick={() => setActiveTab('products')}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition ${
              activeTab === 'products'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Boxes className="h-4 w-4" />
            Tồn kho &amp; Mức tối thiểu
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
              {products.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('batches')}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition ${
              activeTab === 'batches'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <CalendarClock className="h-4 w-4" />
            Theo dõi Lô hàng &amp; Hạn sử dụng (FEFO)
            {stats.so_lo_canh_bao_hsd > 0 && (
              <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">
                {stats.so_lo_canh_bao_hsd} cảnh báo
              </span>
            )}
          </button>
        </div>

        {/* ==================== TAB 1: TỒN KHO & MỨC TỐI THIỂU ==================== */}
        {activeTab === 'products' && (
          <div className="p-5 space-y-4">
            {/* Bộ lọc Tab 1 */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="relative md:col-span-4">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={productFilters.search}
                  onChange={(e) =>
                    setProductFilters((prev) => ({ ...prev, search: e.target.value }))
                  }
                  placeholder="Tìm theo tên sản phẩm hoặc mã vạch..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="md:col-span-3">
                <select
                  value={productFilters.ma_khu_vuc}
                  onChange={(e) =>
                    setProductFilters((prev) => ({ ...prev, ma_khu_vuc: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-700 focus:border-emerald-500 focus:bg-white focus:outline-none"
                >
                  <option value="">Tất cả khu vực kho</option>
                  {warehouses.map((kv) => (
                    <option key={kv.ma_khu_vuc} value={kv.ma_khu_vuc}>
                      {kv.ten_khu_vuc}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <select
                  value={productFilters.ma_loai}
                  onChange={(e) =>
                    setProductFilters((prev) => ({ ...prev, ma_loai: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-700 focus:border-emerald-500 focus:bg-white focus:outline-none"
                >
                  <option value="">Tất cả loại hàng</option>
                  {categories.map((lh) => (
                    <option key={lh.ma_loai} value={lh.ma_loai}>
                      {lh.ten_loai}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <select
                  value={productFilters.trang_thai_ton}
                  onChange={(e) =>
                    setProductFilters((prev) => ({ ...prev, trang_thai_ton: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-700 focus:border-emerald-500 focus:bg-white focus:outline-none"
                >
                  <option value="TAT_CA">Tất cả tình trạng tồn</option>
                  <option value="CANH_BAO">Cảnh báo (Sắp hết &amp; Hết hàng)</option>
                  <option value="SAP_HET">Sắp hết hàng</option>
                  <option value="HET_HANG">Hết hàng</option>
                  <option value="BINH_THUONG">An toàn (Đủ tồn)</option>
                </select>
              </div>
            </div>

            {/* Bảng Tồn kho sản phẩm */}
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Sản phẩm</th>
                    <th className="px-4 py-3">Khu vực kho</th>
                    <th className="px-4 py-3 text-right">Tồn hiện tại</th>
                    <th className="px-4 py-3 text-center">Mức tồn tối thiểu</th>
                    <th className="px-4 py-3">HSD gần nhất</th>
                    <th className="px-4 py-3 text-center">Tình trạng</th>
                    <th className="px-4 py-3 text-right">Hành động</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {productsLoading ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-12 text-center text-slate-500">
                        <div className="inline-flex items-center gap-2">
                          <div className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
                          <span>Đang tải dữ liệu tồn kho...</span>
                        </div>
                      </td>
                    </tr>
                  ) : products.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-12 text-center text-slate-500">
                        Không có sản phẩm nào phù hợp với điều kiện lọc.
                      </td>
                    </tr>
                  ) : (
                    products.map((item) => {
                      const isLowOrEmpty =
                        item.trang_thai_ton === 'SAP_HET' || item.trang_thai_ton === 'HET_HANG';
                      const isEditing = editingMinId === item.ma_hh;
                      const largestConvUnit =
                        item.don_vi_quy_doi && item.don_vi_quy_doi.length > 0
                          ? item.don_vi_quy_doi[item.don_vi_quy_doi.length - 1]
                          : null;

                      return (
                        <tr
                          key={item.ma_hh}
                          className={`transition hover:bg-slate-50/80 ${
                            item.trang_thai_ton === 'HET_HANG'
                              ? 'bg-red-50/30'
                              : item.trang_thai_ton === 'SAP_HET'
                                ? 'bg-amber-50/30'
                                : ''
                          }`}
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              {item.hinh_anh ? (
                                <img
                                  src={item.hinh_anh}
                                  alt={item.ten_hh}
                                  className="h-10 w-10 shrink-0 rounded-lg border border-slate-200 object-cover"
                                />
                              ) : (
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-400">
                                  <Package className="h-5 w-5" />
                                </div>
                              )}
                              <div>
                                <p className="font-semibold text-slate-900">{item.ten_hh}</p>
                                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                  <span>{item.ten_loai}</span>
                                  {item.ma_vach && (
                                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                                      {item.ma_vach}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-3">
                            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                              <MapPin className="h-3.5 w-3.5 text-slate-500" />
                              {item.ten_khu_vuc}
                            </span>
                          </td>

                          <td className="px-4 py-3 text-right">
                            <p
                              className={`text-sm font-bold ${
                                item.trang_thai_ton === 'HET_HANG'
                                  ? 'text-red-600'
                                  : item.trang_thai_ton === 'SAP_HET'
                                    ? 'text-amber-700'
                                    : 'text-slate-900'
                              }`}
                            >
                              {formatQuantity(item.so_luong_ton)} {item.don_vi_co_so}
                            </p>
                            {largestConvUnit && largestConvUnit.he_so_quy_doi > 1 && (
                              <p className="text-xs text-slate-500">
                                ≈{' '}
                                {formatQuantity(
                                  item.so_luong_ton / largestConvUnit.he_so_quy_doi
                                )}{' '}
                                {largestConvUnit.ten_dv}
                              </p>
                            )}
                          </td>

                          <td className="px-4 py-3 text-center">
                            {isEditing ? (
                              <div className="inline-flex items-center gap-1">
                                <input
                                  type="number"
                                  min="0"
                                  step="1"
                                  value={editingMinValue}
                                  onChange={(e) => setEditingMinValue(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleSaveMinStock(item);
                                    if (e.key === 'Escape') handleCancelEditMin();
                                  }}
                                  className="w-20 rounded-lg border border-emerald-400 px-2 py-1 text-center text-sm font-semibold text-slate-900 focus:outline-none"
                                  autoFocus
                                />
                                <button
                                  type="button"
                                  disabled={savingMinId === item.ma_hh}
                                  onClick={() => handleSaveMinStock(item)}
                                  className="rounded-lg bg-emerald-600 p-1.5 text-white hover:bg-emerald-700 disabled:opacity-50"
                                  title="Lưu mức tồn tối thiểu"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={handleCancelEditMin}
                                  className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-100"
                                  title="Hủy"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleStartEditMin(item)}
                                className="group inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
                                title="Bấm để chỉnh sửa nhanh mức tồn tối thiểu"
                              >
                                <span>
                                  {formatQuantity(item.ton_toi_thieu)} {item.don_vi_co_so}
                                </span>
                                <Pencil className="h-3 w-3 text-slate-400 group-hover:text-emerald-600" />
                              </button>
                            )}
                          </td>

                          <td className="px-4 py-3">
                            {item.han_su_dung_gan_nhat ? (
                              <div className="space-y-1">
                                <p className="text-xs font-medium text-slate-700">
                                  {formatDateOnly(item.han_su_dung_gan_nhat)}
                                </p>
                                <ExpiryBadge
                                  status={item.tinh_trang_hsd_gan_nhat}
                                  days={item.so_ngay_con_lai_gan_nhat}
                                />
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">
                                {item.co_han_su_dung ? 'Chưa có lô còn tồn' : 'Không HSD'}
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-3 text-center">
                            <StockStatusBadge status={item.trang_thai_ton} />
                          </td>

                          <td className="px-4 py-3 text-right">
                            {isLowOrEmpty ? (
                              <button
                                type="button"
                                onClick={() =>
                                  navigate('/imports', {
                                    state: { suggestedProductId: item.ma_hh },
                                  })
                                }
                                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700"
                              >
                                <ArrowDownToLine className="h-3.5 w-3.5" />
                                Nhập thêm
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  navigate('/imports', {
                                    state: { suggestedProductId: item.ma_hh },
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
                              >
                                <ArrowDownToLine className="h-3.5 w-3.5" />
                                Nhập kho
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ==================== TAB 2: THEO DÕI LÔ HÀNG & HSD (FEFO) ==================== */}
        {activeTab === 'batches' && (
          <div className="p-5 space-y-4">
            {/* Bộ lọc Tab 2 */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="relative md:col-span-4">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={batchFilters.search}
                  onChange={(e) =>
                    setBatchFilters((prev) => ({ ...prev, search: e.target.value }))
                  }
                  placeholder="Tìm sản phẩm, mã vạch, #phiếu nhập, NCC..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="md:col-span-3">
                <select
                  value={batchFilters.ma_khu_vuc}
                  onChange={(e) =>
                    setBatchFilters((prev) => ({ ...prev, ma_khu_vuc: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-700 focus:border-emerald-500 focus:bg-white focus:outline-none"
                >
                  <option value="">Tất cả khu vực kho</option>
                  {warehouses.map((kv) => (
                    <option key={kv.ma_khu_vuc} value={kv.ma_khu_vuc}>
                      {kv.ten_khu_vuc}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <select
                  value={batchFilters.ma_loai}
                  onChange={(e) =>
                    setBatchFilters((prev) => ({ ...prev, ma_loai: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-700 focus:border-emerald-500 focus:bg-white focus:outline-none"
                >
                  <option value="">Tất cả loại hàng</option>
                  {categories.map((lh) => (
                    <option key={lh.ma_loai} value={lh.ma_loai}>
                      {lh.ten_loai}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <select
                  value={batchFilters.tinh_trang_hsd}
                  onChange={(e) =>
                    setBatchFilters((prev) => ({ ...prev, tinh_trang_hsd: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-700 focus:border-emerald-500 focus:bg-white focus:outline-none"
                >
                  <option value="TAT_CA">Tất cả hạn sử dụng</option>
                  <option value="CANH_BAO">Cần xử lý (Hết hạn &amp; ≤30 ngày)</option>
                  <option value="DA_HET_HAN">Đã hết hạn</option>
                  <option value="SAP_HET_HAN">Sắp hết hạn (0–30 ngày)</option>
                  <option value="CON_HAN">Còn hạn dài (&gt;30 ngày)</option>
                  <option value="KHONG_HSD">Không hạn sử dụng</option>
                </select>
              </div>
            </div>

            {/* Thanh hành động khi tích chọn lô hàng */}
            {selectedBatchIds.length > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
                <div className="flex items-center gap-2.5 text-sm text-red-900">
                  <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-red-600 px-2 text-xs font-bold text-white">
                    {selectedBatchIds.length}
                  </span>
                  <span className="font-semibold">
                    Đã chọn {selectedBatchIds.length} lô hàng để xử lý xuất hủy
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedBatchIds([])}
                    className="ml-1 text-xs font-medium text-red-700 underline hover:text-red-900"
                  >
                    Bỏ chọn
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    openDisposalPreviewModal(
                      batches.filter((b) => selectedBatchIds.includes(b.ma_ctpn))
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700"
                >
                  <ArrowUpFromLine className="h-4 w-4" />
                  Xuất hủy đồng loạt ({selectedBatchIds.length} lô)
                </button>
              </div>
            ) : (
              batches.some((b) => b.tinh_trang_hsd === 'DA_HET_HAN') && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
                  <span>
                    Tích chọn các lô hàng bên dưới để xuất hủy nhiều lô cùng lúc.
                  </span>
                  <button
                    type="button"
                    onClick={handleSelectExpiredBatches}
                    className="font-semibold text-red-600 hover:text-red-700 hover:underline"
                  >
                    Chọn nhanh tất cả lô đã hết hạn (
                    {batches.filter((b) => b.tinh_trang_hsd === 'DA_HET_HAN').length})
                  </button>
                </div>
              )
            )}

            {/* Bảng chi tiết Lô hàng */}
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="w-10 px-3 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={allDisplayedSelected}
                        onChange={handleToggleSelectAllBatches}
                        disabled={batches.length === 0}
                        title="Chọn tất cả các lô đang hiển thị"
                        className="h-4 w-4 cursor-pointer rounded border-slate-300 text-red-600 focus:ring-red-500"
                      />
                    </th>
                    <th className="px-4 py-3">Phiếu nhập</th>
                    <th className="px-4 py-3">Nhà cung cấp</th>
                    <th className="px-4 py-3">Sản phẩm</th>
                    <th className="px-4 py-3">Khu vực</th>
                    <th className="px-4 py-3">Hạn sử dụng</th>
                    <th className="px-4 py-3">Trạng thái HSD</th>
                    <th className="px-4 py-3 text-right">Còn lại trong lô</th>
                    <th className="px-4 py-3 text-right">Hành động</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {batchesLoading ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-12 text-center text-slate-500">
                        <div className="inline-flex items-center gap-2">
                          <div className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
                          <span>Đang tải danh sách lô hàng...</span>
                        </div>
                      </td>
                    </tr>
                  ) : batches.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-12 text-center text-slate-500">
                        Không có lô hàng nào phù hợp với điều kiện lọc.
                      </td>
                    </tr>
                  ) : (
                    batches.map((batch) => {
                      const isExpired = batch.tinh_trang_hsd === 'DA_HET_HAN';
                      const isNearExpiry = batch.tinh_trang_hsd === 'SAP_HET_HAN';
                      const isChecked = selectedBatchIds.includes(batch.ma_ctpn);

                      return (
                        <tr
                          key={batch.ma_ctpn}
                          className={`transition hover:bg-slate-50/80 ${
                            isChecked
                              ? 'bg-red-50/70'
                              : isExpired
                                ? 'bg-red-50/40'
                                : isNearExpiry
                                  ? 'bg-amber-50/30'
                                  : ''
                          }`}
                        >
                          <td className="px-3 py-3 text-center">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => handleToggleBatch(batch.ma_ctpn)}
                              aria-label={`Chọn lô #${batch.ma_pn} - ${batch.ten_hh}`}
                              className="h-4 w-4 cursor-pointer rounded border-slate-300 text-red-600 focus:ring-red-500"
                            />
                          </td>

                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">#{batch.ma_pn}</p>
                            <p className="text-xs text-slate-500">
                              Nhập: {formatDateOnly(batch.ngay_nhap)}
                            </p>
                          </td>

                          <td className="px-4 py-3">
                            <span className="font-medium text-slate-700">{batch.ten_ncc}</span>
                          </td>

                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">{batch.ten_hh}</p>
                            <p className="text-xs text-slate-500">
                              {batch.ten_loai}
                              {batch.ma_vach ? ` · ${batch.ma_vach}` : ''}
                            </p>
                          </td>

                          <td className="px-4 py-3">
                            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                              <Warehouse className="h-3.5 w-3.5 text-slate-500" />
                              {batch.ten_khu_vuc}
                            </span>
                          </td>

                          <td className="px-4 py-3 font-medium text-slate-800">
                            {batch.han_su_dung ? formatDateOnly(batch.han_su_dung) : 'Không HSD'}
                          </td>

                          <td className="px-4 py-3">
                            <ExpiryBadge
                              status={batch.tinh_trang_hsd}
                              days={batch.so_ngay_con_lai}
                            />
                          </td>

                          <td className="px-4 py-3 text-right">
                            <p className="font-bold text-slate-900">
                              {formatQuantity(batch.so_luong_con_lai)} {batch.don_vi_co_so}
                            </p>
                            <p className="text-xs text-slate-500">
                              Giá nhập: {formatCurrency(batch.gia_nhap)}
                            </p>
                          </td>

                          <td className="px-4 py-3 text-right">
                            {isExpired ? (
                              <button
                                type="button"
                                onClick={() => openDisposalPreviewModal([batch])}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-red-700"
                              >
                                <ArrowUpFromLine className="h-3.5 w-3.5" />
                                Xuất hủy lô
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">Ưu tiên xuất FEFO</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Modal Xem trước Danh sách Lô hàng Xuất hủy */}
      {disposalPreviewBatches && disposalPreviewBatches.length > 0 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-red-50/70 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-100 text-red-600">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    Xem trước Danh sách Lô hàng Xuất hủy ({disposalPreviewBatches.length} lô)
                  </h3>
                  <p className="text-xs text-slate-600">
                    Kiểm tra lại thông tin lô hàng, hạn sử dụng và giá trị tổn thất trước khi chuyển sang Phiếu Xuất Kho.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDisposalPreviewBatches(null)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white hover:text-slate-700"
                aria-label="Đóng hộp thoại"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Sản phẩm</th>
                      <th className="px-4 py-3">Mã phiếu nhập</th>
                      <th className="px-4 py-3">Hạn sử dụng</th>
                      <th className="px-4 py-3">Khu vực kho</th>
                      <th className="px-4 py-3 text-right">SL còn trong lô</th>
                      <th className="px-4 py-3 text-right">Đơn giá vốn</th>
                      <th className="px-4 py-3 text-right">Thành tiền tổn thất</th>
                      <th className="px-3 py-3 text-center">Bỏ bớt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {disposalPreviewBatches.map((batch) => {
                      const unitCost = Number(batch.gia_nhap_co_so ?? batch.gia_nhap ?? 0);
                      const qty = Number(batch.so_luong_con_lai || 0);
                      const lossAmount = qty * unitCost;

                      return (
                        <tr key={batch.ma_ctpn} className="hover:bg-slate-50">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">{batch.ten_hh}</p>
                            {batch.ma_vach && (
                              <p className="text-xs text-slate-500 font-mono">{batch.ma_vach}</p>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-800">#{batch.ma_pn}</p>
                            <p className="text-xs text-slate-500">Lô #{batch.ma_ctpn}</p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="text-xs font-medium text-slate-700 mb-1">
                              {batch.han_su_dung ? formatDateOnly(batch.han_su_dung) : 'Không HSD'}
                            </p>
                            <ExpiryBadge
                              status={batch.tinh_trang_hsd}
                              days={batch.so_ngay_con_lai}
                            />
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                              <Warehouse className="h-3.5 w-3.5 text-slate-500" />
                              {batch.ten_khu_vuc}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-slate-900">
                            {formatQuantity(qty)} {batch.don_vi_co_so}
                          </td>
                          <td className="px-4 py-3 text-right text-slate-700">
                            {formatCurrency(unitCost)}
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-red-600">
                            {formatCurrency(lossAmount)}
                          </td>
                          <td className="px-3 py-3 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveFromDisposalPreview(batch.ma_ctpn)}
                              title="Bỏ lô này khỏi danh sách xuất hủy"
                              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Tổng giá trị tổn thất dự kiến */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-5 py-3.5">
                <div className="text-sm font-medium text-red-900">
                  Tổng giá trị tổn thất dự kiến ({disposalPreviewBatches.length} lô hàng)
                </div>
                <div className="text-xl font-bold text-red-700">
                  {formatCurrency(
                    disposalPreviewBatches.reduce(
                      (sum, b) =>
                        sum +
                        Number(b.so_luong_con_lai || 0) *
                          Number(b.gia_nhap_co_so ?? b.gia_nhap ?? 0),
                      0
                    )
                  )}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
              <button
                type="button"
                onClick={() => setDisposalPreviewBatches(null)}
                className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                Đóng / Chọn lại
              </button>
              <button
                type="button"
                onClick={handleConfirmMoveToExports}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700"
              >
                <ArrowUpFromLine className="h-4 w-4" />
                Xác nhận chuyển sang Phiếu Xuất
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
