import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  Barcode,
  Boxes,
  CheckCircle2,
  ChevronDown,
  Clock,
  Eye,
  ImagePlus,
  Layers,
  Package,
  Pencil,
  Plus,
  Power,
  PowerOff,
  Search,
  Tag,
  Trash2,
  Warehouse,
  X,
} from 'lucide-react';
import { khuVucKhoService, loaiHangService, sanPhamService } from '../services/api';

const INITIAL_CATEGORY_FORM = {
  ten_loai: '',
  co_han_su_dung: true,
  mo_ta: '',
};

const INITIAL_PRODUCT_FORM = {
  ten_hh: '',
  ma_vach: '',
  ma_loai: '',
  ma_khu_vuc: '',
  don_vi_co_so: '',
  gia_nhap: '',
  don_gia: '',
  ton_toi_thieu: '0',
  trang_thai: 'DANG_BAN',
  don_vi_quy_doi: [],
};

function formatCurrency(value) {
  return `${Number(value || 0).toLocaleString('vi-VN')} đ`;
}

function formatStockQuantity(baseQty, factor = 1) {
  const qty = Number(baseQty || 0);
  const safeFactor = Number(factor || 1);
  const converted = safeFactor > 1 ? qty / safeFactor : qty;
  if (Number.isInteger(converted)) {
    return converted.toLocaleString('vi-VN');
  }
  return Number(converted.toFixed(2)).toLocaleString('vi-VN');
}

function getProductUnits(item) {
  if (Array.isArray(item.tat_ca_don_vi) && item.tat_ca_don_vi.length > 0) {
    return item.tat_ca_don_vi;
  }
  return [
    {
      ma_dv: item.ma_dv_co_so || 'base',
      ten_dv: item.don_vi_co_so || 'Đơn vị',
      he_so_quy_doi: 1,
      gia_ban: Number(item.don_gia || 0),
      la_don_vi_co_so: true,
    },
  ];
}

function formatConversionUnitLabel(tenDv, heSo) {
  const raw = String(tenDv || '').trim();
  const cleanName = raw.replace(/\s*\(\s*\d+[^)]*\)\s*$/, '').trim() || raw;
  return `${cleanName} (${heSo})`;
}

