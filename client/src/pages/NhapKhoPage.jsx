import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownToLine,
  Barcode,
  Building2,
  Calendar,
  CheckCircle2,
  Eye,
  FileText,
  FileUp,
  History,
  Loader2,
  PackagePlus,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Truck,
  Warehouse,
  X,
} from 'lucide-react';
import {
  khuVucKhoService,
  loaiHangService,
  nhaCungCapService,
  phieuNhapService,
  sanPhamService,
} from '../services/api';

const PRESET_NHOM_HANG = [
  'Bánh kẹo',
  'Đồ uống',
  'Gia vị - Thực phẩm khô',
  'Hóa mỹ phẩm',
  'Sữa & Chế phẩm',
  'Mì gói & Đồ hộp',
  'Văn phòng phẩm',
  'Khác',
];

const INITIAL_NEW_NCC = {
  ten_ncc: '',
  so_dien_thoai: '',
  dia_chi: '',
  nhom_hang: 'Khác',
  san_pham_thuong_hieu: '',
};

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
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

function getLocalDateTimeInputValue() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}`;
}

function createRowId() {
  return `row-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Gợi ý giá bán mặc định = giá nhập + 3.000đ làm tròn nghìn.
 */
function suggestSellingPrice(rawGiaNhap) {
  if (rawGiaNhap === '' || rawGiaNhap === null || rawGiaNhap === undefined) return '';
  const num = Number(rawGiaNhap);
  if (!Number.isFinite(num) || num < 0) return '';
  if (num === 0) return '0';
  return String(Math.round((num + 3000) / 1000) * 1000);
}

function suggestBaseSellingPrice(rawGiaBan, rawHeSo) {
  const giaBan = Number(rawGiaBan);
  const heSo = Number(rawHeSo || 1);
  if (!Number.isFinite(giaBan) || giaBan <= 0 || !Number.isFinite(heSo) || heSo <= 1) return '';
  const perUnit = giaBan / heSo;
  if (perUnit < 1000) return String(Math.round(perUnit));
  return String(Math.round(perUnit / 1000) * 1000);
}

function formatCurrencyInputValue(raw) {
  if (raw === '' || raw === null || raw === undefined) return '';
  const digits = String(raw).replace(/\D/g, '');
  if (digits === '') return '';
  return Number(digits).toLocaleString('vi-VN');
}

function parseCurrencyInputValue(displayValue) {
  const digits = String(displayValue || '').replace(/\D/g, '');
  if (digits === '') return '';
  return String(Number(digits));
}

function ModalShell({ open, title, subtitle, onClose, maxWidth = 'max-w-4xl', children }) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`flex max-h-[90vh] w-full ${maxWidth} flex-col rounded-2xl border border-slate-200 bg-white shadow-xl`}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="Đóng hộp thoại"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
}

const DRAFT_STORAGE_KEY = 'taphoa_draft_phieu_nhap';