function ModalShell({ open, title, subtitle, onClose, maxWidth = 'max-w-lg', children }) {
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

export default function HangHoaPage() {
  const [activeTab, setActiveTab] = useState('products');
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  // --- Dữ liệu danh mục dùng chung ---
  const [categories, setCategories] = useState([]);
  const [warehouseAreas, setWarehouseAreas] = useState([]);

  // --- Tab 1: Sản phẩm ---
  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productSearch, setProductSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedWarehouseArea, setSelectedWarehouseArea] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [selectedUnitByProduct, setSelectedUnitByProduct] = useState({});
  const [actionMenu, setActionMenu] = useState(null);
  const [detailProduct, setDetailProduct] = useState(null);

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [productForm, setProductForm] = useState(INITIAL_PRODUCT_FORM);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [removeExistingImage, setRemoveExistingImage] = useState(false);
  const [productFormError, setProductFormError] = useState('');
  const [savingProduct, setSavingProduct] = useState(false);
  const [togglingId, setTogglingId] = useState(null);

  // --- Tab 2: Loại hàng ---
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [categorySearch, setCategorySearch] = useState('');
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [categoryForm, setCategoryForm] = useState(INITIAL_CATEGORY_FORM);
  const [categoryFormError, setCategoryFormError] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);

  // --- Xác nhận xóa ---
  const [deleteTarget, setDeleteTarget] = useState(null); // { kind: 'product' | 'category', item }
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  const showToast = (type, message) => {
    setFeedback({ type, message });
  };

  const fetchCategories = useCallback(async (searchKeyword = '') => {
    setLoadingCategories(true);
    try {
      const res = await loaiHangService.getAll({ search: searchKeyword.trim() });
      setCategories(res?.data || []);
    } catch (err) {
      showToast('error', err?.response?.data?.message || 'Không thể tải danh sách loại hàng.');
    } finally {
      setLoadingCategories(false);
    }
  }, []);

  const fetchWarehouseAreas = useCallback(async () => {
    try {
      const res = await khuVucKhoService.getAll();
      setWarehouseAreas(res?.data || []);
    } catch {
      setWarehouseAreas([]);
    }
  }, []);

  const fetchProducts = useCallback(async () => {
    setLoadingProducts(true);
    try {
      const res = await sanPhamService.getAll({
        search: productSearch.trim(),
        ma_loai: selectedCategory === 'ALL' ? '' : selectedCategory,
        ma_khu_vuc: selectedWarehouseArea === 'ALL' ? '' : selectedWarehouseArea,
        trang_thai: selectedStatus === 'ALL' ? '' : selectedStatus,
      });
      setProducts(res?.data || []);
    } catch (err) {
      showToast('error', err?.response?.data?.message || 'Không thể tải danh sách sản phẩm.');
    } finally {
      setLoadingProducts(false);
    }
  }, [productSearch, selectedCategory, selectedWarehouseArea, selectedStatus]);

  useEffect(() => {
    fetchWarehouseAreas();
  }, [fetchWarehouseAreas]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchCategories(activeTab === 'categories' ? categorySearch : '');
    }, 200);
    return () => clearTimeout(timer);
  }, [activeTab, categorySearch, fetchCategories]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchProducts();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchProducts]);

  // Cleanup object URL khi đóng modal hoặc đổi ảnh
  useEffect(() => {
    return () => {
      if (imagePreview && imagePreview.startsWith('blob:')) {
        URL.revokeObjectURL(imagePreview);
      }
    };
  }, [imagePreview]);

  // Đóng dropdown thao tác khi click ra ngoài, cuộn trang hoặc nhấn Escape
  useEffect(() => {
    if (!actionMenu) return undefined;

    const handleClose = (e) => {
      if (e.type === 'keydown' && e.key !== 'Escape') return;
      if (e.type === 'mousedown') {
        const target = e.target;
        if (target?.closest?.('[data-action-menu]') || target?.closest?.('[data-action-trigger]')) {
          return;
        }
      }
      setActionMenu(null);
    };

    window.addEventListener('mousedown', handleClose);
    window.addEventListener('keydown', handleClose);
    window.addEventListener('scroll', handleClose, true);
    return () => {
      window.removeEventListener('mousedown', handleClose);
      window.removeEventListener('keydown', handleClose);
      window.removeEventListener('scroll', handleClose, true);
    };
  }, [actionMenu]);

  const handleSelectUnit = (maHh, maDv) => {
    setSelectedUnitByProduct((prev) => ({
      ...prev,
      [maHh]: maDv,
    }));
  };

  const handleToggleActionMenu = (e, item) => {
    e.stopPropagation();
    if (actionMenu?.item?.ma_hh === item.ma_hh) {
      setActionMenu(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const openUpward = window.innerHeight - rect.bottom < 220;
    setActionMenu({
      item,
      top: openUpward ? undefined : rect.bottom + 6,
      bottom: openUpward ? window.innerHeight - rect.top + 6 : undefined,
      right: Math.max(12, window.innerWidth - rect.right),
    });
  };

  const activeProductCount = useMemo(
    () => products.filter((p) => p.trang_thai === 'DANG_BAN').length,
    [products]
  );

  // --- Handlers Sản phẩm ---
  const openCreateProduct = () => {
    setEditingProduct(null);
    setProductForm({
      ...INITIAL_PRODUCT_FORM,
      ma_loai: categories[0]?.ma_loai ? String(categories[0].ma_loai) : '',
      ma_khu_vuc: warehouseAreas[0]?.ma_khu_vuc ? String(warehouseAreas[0].ma_khu_vuc) : '',
    });
    setImageFile(null);
    setImagePreview('');
    setRemoveExistingImage(false);
    setProductFormError('');
    setProductModalOpen(true);
  };

  const openEditProduct = (item) => {
    setEditingProduct(item);
    setProductForm({
      ten_hh: item.ten_hh || '',
      ma_vach: item.ma_vach || '',
      ma_loai: item.ma_loai ? String(item.ma_loai) : '',
      ma_khu_vuc: item.ma_khu_vuc ? String(item.ma_khu_vuc) : '',
      don_vi_co_so: item.don_vi_co_so || '',
      gia_nhap: String(item.gia_nhap ?? 0),
      don_gia: String(item.don_gia ?? 0),
      ton_toi_thieu: String(item.ton_toi_thieu ?? 0),
      trang_thai: item.trang_thai || 'DANG_BAN',
      don_vi_quy_doi: (item.don_vi_quy_doi || []).map((u) => ({
        ma_dv: u.ma_dv,
        ten_dv: u.ten_dv,
        he_so_quy_doi: String(u.he_so_quy_doi),
        gia_ban: String(u.gia_ban),
      })),
    });
    setImageFile(null);
    setImagePreview(item.hinh_anh || '');
    setRemoveExistingImage(false);
    setProductFormError('');
    setProductModalOpen(true);
  };

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (imagePreview && imagePreview.startsWith('blob:')) {
      URL.revokeObjectURL(imagePreview);
    }
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    setRemoveExistingImage(false);
  };

  const handleClearImage = () => {
    if (imagePreview && imagePreview.startsWith('blob:')) {
      URL.revokeObjectURL(imagePreview);
    }
    setImageFile(null);
    setImagePreview('');
    setRemoveExistingImage(true);
  };

  const handleAddConversionUnit = () => {
    setProductForm((prev) => ({
      ...prev,
      don_vi_quy_doi: [
        ...prev.don_vi_quy_doi,
        { ten_dv: '', he_so_quy_doi: '', gia_ban: '' },
      ],
    }));
  };

  const handleConversionUnitChange = (index, field, value) => {
    setProductForm((prev) => {
      const updated = [...prev.don_vi_quy_doi];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, don_vi_quy_doi: updated };
    });
  };

  const handleRemoveConversionUnit = (index) => {
    setProductForm((prev) => ({
      ...prev,
      don_vi_quy_doi: prev.don_vi_quy_doi.filter((_, i) => i !== index),
    }));
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setProductFormError('');

    if (!productForm.ten_hh.trim()) {
      setProductFormError('Vui lòng nhập tên sản phẩm.');
      return;
    }
    if (!productForm.ma_loai) {
      setProductFormError('Vui lòng chọn loại hàng (hãy tạo loại hàng ở Tab 2 nếu chưa có).');
      return;
    }
    if (!productForm.ma_khu_vuc) {
      setProductFormError('Vui lòng chọn khu vực kho.');
      return;
    }
    if (!productForm.don_vi_co_so.trim()) {
      setProductFormError('Vui lòng nhập đơn vị tính cơ bản.');
      return;
    }
    if (productForm.don_gia === '' || Number(productForm.don_gia) < 0) {
      setProductFormError('Vui lòng nhập giá bán hợp lệ.');
      return;
    }

    for (const u of productForm.don_vi_quy_doi) {
      if (!u.ten_dv.trim()) {
        setProductFormError('Tên đơn vị quy đổi không được để trống.');
        return;
      }
      if (!Number(u.he_so_quy_doi) || Number(u.he_so_quy_doi) <= 1) {
        setProductFormError(`Hệ số quy đổi của "${u.ten_dv}" phải lớn hơn 1.`);
        return;
      }
      if (u.gia_ban === '' || Number(u.gia_ban) < 0) {
        setProductFormError(`Giá bán của đơn vị "${u.ten_dv}" không hợp lệ.`);
        return;
      }
    }

    setSavingProduct(true);
    try {
      const formData = new FormData();
      formData.append('ten_hh', productForm.ten_hh.trim());
      formData.append('ma_vach', productForm.ma_vach.trim());
      formData.append('ma_loai', productForm.ma_loai);
      formData.append('ma_khu_vuc', productForm.ma_khu_vuc);
      formData.append('don_vi_co_so', productForm.don_vi_co_so.trim());
      formData.append('gia_nhap', productForm.gia_nhap === '' ? '0' : productForm.gia_nhap);
      formData.append('don_gia', productForm.don_gia);
      formData.append('ton_toi_thieu', productForm.ton_toi_thieu === '' ? '0' : productForm.ton_toi_thieu);
      formData.append('trang_thai', productForm.trang_thai);
      formData.append(
        'don_vi_quy_doi',
        JSON.stringify(
          productForm.don_vi_quy_doi.map((u) => ({
            ...(u.ma_dv ? { ma_dv: u.ma_dv } : {}),
            ten_dv: u.ten_dv.trim(),
            he_so_quy_doi: Number(u.he_so_quy_doi),
            gia_ban: Number(u.gia_ban),
          }))
        )
      );

      if (imageFile) {
        formData.append('hinh_anh', imageFile);
      } else if (removeExistingImage) {
        formData.append('xoa_hinh_anh', 'true');
      }

      const res = editingProduct
        ? await sanPhamService.update(editingProduct.ma_hh, formData)
        : await sanPhamService.create(formData);

      setProductModalOpen(false);
      showToast('success', res?.message || 'Lưu sản phẩm thành công.');
      fetchProducts();
      fetchCategories('');
    } catch (err) {
      setProductFormError(err?.response?.data?.message || 'Không thể lưu thông tin sản phẩm.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleToggleProductStatus = async (item) => {
    const nextStatus = item.trang_thai === 'DANG_BAN' ? 'NGUNG_BAN' : 'DANG_BAN';
    setTogglingId(item.ma_hh);
    try {
      const res = await sanPhamService.toggleStatus(item.ma_hh, nextStatus);
      showToast('success', res?.message || 'Đã cập nhật trạng thái sản phẩm.');
      fetchProducts();
    } catch (err) {
      showToast('error', err?.response?.data?.message || 'Không thể đổi trạng thái sản phẩm.');
    } finally {
      setTogglingId(null);
    }
  };

  // --- Handlers Loại hàng ---
  const openCreateCategory = () => {
    setEditingCategory(null);
    setCategoryForm(INITIAL_CATEGORY_FORM);
    setCategoryFormError('');
    setCategoryModalOpen(true);
  };

  const openEditCategory = (item) => {
    setEditingCategory(item);
    setCategoryForm({
      ten_loai: item.ten_loai || '',
      co_han_su_dung: Boolean(item.co_han_su_dung),
      mo_ta: item.mo_ta || '',
    });
    setCategoryFormError('');
    setCategoryModalOpen(true);
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    setCategoryFormError('');

    if (!categoryForm.ten_loai.trim()) {
      setCategoryFormError('Vui lòng nhập tên loại hàng.');
      return;
    }

    setSavingCategory(true);
    try {
      const payload = {
        ten_loai: categoryForm.ten_loai.trim(),
        co_han_su_dung: Boolean(categoryForm.co_han_su_dung),
        mo_ta: categoryForm.mo_ta.trim(),
      };

      const res = editingCategory
        ? await loaiHangService.update(editingCategory.ma_loai, payload)
        : await loaiHangService.create(payload);

      setCategoryModalOpen(false);
      showToast('success', res?.message || 'Lưu loại hàng thành công.');
      fetchCategories(activeTab === 'categories' ? categorySearch : '');
      fetchProducts();
    } catch (err) {
      setCategoryFormError(err?.response?.data?.message || 'Không thể lưu thông tin loại hàng.');
    } finally {
      setSavingCategory(false);
    }
  };

  // --- Handlers Xóa ---
  const openDeleteConfirm = (kind, item) => {
    setDeleteTarget({ kind, item });
    setDeleteError('');
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteError('');
    setDeleting(true);

    try {
      let res;
      if (deleteTarget.kind === 'product') {
        res = await sanPhamService.remove(deleteTarget.item.ma_hh);
        fetchProducts();
        fetchCategories('');
      } else {
        res = await loaiHangService.remove(deleteTarget.item.ma_loai);
        fetchCategories(activeTab === 'categories' ? categorySearch : '');
      }

      setDeleteTarget(null);
      showToast('success', res?.message || 'Đã xóa dữ liệu thành công.');
    } catch (err) {
      setDeleteError(
        err?.response?.data?.message || 'Không thể xóa mục này do đang có dữ liệu liên kết.'
      );
    } finally {
      setDeleting(false);
    }
  };

  const selectedCategoryObj = categories.find(
    (c) => String(c.ma_loai) === String(productForm.ma_loai)
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              <Package className="h-3.5 w-3.5" />
              Quản lý Danh mục Hàng hóa
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
              Hàng hóa & Loại hàng
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Quản lý danh mục sản phẩm, mã vạch, hình ảnh, giá nhập/bán, đơn vị quy đổi và phân loại hạn sử dụng.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-center">
              <p className="text-xs font-medium text-slate-500">Tổng sản phẩm</p>
              <p className="text-lg font-bold text-slate-900">{products.length}</p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-center">
              <p className="text-xs font-medium text-emerald-700">Đang bán</p>
              <p className="text-lg font-bold text-emerald-700">{activeProductCount}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-center">
              <p className="text-xs font-medium text-slate-500">Loại hàng</p>
              <p className="text-lg font-bold text-slate-900">{categories.length}</p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() => setActiveTab('products')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'products'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Package className="h-4 w-4" />
            Danh sách Sản phẩm
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('categories')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'categories'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Layers className="h-4 w-4" />
            Loại hàng
          </button>
        </div>
      </section>

      {/* Thông báo phản hồi */}
      {feedback.message && (
        <div
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${
            feedback.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          <div className="flex items-center gap-2.5">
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
            className="rounded-lg p-1 opacity-70 transition hover:bg-black/5 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* TAB 1: DANH SÁCH SẢN PHẨM */}
      {activeTab === 'products' && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-3">
              <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Tìm theo tên sản phẩm hoặc mã vạch..."
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3.5 pl-10 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-700 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              >
                <option value="ALL">Tất cả loại hàng</option>
                {categories.map((cat) => (
                  <option key={cat.ma_loai} value={cat.ma_loai}>
                    {cat.ten_loai}
                  </option>
                ))}
              </select>

              <select
                value={selectedWarehouseArea}
                onChange={(e) => setSelectedWarehouseArea(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-700 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              >
                <option value="ALL">Tất cả khu vực kho</option>
                {warehouseAreas.map((area) => (
                  <option key={area.ma_khu_vuc} value={area.ma_khu_vuc}>
                    {area.ten_khu_vuc}
                  </option>
                ))}
              </select>

              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-700 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="DANG_BAN">Đang bán</option>
                <option value="NGUNG_BAN">Ngừng bán</option>
              </select>
            </div>

            <button
              type="button"
              onClick={openCreateProduct}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" />
              Thêm sản phẩm
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="table-fixed w-full min-w-[1160px] divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                <tr>
                  <th className="w-[320px] px-4 py-3">Sản phẩm</th>
                  <th className="w-[180px] px-4 py-3">Loại hàng</th>
                  <th className="w-[155px] px-4 py-3">Đơn vị & Quy đổi</th>
                  <th className="w-[110px] px-4 py-3 text-right">Giá nhập</th>
                  <th className="w-[120px] px-4 py-3 text-right">Giá bán</th>
                  <th className="w-[150px] px-4 py-3 text-center">Tồn kho</th>
                  <th className="w-[110px] px-4 py-3 text-center">Trạng thái</th>
                  <th className="w-[115px] px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {loadingProducts ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                      Đang tải danh sách sản phẩm...
                    </td>
                  </tr>
                ) : products.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                      Chưa có sản phẩm phù hợp. Hãy nhấn <strong>Thêm sản phẩm</strong> để tạo mới.
                    </td>
                  </tr>
                ) : (
                  products.map((item) => {
                    const isLowStock = item.so_luong_ton <= item.ton_toi_thieu;
                    const isActive = item.trang_thai === 'DANG_BAN';
                    const allUnits = getProductUnits(item);
                    const baseUnit = allUnits.find((u) => u.la_don_vi_co_so) || allUnits[0];
                    const selectedUnitId = selectedUnitByProduct[item.ma_hh] ?? baseUnit?.ma_dv;
                    const activeUnit =
                      allUnits.find((u) => String(u.ma_dv) === String(selectedUnitId)) || baseUnit;
                    const isBaseUnitSelected = Boolean(activeUnit?.la_don_vi_co_so);

                    return (
                      <tr key={item.ma_hh} className="transition hover:bg-slate-50/80">
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            {item.hinh_anh ? (
                              <img
                                src={item.hinh_anh}
                                alt={item.ten_hh}
                                className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 object-cover"
                              />
                            ) : (
                              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-400">
                                <Package className="h-5 w-5" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900">{item.ten_hh}</p>
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">
                                  <Barcode className="h-3 w-3 text-slate-400" />
                                  {item.ma_vach || `SP#${item.ma_hh}`}
                                </span>
                                <span className="inline-flex items-center gap-1 text-slate-500">
                                  <Warehouse className="h-3 w-3 text-slate-400" />
                                  {item.ten_khu_vuc}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                              <Tag className="h-3 w-3 text-slate-500" />
                              {item.ten_loai}
                            </span>
                            <div>
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                  item.co_han_su_dung
                                    ? 'bg-amber-50 text-amber-700'
                                    : 'bg-sky-50 text-sky-700'
                                }`}
                              >
                                <Clock className="h-3 w-3" />
                                {item.co_han_su_dung ? 'Có hạn sử dụng' : 'Lâu dài'}
                              </span>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex w-fit min-w-[125px] flex-col items-stretch gap-1.5">
                            {allUnits.map((u) => {
                              const isSelected = String(u.ma_dv) === String(activeUnit?.ma_dv);
                              return (
                                <button
                                  key={u.ma_dv}
                                  type="button"
                                  onClick={() => handleSelectUnit(item.ma_hh, u.ma_dv)}
                                  className={`w-full rounded-lg border px-2.5 py-1 text-left text-xs font-semibold transition ${
                                    isSelected
                                      ? 'border-emerald-600 bg-emerald-600 text-white shadow-2xs'
                                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/70 hover:text-emerald-800'
                                  }`}
                                >
                                  {u.la_don_vi_co_so ? (
                                    <span className="flex items-center justify-between gap-1.5">
                                      <span className="inline-flex items-center gap-1.5">
                                        <span
                                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                            isSelected ? 'bg-white' : 'bg-emerald-500'
                                          }`}
                                        />
                                        <span>{u.ten_dv}</span>
                                      </span>
                                      <span
                                        className={`rounded px-1 py-0.5 text-[10px] font-medium ${
                                          isSelected
                                            ? 'bg-white/20 text-white'
                                            : 'bg-emerald-50 text-emerald-700'
                                        }`}
                                      >
                                        Cơ bản
                                      </span>
                                    </span>
                                  ) : (
                                    formatConversionUnitLabel(u.ten_dv, u.he_so_quy_doi)
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 text-right whitespace-nowrap tabular-nums">
                          <span className="text-sm font-medium text-slate-700">
                            {formatCurrency(item.gia_nhap)}
                          </span>
                        </td>

                        <td className="px-4 py-3.5 text-right whitespace-nowrap tabular-nums">
                          <div className="min-h-[42px] flex flex-col justify-center">
                            <p className="text-sm font-bold text-emerald-700">
                              {formatCurrency(activeUnit?.gia_ban ?? item.don_gia)}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              / {activeUnit?.ten_dv || item.don_vi_co_so}
                            </p>
                          </div>
                        </td>

                        <td className="px-4 py-3.5 text-center whitespace-nowrap tabular-nums">
                          <div className="min-h-[42px] flex flex-col items-center justify-center">
                            <span
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-0.5 text-xs font-bold ${
                                isLowStock
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-800'
                              }`}
                            >
                              <Boxes className="h-3 w-3" />
                              {formatStockQuantity(item.so_luong_ton, activeUnit?.he_so_quy_doi)}{' '}
                              {activeUnit?.ten_dv || item.don_vi_co_so}
                            </span>
                            <span
                              className={`mt-0.5 text-[11px] leading-4 font-medium ${
                                !isBaseUnitSelected
                                  ? 'text-slate-500'
                                  : 'opacity-0 select-none'
                              }`}
                              aria-hidden={isBaseUnitSelected}
                            >
                              ({Number(item.so_luong_ton || 0).toLocaleString('vi-VN')}{' '}
                              {baseUnit?.ten_dv || item.don_vi_co_so})
                            </span>
                            <span className="mt-0.5 text-[11px] leading-4 text-slate-400">
                              Tối thiểu: {item.ton_toi_thieu}
                            </span>
                          </div>
                        </td>

                        <td className="px-4 py-3.5 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                              isActive
                                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                                : 'bg-slate-100 text-slate-600 ring-1 ring-slate-200'
                            }`}
                          >
                            {isActive ? 'Đang bán' : 'Ngừng bán'}
                          </span>
                        </td>

                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            data-action-trigger="true"
                            onClick={(e) => handleToggleActionMenu(e, item)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-emerald-300 hover:bg-slate-50"
                          >
                            Thao tác
                            <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {actionMenu && (
            <div
              data-action-menu="true"
              style={{
                top: actionMenu.top !== undefined ? `${actionMenu.top}px` : undefined,
                bottom: actionMenu.bottom !== undefined ? `${actionMenu.bottom}px` : undefined,
                right: `${actionMenu.right}px`,
              }}
              className="fixed z-40 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg"
            >
              <button
                type="button"
                onClick={() => {
                  setDetailProduct(actionMenu.item);
                  setActionMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                <Eye className="h-3.5 w-3.5 text-slate-500" />
                Xem chi tiết / Đơn vị
              </button>
              <button
                type="button"
                onClick={() => {
                  openEditProduct(actionMenu.item);
                  setActionMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                <Pencil className="h-3.5 w-3.5 text-slate-500" />
                Sửa thông tin
              </button>
              <button
                type="button"
                disabled={togglingId === actionMenu.item.ma_hh}
                onClick={() => {
                  const target = actionMenu.item;
                  setActionMenu(null);
                  handleToggleProductStatus(target);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
              >
                {actionMenu.item.trang_thai === 'DANG_BAN' ? (
                  <>
                    <PowerOff className="h-3.5 w-3.5 text-amber-600" />
                    Ngừng bán
                  </>
                ) : (
                  <>
                    <Power className="h-3.5 w-3.5 text-emerald-600" />
                    Mở bán lại
                  </>
                )}
              </button>
              <div className="my-1 border-t border-slate-100" />
              <button
                type="button"
                onClick={() => {
                  const target = actionMenu.item;
                  setActionMenu(null);
                  openDeleteConfirm('product', target);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Xóa sản phẩm
              </button>
            </div>
          )}
        </section>
      )}

      {/* TAB 2: LOẠI HÀNG */}
      {activeTab === 'categories' && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={categorySearch}
                onChange={(e) => setCategorySearch(e.target.value)}
                placeholder="Tìm tên loại hàng, mô tả..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3.5 pl-10 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <button
              type="button"
              onClick={openCreateCategory}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" />
              Thêm loại hàng
            </button>
          </div>

          {loadingCategories ? (
            <div className="rounded-xl border border-slate-200 py-12 text-center text-sm text-slate-500">
              Đang tải danh sách loại hàng...
            </div>
          ) : categories.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 py-12 text-center text-sm text-slate-500">
              Chưa có loại hàng nào. Hãy nhấn <strong>Thêm loại hàng</strong> để tạo mới.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {categories.map((cat) => (
                <div
                  key={cat.ma_loai}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/50 p-4 transition hover:border-emerald-300 hover:bg-white hover:shadow-xs"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                          <Layers className="h-5 w-5" />
                        </div>
                        <div>
                          <span className="font-mono text-xs font-semibold text-slate-400">
                            Loại #{cat.ma_loai}
                          </span>
                          <h3 className="text-base font-bold text-slate-900">{cat.ten_loai}</h3>
                        </div>
                      </div>

                      <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200">
                        <Package className="h-3.5 w-3.5 text-emerald-600" />
                        {cat.so_san_pham ?? 0} SP
                      </span>
                    </div>

                    <div className="mt-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          cat.co_han_su_dung
                            ? 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'
                            : 'bg-sky-50 text-sky-700 ring-1 ring-sky-200'
                        }`}
                      >
                        <Clock className="h-3 w-3" />
                        {cat.co_han_su_dung ? 'Có hạn sử dụng' : 'Hàng lâu dài'}
                      </span>
                    </div>

                    <p className="mt-2.5 text-sm text-slate-600">
                      {cat.mo_ta || <span className="text-slate-400 italic">Không có mô tả</span>}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-end gap-2 border-t border-slate-200/80 pt-3">
                    <button
                      type="button"
                      onClick={() => openEditCategory(cat)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Sửa
                    </button>
                    <button
                      type="button"
                      onClick={() => openDeleteConfirm('category', cat)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Xóa
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* MODAL THÊM / SỬA SẢN PHẨM */}
      <ModalShell
        open={productModalOpen}
        title={editingProduct ? 'Cập nhật sản phẩm' : 'Thêm sản phẩm mới'}
        subtitle="Nhập thông tin chi tiết, giá bán và đơn vị quy đổi của sản phẩm."
        onClose={() => setProductModalOpen(false)}
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleSaveProduct} className="space-y-5">
          {productFormError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{productFormError}</span>
            </div>
          )}

          {warehouseAreas.length === 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Chưa có khu vực kho nào. Vui lòng tạo ít nhất 1 khu vực tại{' '}
                <Link to="/suppliers" className="font-semibold underline">
                  Nhà cung cấp & Kho
                </Link>{' '}
                trước khi thêm sản phẩm.
              </span>
            </div>
          )}

          {/* Ảnh sản phẩm + Thông tin chính */}
          <div className="grid gap-5 md:grid-cols-[180px_1fr]">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Hình ảnh sản phẩm
              </label>
              <div className="flex flex-col items-center gap-2.5 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-3">
                {imagePreview ? (
                  <img
                    src={imagePreview}
                    alt="Xem trước"
                    className="h-32 w-full rounded-xl object-cover"
                  />
                ) : (
                  <div className="flex h-32 w-full flex-col items-center justify-center gap-1.5 text-slate-400">
                    <ImagePlus className="h-8 w-8" />
                    <span className="text-xs">Chưa có ảnh</span>
                  </div>
                )}

                <div className="flex w-full gap-1.5">
                  <label className="flex-1 cursor-pointer rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-center text-xs font-semibold text-slate-700 transition hover:bg-slate-100">
                    Chọn ảnh
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={handleImageChange}
                      className="hidden"
                    />
                  </label>
                  {imagePreview && (
                    <button
                      type="button"
                      onClick={handleClearImage}
                      className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-100"
                    >
                      Gỡ
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Tên sản phẩm <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={productForm.ten_hh}
                  onChange={(e) => setProductForm((p) => ({ ...p, ten_hh: e.target.value }))}
                  placeholder="VD: Nước ngọt Coca Cola 330ml"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                  required
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Mã vạch (Barcode)
                </label>
                <input
                  type="text"
                  value={productForm.ma_vach}
                  onChange={(e) => setProductForm((p) => ({ ...p, ma_vach: e.target.value }))}
                  placeholder="VD: 8935049500124"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Trạng thái kinh doanh
                </label>
                <select
                  value={productForm.trang_thai}
                  onChange={(e) => setProductForm((p) => ({ ...p, trang_thai: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                >
                  <option value="DANG_BAN">Đang bán</option>
                  <option value="NGUNG_BAN">Ngừng bán</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Loại hàng <span className="text-rose-500">*</span>
                </label>
                <select
                  value={productForm.ma_loai}
                  onChange={(e) => setProductForm((p) => ({ ...p, ma_loai: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                  required
                >
                  <option value="">-- Chọn loại hàng --</option>
                  {categories.map((cat) => (
                    <option key={cat.ma_loai} value={cat.ma_loai}>
                      {cat.ten_loai} ({cat.co_han_su_dung ? 'Có HSD' : 'Lâu dài'})
                    </option>
                  ))}
                </select>
                {selectedCategoryObj && (
                  <p className="mt-1 text-xs text-slate-500">
                    Đặc tính:{' '}
                    <span className="font-semibold text-slate-700">
                      {selectedCategoryObj.co_han_su_dung ? 'Có hạn sử dụng' : 'Hàng lâu dài'}
                    </span>
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Khu vực kho <span className="text-rose-500">*</span>
                </label>
                <select
                  value={productForm.ma_khu_vuc}
                  onChange={(e) => setProductForm((p) => ({ ...p, ma_khu_vuc: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                  required
                >
                  <option value="">-- Chọn khu vực kho --</option>
                  {warehouseAreas.map((area) => (
                    <option key={area.ma_khu_vuc} value={area.ma_khu_vuc}>
                      {area.ten_khu_vuc}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Giá & Đơn vị cơ bản */}
          <div className="grid gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Đơn vị cơ bản <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={productForm.don_vi_co_so}
                onChange={(e) => setProductForm((p) => ({ ...p, don_vi_co_so: e.target.value }))}
                placeholder="VD: Lon, Chai, Gói"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Giá nhập (VNĐ)
              </label>
              <input
                type="number"
                min="0"
                step="100"
                value={productForm.gia_nhap}
                onChange={(e) => setProductForm((p) => ({ ...p, gia_nhap: e.target.value }))}
                placeholder="0"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Giá bán (VNĐ) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min="0"
                step="100"
                value={productForm.don_gia}
                onChange={(e) => setProductForm((p) => ({ ...p, don_gia: e.target.value }))}
                placeholder="10000"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Mức tồn tối thiểu
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={productForm.ton_toi_thieu}
                onChange={(e) => setProductForm((p) => ({ ...p, ton_toi_thieu: e.target.value }))}
                placeholder="10"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
          </div>

          {/* Đơn vị quy đổi phụ */}
          <div className="space-y-3 rounded-2xl border border-slate-200 p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-slate-900">Đơn vị quy đổi đi kèm</h4>
                <p className="text-xs text-slate-500">
                  VD: 1 Lốc = 6 {productForm.don_vi_co_so || 'Lon'}, 1 Thùng = 24{' '}
                  {productForm.don_vi_co_so || 'Lon'} với giá bán riêng.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddConversionUnit}
                className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm đơn vị
              </button>
            </div>

            {productForm.don_vi_quy_doi.length === 0 ? (
              <p className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
                Chưa có đơn vị quy đổi phụ. Nhấn <strong>Thêm đơn vị</strong> nếu sản phẩm bán theo lốc/thùng/hộp.
              </p>
            ) : (
              <div className="space-y-2.5">
                {productForm.don_vi_quy_doi.map((unit, index) => (
                  <div
                    key={unit.ma_dv || `new-${index}`}
                    className="grid items-end gap-2.5 rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-[1fr_130px_150px_auto]"
                  >
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Tên đơn vị
                      </label>
                      <input
                        type="text"
                        value={unit.ten_dv}
                        onChange={(e) =>
                          handleConversionUnitChange(index, 'ten_dv', e.target.value)
                        }
                        placeholder="VD: Thùng, Lốc"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Hệ số ({productForm.don_vi_co_so || 'ĐV gốc'})
                      </label>
                      <input
                        type="number"
                        min="2"
                        step="1"
                        value={unit.he_so_quy_doi}
                        onChange={(e) =>
                          handleConversionUnitChange(index, 'he_so_quy_doi', e.target.value)
                        }
                        placeholder="24"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Giá bán (VNĐ)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="100"
                        value={unit.gia_ban}
                        onChange={(e) =>
                          handleConversionUnitChange(index, 'gia_ban', e.target.value)
                        }
                        placeholder="220000"
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-emerald-500"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveConversionUnit(index)}
                      className="inline-flex h-9 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-rose-600 transition hover:bg-rose-100"
                      title="Xóa đơn vị"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setProductModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={savingProduct}
              className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {savingProduct
                ? 'Đang lưu...'
                : editingProduct
                  ? 'Lưu thay đổi'
                  : 'Thêm sản phẩm'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* MODAL THÊM / SỬA LOẠI HÀNG */}
      <ModalShell
        open={categoryModalOpen}
        title={editingCategory ? 'Cập nhật loại hàng' : 'Thêm loại hàng mới'}
        subtitle="Tạo hoặc chỉnh sửa nhóm phân loại hàng hóa."
        onClose={() => setCategoryModalOpen(false)}
      >
        <form onSubmit={handleSaveCategory} className="space-y-4">
          {categoryFormError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{categoryFormError}</span>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Tên loại hàng <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={categoryForm.ten_loai}
              onChange={(e) => setCategoryForm((p) => ({ ...p, ten_loai: e.target.value }))}
              placeholder="VD: Nước giải khát, Bánh kẹo, Gia vị..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Phân loại hạn sử dụng
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setCategoryForm((p) => ({ ...p, co_han_su_dung: true }))}
                className={`rounded-xl border px-3.5 py-2.5 text-left text-sm font-semibold transition ${
                  categoryForm.co_han_su_dung
                    ? 'border-amber-400 bg-amber-50 text-amber-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                Có hạn sử dụng
                <span className="block text-[11px] font-normal text-slate-500">
                  Theo dõi HSD & FEFO
                </span>
              </button>
              <button
                type="button"
                onClick={() => setCategoryForm((p) => ({ ...p, co_han_su_dung: false }))}
                className={`rounded-xl border px-3.5 py-2.5 text-left text-sm font-semibold transition ${
                  !categoryForm.co_han_su_dung
                    ? 'border-sky-400 bg-sky-50 text-sky-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                Hàng lâu dài
                <span className="block text-[11px] font-normal text-slate-500">
                  Không cần hạn sử dụng
                </span>
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">Mô tả</label>
            <textarea
              rows={3}
              value={categoryForm.mo_ta}
              onChange={(e) => setCategoryForm((p) => ({ ...p, mo_ta: e.target.value }))}
              placeholder="Ghi chú thêm về nhóm hàng này..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => setCategoryModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={savingCategory}
              className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {savingCategory
                ? 'Đang lưu...'
                : editingCategory
                  ? 'Lưu thay đổi'
                  : 'Thêm loại hàng'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* MODAL XÁC NHẬN XÓA */}
      <ModalShell
        open={Boolean(deleteTarget)}
        title={deleteTarget?.kind === 'product' ? 'Xác nhận xóa sản phẩm' : 'Xác nhận xóa loại hàng'}
        subtitle="Hệ thống tự động kiểm tra ràng buộc dữ liệu trước khi xóa."
        onClose={() => setDeleteTarget(null)}
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              {deleteTarget?.kind === 'product' ? (
                <>
                  Bạn có chắc chắn muốn xóa sản phẩm{' '}
                  <strong>{deleteTarget?.item?.ten_hh}</strong>? Nếu sản phẩm đã phát sinh giao dịch
                  nhập/xuất/bán hàng, hệ thống sẽ tự động chuyển sang trạng thái{' '}
                  <strong>Ngừng bán</strong>.
                </>
              ) : (
                <>
                  Bạn có chắc chắn muốn xóa loại hàng{' '}
                  <strong>{deleteTarget?.item?.ten_loai}</strong>? Hành động này không thể hoàn tác.
                </>
              )}
            </div>
          </div>

          {deleteError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{deleteError}</span>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleConfirmDelete}
              className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60"
            >
              {deleting ? 'Đang xử lý...' : 'Xác nhận xóa'}
            </button>
          </div>
        </div>
      </ModalShell>

      {/* MODAL XEM CHI TIẾT / ĐƠN VỊ SẢN PHẨM */}
      <ModalShell
        open={Boolean(detailProduct)}
        title={detailProduct?.ten_hh || 'Chi tiết sản phẩm'}
        subtitle="Thông tin sản phẩm, tồn kho và bảng quy đổi đơn vị tính."
        onClose={() => setDetailProduct(null)}
        maxWidth="max-w-2xl"
      >
        {detailProduct && (
          <div className="space-y-5">
            <div className="flex flex-col gap-4 sm:flex-row">
              {detailProduct.hinh_anh ? (
                <img
                  src={detailProduct.hinh_anh}
                  alt={detailProduct.ten_hh}
                  className="h-28 w-28 shrink-0 rounded-2xl border border-slate-200 object-cover"
                />
              ) : (
                <div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-slate-100 text-slate-400">
                  <Package className="h-8 w-8" />
                </div>
              )}

              <div className="grid flex-1 grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-slate-500">Mã vạch</p>
                  <p className="font-mono font-semibold text-slate-800">
                    {detailProduct.ma_vach || `SP#${detailProduct.ma_hh}`}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Trạng thái</p>
                  <span
                    className={`mt-0.5 inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      detailProduct.trang_thai === 'DANG_BAN'
                        ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                        : 'bg-slate-100 text-slate-600 ring-1 ring-slate-200'
                    }`}
                  >
                    {detailProduct.trang_thai === 'DANG_BAN' ? 'Đang bán' : 'Ngừng bán'}
                  </span>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Loại hàng</p>
                  <p className="font-semibold text-slate-800">{detailProduct.ten_loai}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Khu vực kho</p>
                  <p className="font-semibold text-slate-800">{detailProduct.ten_khu_vuc}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Giá nhập cố định</p>
                  <p className="font-semibold text-slate-800">
                    {formatCurrency(detailProduct.gia_nhap)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Tồn kho cơ bản / Tối thiểu</p>
                  <p className="font-semibold text-slate-800">
                    {Number(detailProduct.so_luong_ton || 0).toLocaleString('vi-VN')}{' '}
                    {detailProduct.don_vi_co_so} (Tối thiểu: {detailProduct.ton_toi_thieu})
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-sm font-bold text-slate-900">
                Danh sách đơn vị tính & quy đổi
              </h4>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
                    <tr>
                      <th className="px-3.5 py-2.5">Đơn vị tính</th>
                      <th className="px-3.5 py-2.5">Loại</th>
                      <th className="px-3.5 py-2.5 text-center">Hệ số quy đổi</th>
                      <th className="px-3.5 py-2.5 text-right">Giá bán</th>
                      <th className="px-3.5 py-2.5 text-right">Tồn quy đổi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {getProductUnits(detailProduct).map((u) => (
                      <tr key={u.ma_dv}>
                        <td className="px-3.5 py-2.5 font-semibold text-slate-900">{u.ten_dv}</td>
                        <td className="px-3.5 py-2.5">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              u.la_don_vi_co_so
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {u.la_don_vi_co_so ? 'Đơn vị cơ bản' : 'Đơn vị quy đổi'}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 text-center text-slate-700">
                          {u.la_don_vi_co_so
                            ? '1'
                            : `1 ${u.ten_dv} = ${u.he_so_quy_doi} ${detailProduct.don_vi_co_so}`}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-bold text-emerald-700">
                          {formatCurrency(u.gia_ban)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-medium text-slate-700">
                          {formatStockQuantity(detailProduct.so_luong_ton, u.he_so_quy_doi)}{' '}
                          {u.ten_dv}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => {
                  const target = detailProduct;
                  setDetailProduct(null);
                  openEditProduct(target);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                <Pencil className="h-4 w-4" />
                Sửa thông tin
              </button>
              <button
                type="button"
                onClick={() => setDetailProduct(null)}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700"
              >
                Đóng
              </button>
            </div>
          </div>
        )}
      </ModalShell>
    </div>
  );
}