function loadDraftFromStorage() {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export default function NhapKhoPage() {
  const initialDraft = useMemo(() => loadDraftFromStorage(), []);

  const [activeTab, setActiveTab] = useState('create');
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  // Dữ liệu danh mục
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [warehouseAreas, setWarehouseAreas] = useState([]);
  const [loadingRef, setLoadingRef] = useState(true);

  // Tab 1: Nhà cung cấp (có sẵn hoặc tạo mới từ PDF)
  const [supplierMode, setSupplierMode] = useState(
    () => initialDraft?.supplierMode || 'existing'
  );
  const [maNcc, setMaNcc] = useState(() => initialDraft?.maNcc || '');
  const [newNccForm, setNewNccForm] = useState(
    () => initialDraft?.newNccForm || INITIAL_NEW_NCC
  );

  // Tab 1: Thông tin chung & danh sách hàng nhập
  const [ngayNhap, setNgayNhap] = useState(
    () => initialDraft?.ngayNhap || getLocalDateTimeInputValue()
  );
  const [ghiChu, setGhiChu] = useState(() => initialDraft?.ghiChu || '');
  const [items, setItems] = useState(() =>
    Array.isArray(initialDraft?.items) ? initialDraft.items : []
  );
  const [productSearch, setProductSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [savingImport, setSavingImport] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  // Import PDF
  const pdfInputRef = useRef(null);
  const [parsingPdf, setParsingPdf] = useState(false);
  const [pdfNotice, setPdfNotice] = useState(() => initialDraft?.pdfNotice || null);

  // Tự động lưu bản nháp vào localStorage khi đang soạn
  useEffect(() => {
    try {
      const draftPayload = {
        supplierMode,
        maNcc,
        newNccForm,
        ngayNhap,
        ghiChu,
        items,
        pdfNotice,
      };
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draftPayload));
    } catch {
      // Bỏ qua nếu localStorage bị đầy hoặc bị chặn
    }
  }, [supplierMode, maNcc, newNccForm, ngayNhap, ghiChu, items, pdfNotice]);

  // Tab 2: Lịch sử phiếu nhập
  const [receipts, setReceipts] = useState([]);
  const [loadingReceipts, setLoadingReceipts] = useState(true);
  const [historySearch, setHistorySearch] = useState('');
  const [filterNcc, setFilterNcc] = useState('');
  const [tuNgay, setTuNgay] = useState('');
  const [denNgay, setDenNgay] = useState('');
  const [detailReceipt, setDetailReceipt] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const showFeedback = useCallback((type, message) => {
    setFeedback({ type, message });
  }, []);

  const loadReferenceData = useCallback(async () => {
    setLoadingRef(true);
    try {
      const [nccRes, prodRes, catRes, areaRes] = await Promise.all([
        nhaCungCapService.getAll(),
        sanPhamService.getAll(),
        loaiHangService.getAll(),
        khuVucKhoService.getAll(),
      ]);
      setSuppliers(nccRes?.data || []);
      setProducts(prodRes?.data || []);
      setCategories(catRes?.data || []);
      setWarehouseAreas(areaRes?.data || []);
    } catch (err) {
      showFeedback('error', err?.response?.data?.message || 'Không thể tải dữ liệu danh mục.');
    } finally {
      setLoadingRef(false);
    }
  }, [showFeedback]);

  const loadReceipts = useCallback(async () => {
    setLoadingReceipts(true);
    try {
      const params = {};
      if (historySearch.trim()) params.search = historySearch.trim();
      if (filterNcc) params.ma_ncc = filterNcc;
      if (tuNgay) params.tu_ngay = tuNgay;
      if (denNgay) params.den_ngay = denNgay;

      const res = await phieuNhapService.getAll(params);
      setReceipts(res?.data || []);
    } catch (err) {
      showFeedback('error', err?.response?.data?.message || 'Không thể tải lịch sử phiếu nhập.');
    } finally {
      setLoadingReceipts(false);
    }
  }, [historySearch, filterNcc, tuNgay, denNgay, showFeedback]);

  useEffect(() => {
    loadReferenceData();
  }, [loadReferenceData]);

  useEffect(() => {
    loadReceipts();
  }, [loadReceipts]);

  const productMap = useMemo(() => {
    const map = new Map();
    for (const p of products) {
      map.set(p.ma_hh, p);
    }
    return map;
  }, [products]);

  const categoryMap = useMemo(() => {
    const map = new Map();
    for (const c of categories) {
      map.set(Number(c.ma_loai), c);
    }
    return map;
  }, [categories]);

  const filteredProducts = useMemo(() => {
    const kw = productSearch.trim().toLowerCase();
    if (!kw) return products.slice(0, 12);
    return products
      .filter(
        (p) =>
          p.ten_hh.toLowerCase().includes(kw) ||
          (p.ma_vach && p.ma_vach.toLowerCase().includes(kw))
      )
      .slice(0, 15);
  }, [products, productSearch]);

  const addProductToImport = useCallback((product) => {
    if (!product) return;
    const units = Array.isArray(product.tat_ca_don_vi) ? product.tat_ca_don_vi : [];
    const defaultUnit = units.find((u) => u.la_don_vi_co_so) || units[0] || null;

    setItems((prev) => [
      ...prev,
      {
        rowId: createRowId(),
        tao_moi: false,
        ma_hh: product.ma_hh,
        ten_hh: product.ten_hh,
        ma_vach: product.ma_vach || '',
        ma_dv: defaultUnit ? defaultUnit.ma_dv : '',
        he_so_quy_doi: defaultUnit ? Number(defaultUnit.he_so_quy_doi || 1) : 1,
        don_vi_co_so: product.don_vi_co_so || (defaultUnit ? defaultUnit.ten_dv : ''),
        so_luong: 1,
        gia_nhap: product.gia_nhap > 0 ? String(Math.trunc(Number(product.gia_nhap))) : '',
        han_su_dung: '',
        ma_khu_vuc: product.ma_khu_vuc || '',
        co_han_su_dung: Boolean(product.co_han_su_dung),
        tat_ca_don_vi: units,
        fromPdf: false,
        da_khop: true,
        ten_tren_pdf: '',
      },
    ]);
    setProductSearch('');
    setSearchFocused(false);
  }, []);

  const handleSearchKeyDown = (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const kw = productSearch.trim();
    if (!kw) return;

    const exactBarcode = products.find(
      (p) => p.ma_vach && p.ma_vach.toLowerCase() === kw.toLowerCase()
    );
    if (exactBarcode) {
      addProductToImport(exactBarcode);
      return;
    }
    if (filteredProducts.length === 1) {
      addProductToImport(filteredProducts[0]);
    }
  };

  const handleSelectProductForRow = (rowId, rawMaHh) => {
    const prod = productMap.get(Number(rawMaHh));
    if (!prod) return;
    const units = Array.isArray(prod.tat_ca_don_vi) ? prod.tat_ca_don_vi : [];
    const defaultUnit = units.find((u) => u.la_don_vi_co_so) || units[0] || null;

    setItems((prev) =>
      prev.map((row) => {
        if (row.rowId !== rowId) return row;
        return {
          ...row,
          tao_moi: false,
          ma_hh: prod.ma_hh,
          ten_hh: prod.ten_hh,
          ma_vach: prod.ma_vach || '',
          ma_dv: defaultUnit ? defaultUnit.ma_dv : '',
          he_so_quy_doi: defaultUnit ? Number(defaultUnit.he_so_quy_doi || 1) : 1,
          don_vi_co_so: prod.don_vi_co_so || (defaultUnit ? defaultUnit.ten_dv : ''),
          ma_khu_vuc: prod.ma_khu_vuc || '',
          co_han_su_dung: Boolean(prod.co_han_su_dung),
          tat_ca_don_vi: units,
          da_khop: true,
        };
      })
    );
  };

  const handleToggleRowCreateNew = (rowId, enableCreateNew) => {
    setItems((prev) =>
      prev.map((row) => {
        if (row.rowId !== rowId) return row;
        if (enableCreateNew) {
          const suggestedSell = suggestSellingPrice(row.gia_nhap);
          const selectedCat = row.ma_loai ? categoryMap.get(Number(row.ma_loai)) : null;
          return {
            ...row,
            tao_moi: true,
            ma_hh: '',
            ten_hh: row.ten_tren_pdf || row.ten_hh || '',
            don_vi_nhap: row.don_vi_nhap || row.don_vi_tren_pdf || 'Cái',
            he_so_quy_doi: row.he_so_quy_doi || 1,
            don_vi_co_so: row.don_vi_co_so || 'Cái',
            gia_ban: row.gia_ban !== undefined && row.gia_ban !== '' ? row.gia_ban : suggestedSell,
            gia_ban_edited: false,
            co_han_su_dung: selectedCat ? Boolean(selectedCat.co_han_su_dung) : true,
          };
        }
        return {
          ...row,
          tao_moi: false,
          da_khop: Boolean(row.ma_hh),
        };
      })
    );
  };

  const handleUpdateRow = (rowId, field, value) => {
    setItems((prev) =>
      prev.map((row) => {
        if (row.rowId !== rowId) return row;

        if (!row.tao_moi && field === 'ma_dv') {
          const unit = (row.tat_ca_don_vi || []).find((u) => String(u.ma_dv) === String(value));
          return {
            ...row,
            ma_dv: value,
            he_so_quy_doi: unit ? Number(unit.he_so_quy_doi || 1) : 1,
          };
        }

        if (row.tao_moi) {
          if (field === 'ma_loai') {
            const cat = categoryMap.get(Number(value));
            const coHsd = cat ? Boolean(cat.co_han_su_dung) : true;
            return {
              ...row,
              ma_loai: value,
              co_han_su_dung: coHsd,
              han_su_dung: coHsd ? row.han_su_dung : '',
            };
          }
          if (field === 'gia_nhap') {
            const nextSell = row.gia_ban_edited ? row.gia_ban : suggestSellingPrice(value);
            return {
              ...row,
              gia_nhap: value,
              gia_ban: nextSell,
              gia_ban_co_so: suggestBaseSellingPrice(nextSell, row.he_so_quy_doi),
            };
          }
          if (field === 'gia_ban') {
            return {
              ...row,
              gia_ban: value,
              gia_ban_edited: true,
              gia_ban_co_so: suggestBaseSellingPrice(value, row.he_so_quy_doi),
            };
          }
          if (field === 'he_so_quy_doi') {
            return {
              ...row,
              he_so_quy_doi: value,
              gia_ban_co_so: suggestBaseSellingPrice(row.gia_ban, value),
            };
          }
        }

        return { ...row, [field]: value };
      })
    );
  };

  const handleRemoveRow = (rowId) => {
    setItems((prev) => prev.filter((row) => row.rowId !== rowId));
  };

  const handleAddManualNewProduct = () => {
    setItems((prev) => [
      ...prev,
      {
        rowId: createRowId(),
        tao_moi: true,
        ma_hh: '',
        ten_hh: '',
        ma_vach: '',
        ma_loai: '',
        ma_dv: '',
        don_vi_nhap: 'Cái',
        he_so_quy_doi: 1,
        don_vi_co_so: 'Cái',
        so_luong: 1,
        gia_nhap: '',
        gia_ban: '',
        gia_ban_co_so: '',
        gia_ban_edited: false,
        han_su_dung: '',
        ma_khu_vuc: '',
        co_han_su_dung: true,
        tat_ca_don_vi: [],
        fromPdf: false,
        da_khop: false,
        ten_tren_pdf: '',
      },
    ]);
  };

  const handleConfirmClearAll = () => {
    setItems([]);
    setSupplierMode('existing');
    setMaNcc('');
    setNewNccForm(INITIAL_NEW_NCC);
    setGhiChu('');
    setPdfNotice(null);
    setNgayNhap(getLocalDateTimeInputValue());
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
    setClearConfirmOpen(false);
    showFeedback('success', 'Đã xóa toàn bộ bản nháp phiếu nhập.');
  };

  const handleUploadPdfClick = () => {
    if (pdfInputRef.current) {
      pdfInputRef.current.value = '';
      pdfInputRef.current.click();
    }
  };

  const handlePdfFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setParsingPdf(true);
    setFeedback({ type: '', message: '' });
    setPdfNotice(null);

    try {
      const res = await phieuNhapService.parsePdf(file);
      const data = res?.data;
      if (!data) {
        showFeedback('error', 'Không nhận được dữ liệu bóc tách từ hóa đơn PDF.');
        return;
      }

      if (data.ma_ncc) {
        setSupplierMode('existing');
        setMaNcc(String(data.ma_ncc));
        setNewNccForm(INITIAL_NEW_NCC);
      } else if (data.new_ncc) {
        setSupplierMode('new');
        setMaNcc('');
        setNewNccForm({
          ten_ncc: data.new_ncc.ten_ncc || '',
          so_dien_thoai: data.new_ncc.so_dien_thoai || '',
          dia_chi: data.new_ncc.dia_chi || '',
          nhom_hang: data.new_ncc.nhom_hang || 'Khác',
          san_pham_thuong_hieu: data.new_ncc.san_pham_thuong_hieu || '',
        });
      }

      const mappedRows = (data.items || []).map((item) => {
        const matched = Boolean(item.da_khop && item.ma_hh);
        const prod = matched ? productMap.get(Number(item.ma_hh)) : null;
        const units =
          Array.isArray(item.tat_ca_don_vi) && item.tat_ca_don_vi.length > 0
            ? item.tat_ca_don_vi
            : prod?.tat_ca_don_vi || [];
        const parsedGiaNhap =
          item.gia_nhap !== '' && item.gia_nhap !== null && item.gia_nhap !== undefined
            ? String(Math.trunc(Number(item.gia_nhap)))
            : '';
        const heSo = Number(item.he_so_quy_doi || 1);
        const suggestedSell = !matched ? suggestSellingPrice(parsedGiaNhap) : '';

        return {
          rowId: createRowId(),
          tao_moi: !matched, // Mặc định bật "+ Tạo sản phẩm mới từ dòng này" nếu chưa khớp trong hang_hoa
          ma_hh: matched ? item.ma_hh : '',
          ten_hh: matched ? item.ten_hh : item.ten_tren_pdf || '',
          ma_vach: item.ma_vach || '',
          ma_loai: '',
          ma_dv: matched && item.ma_dv ? String(item.ma_dv) : '',
          don_vi_nhap: item.don_vi_tren_pdf || 'Cái',
          he_so_quy_doi: heSo,
          don_vi_co_so: prod?.don_vi_co_so || 'Cái',
          so_luong: item.so_luong || 1,
          gia_nhap: parsedGiaNhap,
          gia_ban: suggestedSell,
          gia_ban_co_so: !matched ? suggestBaseSellingPrice(suggestedSell, heSo) : '',
          gia_ban_edited: false,
          han_su_dung: '',
          ma_khu_vuc: matched && item.ma_khu_vuc ? String(item.ma_khu_vuc) : '',
          co_han_su_dung: matched ? Boolean(item.co_han_su_dung) : true,
          tat_ca_don_vi: units,
          fromPdf: true,
          da_khop: matched,
          ten_tren_pdf: item.ten_tren_pdf || '',
          don_vi_tren_pdf: item.don_vi_tren_pdf || '',
        };
      });

      if (mappedRows.length > 0) {
        setItems(mappedRows);
      }

      setPdfNotice({
        fileName: file.name,
        template: data.ten_mau_hoa_don,
        totalRows: data.tong_so_dong_pdf || mappedRows.length,
        unmatchedCount: data.so_dong_chua_khop || 0,
        supplierMatched: data.ten_ncc_goi_y || '',
        hasNewSupplier: Boolean(!data.ma_ncc && data.new_ncc),
      });

      if (mappedRows.length === 0) {
        showFeedback('error', res?.message || 'Không bóc tách được dòng hàng nào từ tệp PDF.');
      } else if (data.so_dong_chua_khop > 0 || !data.ma_ncc) {
        showFeedback(
          'warning',
          `Đã bóc tách ${mappedRows.length} dòng từ PDF (${data.ten_mau_hoa_don}). ${
            !data.ma_ncc && data.new_ncc ? 'Phát hiện nhà cung cấp mới; ' : ''
          }${
            data.so_dong_chua_khop > 0
              ? `${data.so_dong_chua_khop} dòng chưa có trong danh mục đã tự bật chế độ tạo sản phẩm mới.`
              : ''
          }`
        );
      } else {
        showFeedback(
          'success',
          `Đã bóc tách ${mappedRows.length} dòng hàng từ hóa đơn PDF (${data.ten_mau_hoa_don}). Vui lòng kiểm tra và nhập giá nhập.`
        );
      }
    } catch (err) {
      showFeedback(
        'error',
        err?.response?.data?.message || 'Không thể đọc tệp hóa đơn PDF. Vui lòng thử lại.'
      );
    } finally {
      setParsingPdf(false);
    }
  };

  const totalAmount = useMemo(() => {
    return items.reduce((sum, row) => {
      const qty = Number(row.so_luong || 0);
      const price = Number(row.gia_nhap || 0);
      if (!Number.isFinite(qty) || !Number.isFinite(price)) return sum;
      return sum + qty * price;
    }, 0);
  }, [items]);

  const newProductsCount = useMemo(
    () => items.filter((row) => row.tao_moi).length,
    [items]
  );

  const handleSubmitImport = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', message: '' });

    if (supplierMode === 'existing' && !maNcc) {
      showFeedback('error', 'Vui lòng chọn nhà cung cấp hoặc chuyển sang tạo nhà cung cấp mới.');
      return;
    }
    if (supplierMode === 'new' && !newNccForm.ten_ncc.trim()) {
      showFeedback('error', 'Vui lòng nhập tên nhà cung cấp mới.');
      return;
    }
    if (items.length === 0) {
      showFeedback('error', 'Vui lòng thêm ít nhất 1 sản phẩm vào phiếu nhập kho.');
      return;
    }

    for (let i = 0; i < items.length; i += 1) {
      const row = items[i];
      const label = `Dòng ${i + 1}`;
      const qty = Number(row.so_luong);
      if (!Number.isFinite(qty) || qty <= 0) {
        showFeedback('error', `${label}: Số lượng phải lớn hơn 0.`);
        return;
      }
      if (row.gia_nhap === '' || row.gia_nhap === null || row.gia_nhap === undefined) {
        showFeedback('error', `${label} (${row.ten_hh || 'SP'}): Vui lòng nhập giá nhập (0đ nếu là hàng KM).`);
        return;
      }
      const price = Number(row.gia_nhap);
      if (!Number.isFinite(price) || price < 0) {
        showFeedback('error', `${label} (${row.ten_hh || 'SP'}): Giá nhập không hợp lệ.`);
        return;
      }

      if (row.tao_moi) {
        if (!String(row.ten_hh || '').trim()) {
          showFeedback('error', `${label}: Vui lòng nhập tên sản phẩm mới.`);
          return;
        }
        if (!row.ma_loai) {
          showFeedback('error', `${label} (${row.ten_hh}): Vui lòng chọn loại hàng cho sản phẩm mới.`);
          return;
        }
        if (!row.ma_khu_vuc) {
          showFeedback('error', `${label} (${row.ten_hh}): Vui lòng chọn khu vực kho cho sản phẩm mới.`);
          return;
        }
        if (!String(row.don_vi_nhap || '').trim()) {
          showFeedback('error', `${label} (${row.ten_hh}): Vui lòng nhập đơn vị nhập.`);
          return;
        }
        const heSo = Number(row.he_so_quy_doi || 1);
        if (!Number.isFinite(heSo) || heSo < 1) {
          showFeedback('error', `${label} (${row.ten_hh}): Hệ số quy đổi phải >= 1.`);
          return;
        }
        if (heSo > 1 && !String(row.don_vi_co_so || '').trim()) {
          showFeedback('error', `${label} (${row.ten_hh}): Vui lòng nhập tên đơn vị cơ sở.`);
          return;
        }
        if (row.gia_ban === '' || row.gia_ban === null || row.gia_ban === undefined) {
          showFeedback('error', `${label} (${row.ten_hh}): Vui lòng nhập giá bán cho sản phẩm mới.`);
          return;
        }
        const sellPrice = Number(row.gia_ban);
        if (!Number.isFinite(sellPrice) || sellPrice < 0) {
          showFeedback('error', `${label} (${row.ten_hh}): Giá bán không hợp lệ.`);
          return;
        }
      } else {
        if (!row.ma_hh) {
          showFeedback('error', `${label}: Chưa chọn sản phẩm trong danh mục.`);
          return;
        }
        if (!row.ma_dv) {
          showFeedback('error', `${label} (${row.ten_hh}): Vui lòng chọn đơn vị nhập.`);
          return;
        }
      }

      if (row.co_han_su_dung && !row.han_su_dung) {
        showFeedback('error', `${label} (${row.ten_hh}): Sản phẩm thuộc nhóm có hạn sử dụng, vui lòng nhập HSD.`);
        return;
      }
    }

    setSavingImport(true);
    try {
      const payload = {
        ma_ncc: supplierMode === 'existing' ? Number(maNcc) : null,
        new_ncc:
          supplierMode === 'new'
            ? {
                ten_ncc: newNccForm.ten_ncc.trim(),
                so_dien_thoai: newNccForm.so_dien_thoai.trim(),
                dia_chi: newNccForm.dia_chi.trim(),
                nhom_hang: newNccForm.nhom_hang.trim() || 'Khác',
                san_pham_thuong_hieu: newNccForm.san_pham_thuong_hieu.trim(),
              }
            : null,
        ngay_nhap: ngayNhap || undefined,
        ghi_chu: ghiChu.trim(),
        chi_tiet: items.map((row) => {
          if (row.tao_moi) {
            return {
              tao_moi: true,
              new_product: {
                ten_hh: row.ten_hh.trim(),
                ma_vach: (row.ma_vach || '').trim(),
                ma_loai: Number(row.ma_loai),
                ma_khu_vuc: Number(row.ma_khu_vuc),
                don_vi_nhap: row.don_vi_nhap.trim(),
                he_so_quy_doi: Number(row.he_so_quy_doi || 1),
                don_vi_co_so: (row.don_vi_co_so || 'Cái').trim(),
                gia_ban: Number(row.gia_ban),
                gia_ban_co_so:
                  row.gia_ban_co_so !== '' && row.gia_ban_co_so !== undefined
                    ? Number(row.gia_ban_co_so)
                    : null,
              },
              so_luong: Number(row.so_luong),
              gia_nhap: Number(row.gia_nhap),
              han_su_dung: row.co_han_su_dung ? row.han_su_dung : null,
              ma_khu_vuc: Number(row.ma_khu_vuc),
            };
          }
          return {
            tao_moi: false,
            ma_hh: Number(row.ma_hh),
            ma_dv: Number(row.ma_dv),
            so_luong: Number(row.so_luong),
            gia_nhap: Number(row.gia_nhap),
            han_su_dung: row.co_han_su_dung ? row.han_su_dung : null,
            ma_khu_vuc: row.ma_khu_vuc ? Number(row.ma_khu_vuc) : null,
          };
        }),
      };

      const res = await phieuNhapService.create(payload);
      showFeedback('success', res?.message || 'Đã lập phiếu nhập kho thành công.');
      setItems([]);
      setGhiChu('');
      setPdfNotice(null);
      setSupplierMode('existing');
      if (res?.data?.ma_ncc) {
        setMaNcc(String(res.data.ma_ncc));
      }
      setNewNccForm(INITIAL_NEW_NCC);
      setNgayNhap(getLocalDateTimeInputValue());
      try {
        localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // ignore
      }
      await Promise.all([loadReferenceData(), loadReceipts()]);
    } catch (err) {
      showFeedback('error', err?.response?.data?.message || 'Không thể lưu phiếu nhập kho.');
    } finally {
      setSavingImport(false);
    }
  };

  const handleViewDetail = async (maPn) => {
    setLoadingDetail(true);
    try {
      const res = await phieuNhapService.getDetail(maPn);
      setDetailReceipt(res?.data || null);
    } catch (err) {
      showFeedback('error', err?.response?.data?.message || 'Không thể tải chi tiết phiếu nhập.');
    } finally {
      setLoadingDetail(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <ArrowDownToLine className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Nhập kho, Phân khu &amp; Hóa đơn PDF</h1>
            <p className="mt-1 text-sm text-slate-500">
              Tự động nhận diện hoặc tạo mới nhà cung cấp và sản phẩm ngay khi bóc tách hóa đơn PDF.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('create')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'create'
                ? 'bg-white text-emerald-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <PackagePlus className="h-4 w-4" />
            Lập phiếu nhập
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'history'
                ? 'bg-white text-emerald-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="h-4 w-4" />
            Lịch sử nhập ({receipts.length})
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback.message && (
        <div
          className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : feedback.type === 'warning'
              ? 'border-amber-200 bg-amber-50 text-amber-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : feedback.type === 'warning' ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback({ type: '', message: '' })}
            className="rounded p-0.5 opacity-70 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* TAB 1: LẬP PHIẾU NHẬP KHO & PHÂN KHU */}
      {activeTab === 'create' && (
        <form onSubmit={handleSubmitImport} className="space-y-5">
          {/* Thông tin chung + Nút Import PDF */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">Thông tin phiếu nhập kho</h2>
                <p className="text-xs text-slate-500">
                  Chọn nhà cung cấp có sẵn hoặc tải lên hóa đơn điện tử PDF để tự động nhận diện / tạo mới.
                </p>
              </div>

              <div>
                <input
                  ref={pdfInputRef}
                  type="file"
                  accept=".pdf,application/pdf"
                  onChange={handlePdfFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={handleUploadPdfClick}
                  disabled={parsingPdf || loadingRef}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {parsingPdf ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FileUp className="h-4 w-4" />
                  )}
                  {parsingPdf ? 'Đang bóc tách PDF...' : 'Tải lên hóa đơn PDF'}
                </button>
              </div>
            </div>

            {pdfNotice && (
              <div className="mb-4 flex flex-col gap-1 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs text-indigo-900 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 shrink-0 text-indigo-600" />
                  <span>
                    Đã đọc tệp <strong>{pdfNotice.fileName}</strong> ({pdfNotice.template}) — Bóc tách{' '}
                    <strong>{pdfNotice.totalRows}</strong> dòng
                    {pdfNotice.supplierMatched
                      ? ` · Khớp NCC: ${pdfNotice.supplierMatched}`
                      : pdfNotice.hasNewSupplier
                      ? ' · Phát hiện NCC mới'
                      : ''}
                    .
                  </span>
                </div>
                {pdfNotice.unmatchedCount > 0 && (
                  <span className="inline-flex items-center gap-1 font-semibold text-indigo-700">
                    <Sparkles className="h-3.5 w-3.5" />
                    {pdfNotice.unmatchedCount} sản phẩm mới sẽ tự tạo khi lưu
                  </span>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="block text-xs font-semibold text-slate-700">
                    Nhà cung cấp <span className="text-rose-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (supplierMode === 'existing') {
                        setSupplierMode('new');
                        setMaNcc('');
                      } else {
                        setSupplierMode('existing');
                      }
                    }}
                    className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                  >
                    {supplierMode === 'existing' ? '+ Tạo NCC mới' : 'Chọn NCC có sẵn'}
                  </button>
                </div>

                {supplierMode === 'existing' ? (
                  <div className="relative">
                    <Truck className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <select
                      value={maNcc}
                      onChange={(e) => setMaNcc(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3 pl-9 text-sm text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                      required={supplierMode === 'existing'}
                    >
                      <option value="">-- Chọn nhà cung cấp --</option>
                      {suppliers.map((ncc) => (
                        <option key={ncc.ma_ncc} value={ncc.ma_ncc}>
                          {ncc.ten_ncc}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2.5 text-sm font-medium text-indigo-800">
                    <Building2 className="h-4 w-4 shrink-0 text-indigo-600" />
                    <span className="truncate">
                      {newNccForm.ten_ncc || 'Nhà cung cấp mới (xác nhận bên dưới)'}
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Ngày giờ nhập kho
                </label>
                <div className="relative">
                  <Calendar className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="datetime-local"
                    value={ngayNhap}
                    onChange={(e) => setNgayNhap(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3 pl-9 text-sm text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Ghi chú phiếu nhập
                </label>
                <input
                  type="text"
                  value={ghiChu}
                  onChange={(e) => setGhiChu(e.target.value)}
                  maxLength={255}
                  placeholder="VD: Nhập hàng đầu tuần, hóa đơn số..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                />
              </div>
            </div>

            {/* Khung xác nhận tạo Nhà cung cấp mới (khi PDF chưa khớp hoặc người dùng chọn tạo mới) */}
            {supplierMode === 'new' && (
              <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-indigo-900">
                    <Building2 className="h-4 w-4 text-indigo-600" />
                    Nhà cung cấp mới (sẽ tự động lưu vào danh mục khi bấm Lưu &amp; Nhập kho)
                  </div>
                  <button
                    type="button"
                    onClick={() => setSupplierMode('existing')}
                    className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                  >
                    Hủy, chọn NCC có sẵn
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Tên nhà cung cấp <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={newNccForm.ten_ncc}
                      onChange={(e) =>
                        setNewNccForm((prev) => ({ ...prev, ten_ncc: e.target.value }))
                      }
                      maxLength={150}
                      placeholder="Tên công ty / hộ kinh doanh..."
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
                      required
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Nhóm hàng <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={newNccForm.nhom_hang}
                      onChange={(e) =>
                        setNewNccForm((prev) => ({ ...prev, nhom_hang: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
                    >
                      {PRESET_NHOM_HANG.map((group) => (
                        <option key={group} value={group}>
                          {group}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Số điện thoại
                    </label>
                    <input
                      type="text"
                      value={newNccForm.so_dien_thoai}
                      onChange={(e) =>
                        setNewNccForm((prev) => ({ ...prev, so_dien_thoai: e.target.value }))
                      }
                      maxLength={15}
                      placeholder="SĐT liên hệ..."
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Địa chỉ
                    </label>
                    <input
                      type="text"
                      value={newNccForm.dia_chi}
                      onChange={(e) =>
                        setNewNccForm((prev) => ({ ...prev, dia_chi: e.target.value }))
                      }
                      maxLength={255}
                      placeholder="Địa chỉ nhà cung cấp..."
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Sản phẩm / Thương hiệu cung cấp
                    </label>
                    <input
                      type="text"
                      value={newNccForm.san_pham_thuong_hieu}
                      onChange={(e) =>
                        setNewNccForm((prev) => ({
                          ...prev,
                          san_pham_thuong_hieu: e.target.value,
                        }))
                      }
                      maxLength={150}
                      placeholder="VD: Bột giặt Vì Dân, Nước rửa chén..."
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Tìm kiếm / Quét mã vạch & Bảng chi tiết nhập */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  Danh sách hàng hóa nhập kho ({items.length})
                </h2>
                {newProductsCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                    <Sparkles className="h-3 w-3" />
                    {newProductsCount} sản phẩm tạo mới
                  </span>
                )}
                {(items.length > 0 || supplierMode === 'new' || maNcc || ghiChu || pdfNotice) && (
                  <button
                    type="button"
                    onClick={() => setClearConfirmOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Xóa toàn bộ
                  </button>
                )}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative w-full sm:w-80">
                  <Barcode className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => {
                      setProductSearch(e.target.value);
                      setSearchFocused(true);
                    }}
                    onFocus={() => setSearchFocused(true)}
                    onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                    onKeyDown={handleSearchKeyDown}
                    placeholder="Tìm tên sản phẩm hoặc quét mã vạch (Enter)..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-3 pl-9 text-sm text-slate-800 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-100"
                  />

                  {searchFocused && filteredProducts.length > 0 && (
                    <div className="absolute right-0 left-0 z-30 mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
                      {filteredProducts.map((p) => (
                        <button
                          key={p.ma_hh}
                          type="button"
                          onMouseDown={() => addProductToImport(p)}
                          className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition hover:bg-emerald-50"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-medium text-slate-900">{p.ten_hh}</div>
                            <div className="text-xs text-slate-500">
                              {p.ma_vach ? `MV: ${p.ma_vach} · ` : ''}
                              Tồn: {p.so_luong_ton} {p.don_vi_co_so} · {p.ten_khu_vuc}
                            </div>
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                            <Plus className="h-3.5 w-3.5" />
                            Thêm
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleAddManualNewProduct}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100"
                >
                  <Plus className="h-4 w-4" />
                  Thêm SP mới bằng tay
                </button>
              </div>
            </div>

            {items.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-12 text-center">
                <PackagePlus className="mb-3 h-10 w-10 text-slate-300" />
                <p className="text-sm font-medium text-slate-600">
                  Chưa có sản phẩm nào trong phiếu nhập
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Quét mã vạch, tìm sản phẩm ở ô phía trên hoặc bấm &quot;Tải lên hóa đơn PDF&quot;.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1180px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                      <th className="px-3 py-3">Sản phẩm / Phân loại</th>
                      <th className="px-3 py-3">Đơn vị &amp; Quy đổi</th>
                      <th className="px-3 py-3 text-right">Số lượng</th>
                      <th className="px-3 py-3 text-right">Giá nhập &amp; Giá bán</th>
                      <th className="px-3 py-3">Hạn sử dụng</th>
                      <th className="px-3 py-3">Phân khu kho</th>
                      <th className="px-3 py-3 text-right">Thành tiền</th>
                      <th className="px-3 py-3 text-center">Xóa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((row) => {
                      const baseQty = Number(row.so_luong || 0) * Number(row.he_so_quy_doi || 1);
                      const lineTotal = Number(row.so_luong || 0) * Number(row.gia_nhap || 0);
                      const isPriceEmpty =
                        row.gia_nhap === '' || row.gia_nhap === null || row.gia_nhap === undefined;
                      const isSellEmpty =
                        row.tao_moi &&
                        (row.gia_ban === '' || row.gia_ban === null || row.gia_ban === undefined);

                      return (
                        <tr
                          key={row.rowId}
                          className={
                            row.tao_moi
                              ? 'bg-indigo-50/35'
                              : !row.da_khop
                              ? 'bg-amber-50/60'
                              : 'hover:bg-slate-50/60'
                          }
                        >
                          {/* Cột 1: Sản phẩm (có sẵn hoặc + Tạo sản phẩm mới từ dòng này) */}
                          <td className="px-3 py-3 align-top">
                            {row.tao_moi ? (
                              <div className="w-68 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1 rounded-md bg-indigo-100 px-2 py-0.5 text-[11px] font-bold text-indigo-800">
                                    <Sparkles className="h-3 w-3" />
                                    + Tạo sản phẩm mới
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleRowCreateNew(row.rowId, false)}
                                    className="text-[11px] font-semibold text-slate-500 underline hover:text-slate-800"
                                  >
                                    Chọn SP có sẵn
                                  </button>
                                </div>

                                <input
                                  type="text"
                                  value={row.ten_hh}
                                  onChange={(e) =>
                                    handleUpdateRow(row.rowId, 'ten_hh', e.target.value)
                                  }
                                  maxLength={150}
                                  placeholder="Tên sản phẩm mới..."
                                  className="w-full rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 outline-none focus:border-indigo-500"
                                />

                                <select
                                  value={row.ma_loai || ''}
                                  onChange={(e) =>
                                    handleUpdateRow(row.rowId, 'ma_loai', e.target.value)
                                  }
                                  className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 ${
                                    !row.ma_loai
                                      ? 'border-amber-300 bg-amber-50 text-amber-900'
                                      : 'border-slate-200 bg-white text-slate-800'
                                  }`}
                                >
                                  <option value="">-- Chọn loại hàng * --</option>
                                  {categories.map((cat) => (
                                    <option key={cat.ma_loai} value={cat.ma_loai}>
                                      {cat.ten_loai} ({cat.co_han_su_dung ? 'Có HSD' : 'Lâu dài'})
                                    </option>
                                  ))}
                                </select>

                                <input
                                  type="text"
                                  value={row.ma_vach || ''}
                                  onChange={(e) =>
                                    handleUpdateRow(row.rowId, 'ma_vach', e.target.value)
                                  }
                                  maxLength={50}
                                  placeholder="Mã vạch (bỏ trống tự sinh)"
                                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-700 outline-none focus:border-indigo-500"
                                />
                              </div>
                            ) : row.fromPdf && !row.da_khop ? (
                              <div className="w-64 space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                                    <AlertTriangle className="h-3 w-3" />
                                    Chưa khớp PDF
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleRowCreateNew(row.rowId, true)}
                                    className="text-[11px] font-semibold text-indigo-600 underline hover:text-indigo-800"
                                  >
                                    + Tạo sản phẩm mới
                                  </button>
                                </div>
                                <div className="text-xs text-slate-600">{row.ten_tren_pdf}</div>
                                <select
                                  value={row.ma_hh || ''}
                                  onChange={(e) =>
                                    handleSelectProductForRow(row.rowId, e.target.value)
                                  }
                                  className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-emerald-500"
                                >
                                  <option value="">-- Chọn sản phẩm khớp --</option>
                                  {products.map((p) => (
                                    <option key={p.ma_hh} value={p.ma_hh}>
                                      {p.ten_hh}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            ) : (
                              <div>
                                <div className="font-semibold text-slate-900">{row.ten_hh}</div>
                                <div className="mt-0.5 text-xs text-slate-500">
                                  {row.ma_vach ? `MV: ${row.ma_vach}` : `Mã HH: #${row.ma_hh}`}
                                </div>
                                {row.fromPdf && row.ten_tren_pdf && (
                                  <div className="mt-0.5 text-[11px] text-indigo-600">
                                    PDF: {row.ten_tren_pdf}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Cột 2: Đơn vị nhập & Hệ số quy đổi */}
                          <td className="px-3 py-3 align-top">
                            {row.tao_moi ? (
                              <div className="w-40 space-y-1.5">
                                <input
                                  type="text"
                                  value={row.don_vi_nhap || ''}
                                  onChange={(e) =>
                                    handleUpdateRow(row.rowId, 'don_vi_nhap', e.target.value)
                                  }
                                  maxLength={30}
                                  placeholder="ĐVT nhập (Thùng, Bịch...)"
                                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-indigo-500"
                                />
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[11px] text-slate-500">Quy đổi:</span>
                                  <input
                                    type="number"
                                    min="1"
                                    step="1"
                                    value={row.he_so_quy_doi}
                                    onChange={(e) =>
                                      handleUpdateRow(row.rowId, 'he_so_quy_doi', e.target.value)
                                    }
                                    className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 text-right text-xs font-medium text-slate-800 outline-none focus:border-indigo-500"
                                  />
                                </div>
                                {Number(row.he_so_quy_doi || 1) > 1 && (
                                  <input
                                    type="text"
                                    value={row.don_vi_co_so || ''}
                                    onChange={(e) =>
                                      handleUpdateRow(row.rowId, 'don_vi_co_so', e.target.value)
                                    }
                                    maxLength={30}
                                    placeholder="ĐV cơ sở (Gói, Chai...)"
                                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-800 outline-none focus:border-indigo-500"
                                  />
                                )}
                              </div>
                            ) : (
                              <select
                                value={row.ma_dv}
                                onChange={(e) => handleUpdateRow(row.rowId, 'ma_dv', e.target.value)}
                                disabled={!row.ma_hh}
                                className="w-36 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800 outline-none focus:border-emerald-500 disabled:bg-slate-100"
                              >
                                {(row.tat_ca_don_vi || []).map((u) => (
                                  <option key={u.ma_dv} value={u.ma_dv}>
                                    {u.ten_dv} (x{u.he_so_quy_doi})
                                  </option>
                                ))}
                              </select>
                            )}
                          </td>

                          {/* Cột 3: Số lượng */}
                          <td className="px-3 py-3 text-right align-top">
                            <input
                              type="number"
                              min="0.01"
                              step="any"
                              value={row.so_luong}
                              onChange={(e) =>
                                handleUpdateRow(row.rowId, 'so_luong', e.target.value)
                              }
                              className="w-22 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-right text-sm font-medium text-slate-900 outline-none focus:border-emerald-500"
                            />
                            {(row.ma_hh || row.tao_moi) && (
                              <div className="mt-1 text-[11px] text-slate-500">
                                = {baseQty.toLocaleString('vi-VN')}{' '}
                                {row.tao_moi
                                  ? Number(row.he_so_quy_doi || 1) > 1
                                    ? row.don_vi_co_so || 'đv'
                                    : row.don_vi_nhap || 'đv'
                                  : row.don_vi_co_so}
                              </div>
                            )}
                          </td>

                          {/* Cột 4: Giá nhập & Giá bán (nếu là sản phẩm mới) */}
                          <td className="px-3 py-3 text-right align-top">
                            <div className="flex flex-col items-end gap-1.5">
                              <input
                                type="text"
                                inputMode="numeric"
                                placeholder="Giá nhập..."
                                value={formatCurrencyInputValue(row.gia_nhap)}
                                onChange={(e) =>
                                  handleUpdateRow(
                                    row.rowId,
                                    'gia_nhap',
                                    parseCurrencyInputValue(e.target.value)
                                  )
                                }
                                className={`w-34 rounded-lg border px-2.5 py-1.5 text-right text-sm font-medium outline-none transition ${
                                  isPriceEmpty
                                    ? 'border-amber-400 bg-amber-50/80 text-slate-900 ring-2 ring-amber-200 focus:border-amber-500'
                                    : 'border-slate-200 bg-white text-slate-900 focus:border-emerald-500'
                                }`}
                              />
                              {isPriceEmpty && (
                                <span className="text-[11px] font-medium text-amber-700">
                                  Bắt buộc nhập giá
                                </span>
                              )}

                              {row.tao_moi && (
                                <div className="w-34 space-y-1 border-t border-indigo-100 pt-1.5 text-right">
                                  <div className="text-[10px] font-semibold uppercase text-indigo-700">
                                    Giá bán ({row.don_vi_nhap || 'ĐV'})
                                  </div>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    placeholder="Giá bán..."
                                    value={formatCurrencyInputValue(row.gia_ban)}
                                    onChange={(e) =>
                                      handleUpdateRow(
                                        row.rowId,
                                        'gia_ban',
                                        parseCurrencyInputValue(e.target.value)
                                      )
                                    }
                                    className={`w-full rounded-lg border px-2.5 py-1 text-right text-xs font-semibold outline-none ${
                                      isSellEmpty
                                        ? 'border-amber-300 bg-amber-50 text-slate-900'
                                        : 'border-indigo-200 bg-white text-indigo-900 focus:border-indigo-500'
                                    }`}
                                  />
                                  {Number(row.he_so_quy_doi || 1) > 1 && (
                                    <div className="flex items-center justify-between gap-1 text-[10px] text-slate-500">
                                      <span>Lẻ:</span>
                                      <input
                                        type="text"
                                        inputMode="numeric"
                                        value={formatCurrencyInputValue(row.gia_ban_co_so)}
                                        onChange={(e) =>
                                          handleUpdateRow(
                                            row.rowId,
                                            'gia_ban_co_so',
                                            parseCurrencyInputValue(e.target.value)
                                          )
                                        }
                                        className="w-22 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-right text-[11px] text-slate-700"
                                      />
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          </td>

                          {/* Cột 5: Hạn sử dụng */}
                          <td className="px-3 py-3 align-top">
                            {row.co_han_su_dung ? (
                              <input
                                type="date"
                                value={row.han_su_dung}
                                onChange={(e) =>
                                  handleUpdateRow(row.rowId, 'han_su_dung', e.target.value)
                                }
                                required
                                className="w-36 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800 outline-none focus:border-emerald-500"
                              />
                            ) : (
                              <span className="inline-flex items-center rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-500">
                                Hàng lâu dài (Không HSD)
                              </span>
                            )}
                          </td>

                          {/* Cột 6: Phân khu kho */}
                          <td className="px-3 py-3 align-top">
                            <div className="relative">
                              <Warehouse className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                              <select
                                value={row.ma_khu_vuc}
                                onChange={(e) =>
                                  handleUpdateRow(row.rowId, 'ma_khu_vuc', e.target.value)
                                }
                                disabled={!row.ma_hh && !row.tao_moi}
                                className={`w-44 rounded-lg border py-1.5 pr-2 pl-8 text-sm outline-none focus:border-emerald-500 disabled:bg-slate-100 ${
                                  row.tao_moi && !row.ma_khu_vuc
                                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                                    : 'border-slate-200 bg-white text-slate-800'
                                }`}
                              >
                                <option value="">
                                  {row.tao_moi ? '-- Chọn khu vực * --' : '-- Giữ nguyên --'}
                                </option>
                                {warehouseAreas.map((kv) => (
                                  <option key={kv.ma_khu_vuc} value={kv.ma_khu_vuc}>
                                    {kv.ten_khu_vuc}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </td>

                          {/* Cột 7: Thành tiền */}
                          <td className="px-3 py-3 text-right align-top font-semibold text-slate-900">
                            {formatCurrency(lineTotal)}
                          </td>

                          {/* Cột 8: Xóa */}
                          <td className="px-3 py-3 text-center align-top">
                            <button
                              type="button"
                              onClick={() => handleRemoveRow(row.rowId)}
                              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                              title="Xóa dòng"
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
            )}

            {/* Footer tổng tiền & nút lưu */}
            <div className="mt-6 flex flex-col items-stretch justify-between gap-4 border-t border-slate-100 pt-5 sm:flex-row sm:items-center">
              <div className="text-sm text-slate-600">
                Tổng giá trị phiếu nhập:{' '}
                <span className="ml-1 text-xl font-bold text-emerald-700">
                  {formatCurrency(totalAmount)}
                </span>
              </div>

              <button
                type="submit"
                disabled={savingImport || items.length === 0}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {savingImport ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                {savingImport ? 'Đang lưu & cập nhật kho...' : 'Lưu & Nhập kho'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* TAB 2: LỊCH SỬ PHIẾU NHẬP */}
      {activeTab === 'history' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          {/* Bộ lọc */}
          <div className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Tìm mã phiếu, ghi chú, NCC..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-3 pl-9 text-sm text-slate-800 outline-none focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-100"
              />
            </div>

            <select
              value={filterNcc}
              onChange={(e) => setFilterNcc(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            >
              <option value="">Tất cả nhà cung cấp</option>
              {suppliers.map((ncc) => (
                <option key={ncc.ma_ncc} value={ncc.ma_ncc}>
                  {ncc.ten_ncc}
                </option>
              ))}
            </select>

            <input
              type="date"
              value={tuNgay}
              onChange={(e) => setTuNgay(e.target.value)}
              title="Từ ngày"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />

            <input
              type="date"
              value={denNgay}
              onChange={(e) => setDenNgay(e.target.value)}
              title="Đến ngày"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
          </div>

          {loadingReceipts ? (
            <div className="flex items-center justify-center py-12 text-sm text-slate-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-emerald-600" />
              Đang tải lịch sử phiếu nhập...
            </div>
          ) : receipts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-12 text-center text-sm text-slate-500">
              Chưa có phiếu nhập kho nào phù hợp với điều kiện lọc.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                    <th className="px-4 py-3">Mã phiếu</th>
                    <th className="px-4 py-3">Ngày nhập</th>
                    <th className="px-4 py-3">Nhà cung cấp</th>
                    <th className="px-4 py-3 text-center">Số mặt hàng</th>
                    <th className="px-4 py-3 text-right">Tổng tiền</th>
                    <th className="px-4 py-3">Ghi chú</th>
                    <th className="px-4 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {receipts.map((pn) => (
                    <tr key={pn.ma_pn} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-emerald-700">#{pn.ma_pn}</td>
                      <td className="px-4 py-3 text-slate-700">{formatDateTime(pn.ngay_nhap)}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{pn.ten_ncc}</td>
                      <td className="px-4 py-3 text-center">
                        <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                          {pn.so_mat_hang} dòng
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {formatCurrency(pn.tong_tien)}
                      </td>
                      <td className="max-w-xs truncate px-4 py-3 text-slate-500">
                        {pn.ghi_chu || '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleViewDetail(pn.ma_pn)}
                          disabled={loadingDetail}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Xem chi tiết
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modal Chi tiết Phiếu Nhập */}
      <ModalShell
        open={Boolean(detailReceipt)}
        title={detailReceipt ? `Chi tiết Phiếu nhập #${detailReceipt.ma_pn}` : ''}
        subtitle={
          detailReceipt
            ? `Ngày nhập: ${formatDateTime(detailReceipt.ngay_nhap)} · Người lập: ${detailReceipt.nguoi_lap}`
            : ''
        }
        onClose={() => setDetailReceipt(null)}
        maxWidth="max-w-5xl"
      >
        {detailReceipt && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-3">
              <div>
                <div className="text-xs text-slate-500">Nhà cung cấp</div>
                <div className="font-semibold text-slate-900">{detailReceipt.ten_ncc}</div>
                {detailReceipt.sdt_ncc && (
                  <div className="text-xs text-slate-500">SĐT: {detailReceipt.sdt_ncc}</div>
                )}
              </div>
              <div>
                <div className="text-xs text-slate-500">Ghi chú</div>
                <div className="font-medium text-slate-800">{detailReceipt.ghi_chu || '—'}</div>
              </div>
              <div className="sm:text-right">
                <div className="text-xs text-slate-500">Tổng giá trị</div>
                <div className="text-lg font-bold text-emerald-700">
                  {formatCurrency(detailReceipt.tong_tien)}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                    <th className="px-3 py-2.5">Mã lô</th>
                    <th className="px-3 py-2.5">Sản phẩm</th>
                    <th className="px-3 py-2.5">Đơn vị nhập</th>
                    <th className="px-3 py-2.5 text-right">SL nhập</th>
                    <th className="px-3 py-2.5 text-right">Giá nhập</th>
                    <th className="px-3 py-2.5">Hạn sử dụng</th>
                    <th className="px-3 py-2.5">Khu vực kho</th>
                    <th className="px-3 py-2.5 text-right">Còn lại (cơ sở)</th>
                    <th className="px-3 py-2.5 text-right">Thành tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(detailReceipt.chi_tiet || []).map((ct) => (
                    <tr key={ct.ma_ctpn}>
                      <td className="px-3 py-2.5 font-mono text-xs text-slate-500">#{ct.ma_ctpn}</td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-slate-900">{ct.ten_hh}</div>
                        {ct.ma_vach && (
                          <div className="text-xs text-slate-400">MV: {ct.ma_vach}</div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">
                        {ct.ten_dv} (x{ct.he_so_quy_doi})
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium text-slate-900">
                        {ct.so_luong.toLocaleString('vi-VN')}
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-700">
                        {formatCurrency(ct.gia_nhap)}
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">
                        {ct.han_su_dung ? formatDateOnly(ct.han_su_dung) : 'Không HSD'}
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">{ct.ten_khu_vuc}</td>
                      <td className="px-3 py-2.5 text-right font-semibold text-emerald-700">
                        {ct.so_luong_con_lai.toLocaleString('vi-VN')} {ct.don_vi_co_so}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-slate-900">
                        {formatCurrency(ct.thanh_tien)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </ModalShell>

      {/* Modal Xác nhận Xóa toàn bộ */}
      <ModalShell
        open={clearConfirmOpen}
        title="Xác nhận xóa toàn bộ phiếu đang soạn"
        subtitle="Thao tác này sẽ dọn sạch danh sách hàng hóa, thông tin nhà cung cấp tạm và bản nháp đã lưu."
        onClose={() => setClearConfirmOpen(false)}
        maxWidth="max-w-md"
      >
        <div className="space-y-5">
          <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <p>
              Bạn có chắc chắn muốn xóa toàn bộ <strong>{items.length}</strong> dòng hàng hóa và nhập lại từ đầu không?
            </p>
          </div>
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setClearConfirmOpen(false)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleConfirmClearAll}
              className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
            >
              Xóa toàn bộ
            </button>
          </div>
        </div>
      </ModalShell>
    </div>
  );
}
