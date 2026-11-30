import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  CheckCircle2,
  Eye,
  FileText,
  MapPin,
  Package,
  Pencil,
  Phone,
  Plus,
  Search,
  Tag,
  Trash2,
  Truck,
  Warehouse,
  X,
} from 'lucide-react';
import { khuVucKhoService, nhaCungCapService } from '../services/api';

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

const INITIAL_SUPPLIER_FORM = {
  ten_ncc: '',
  nhom_hang: 'Bánh kẹo',
  san_pham_thuong_hieu: '',
  so_dien_thoai: '',
  dia_chi: '',
};

const INITIAL_AREA_FORM = {
  ten_khu_vuc: '',
  mo_ta: '',
};

function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function formatCurrency(value) {
  return `${new Intl.NumberFormat('vi-VN').format(Number(value || 0))} đ`;
}

function ModalShell({ open, title, subtitle, onClose, maxWidthClass = 'max-w-lg', children }) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`flex max-h-[90vh] w-full flex-col rounded-2xl border border-slate-200 bg-white shadow-xl ${maxWidthClass}`}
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

export default function NhaCungCapVaKhoPage() {
  const [activeTab, setActiveTab] = useState('suppliers');
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  // --- Nhà cung cấp ---
  const [suppliers, setSuppliers] = useState([]);
  const [dbGroups, setDbGroups] = useState([]);
  const [loadingSuppliers, setLoadingSuppliers] = useState(true);
  const [supplierSearch, setSupplierSearch] = useState('');
  const [selectedNhomHang, setSelectedNhomHang] = useState('ALL');

  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [supplierForm, setSupplierForm] = useState(INITIAL_SUPPLIER_FORM);
  const [supplierFormError, setSupplierFormError] = useState('');
  const [savingSupplier, setSavingSupplier] = useState(false);

  const [detailSupplier, setDetailSupplier] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  // --- Khu vực kho ---
  const [areas, setAreas] = useState([]);
  const [loadingAreas, setLoadingAreas] = useState(true);
  const [areaSearch, setAreaSearch] = useState('');

  const [areaModalOpen, setAreaModalOpen] = useState(false);
  const [editingArea, setEditingArea] = useState(null);
  const [areaForm, setAreaForm] = useState(INITIAL_AREA_FORM);
  const [areaFormError, setAreaFormError] = useState('');
  const [savingArea, setSavingArea] = useState(false);

  // --- Xác nhận xóa ---
  const [deleteTarget, setDeleteTarget] = useState(null); // { kind: 'supplier' | 'area', item }
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  const nhomHangOptions = useMemo(() => {
    const merged = new Set([...PRESET_NHOM_HANG, ...dbGroups]);
    return Array.from(merged);
  }, [dbGroups]);

  const showToast = (type, message) => {
    setFeedback({ type, message });
  };

  const fetchSuppliers = useCallback(async () => {
    setLoadingSuppliers(true);
    try {
      const [listRes, groupRes] = await Promise.all([
        nhaCungCapService.getAll({
          search: supplierSearch.trim(),
          nhom_hang: selectedNhomHang === 'ALL' ? '' : selectedNhomHang,
        }),
        nhaCungCapService.getNhomHangList(),
      ]);
      setSuppliers(listRes?.data || []);
      setDbGroups(groupRes?.data || []);
    } catch (err) {
      showToast('error', err?.response?.data?.message || 'Không thể tải danh sách nhà cung cấp.');
    } finally {
      setLoadingSuppliers(false);
    }
  }, [supplierSearch, selectedNhomHang]);

  const fetchAreas = useCallback(async () => {
    setLoadingAreas(true);
    try {
      const res = await khuVucKhoService.getAll({ search: areaSearch.trim() });
      setAreas(res?.data || []);
    } catch (err) {
      showToast('error', err?.response?.data?.message || 'Không thể tải danh sách khu vực kho.');
    } finally {
      setLoadingAreas(false);
    }
  }, [areaSearch]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchSuppliers();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchSuppliers]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchAreas();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchAreas]);

  // --- Handlers Nhà cung cấp ---
  const openCreateSupplier = () => {
    setEditingSupplier(null);
    setSupplierForm({
      ...INITIAL_SUPPLIER_FORM,
      nhom_hang: selectedNhomHang !== 'ALL' ? selectedNhomHang : PRESET_NHOM_HANG[0],
    });
    setSupplierFormError('');
    setSupplierModalOpen(true);
  };

  const openEditSupplier = (item) => {
    setEditingSupplier(item);
    setSupplierForm({
      ten_ncc: item.ten_ncc || '',
      nhom_hang: item.nhom_hang || PRESET_NHOM_HANG[0],
      san_pham_thuong_hieu: item.san_pham_thuong_hieu || '',
      so_dien_thoai: item.so_dien_thoai || '',
      dia_chi: item.dia_chi || '',
    });
    setSupplierFormError('');
    setSupplierModalOpen(true);
  };

  const openDetailSupplier = async (item) => {
    setDetailSupplier(item);
    setDetailError('');
    setDetailLoading(true);
    try {
      const res = await nhaCungCapService.getById(item.ma_ncc);
      if (res?.data) {
        setDetailSupplier((prev) => (prev?.ma_ncc === item.ma_ncc ? res.data : prev));
      }
    } catch (err) {
      setDetailError(
        err?.response?.data?.message || 'Không thể tải đầy đủ lịch sử phiếu nhập của nhà cung cấp.'
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDetailSupplier = () => {
    setDetailSupplier(null);
    setDetailError('');
    setDetailLoading(false);
  };

  const handleSaveSupplier = async (e) => {
    e.preventDefault();
    setSupplierFormError('');

    if (!supplierForm.ten_ncc.trim()) {
      setSupplierFormError('Vui lòng nhập tên nhà cung cấp.');
      return;
    }
    if (!supplierForm.nhom_hang.trim()) {
      setSupplierFormError('Vui lòng chọn nhóm hàng.');
      return;
    }

    setSavingSupplier(true);
    try {
      const payload = {
        ten_ncc: supplierForm.ten_ncc.trim(),
        nhom_hang: supplierForm.nhom_hang.trim(),
        san_pham_thuong_hieu: supplierForm.san_pham_thuong_hieu.trim(),
        so_dien_thoai: supplierForm.so_dien_thoai.trim(),
        dia_chi: supplierForm.dia_chi.trim(),
      };

      const res = editingSupplier
        ? await nhaCungCapService.update(editingSupplier.ma_ncc, payload)
        : await nhaCungCapService.create(payload);

      setSupplierModalOpen(false);
      showToast('success', res?.message || 'Lưu nhà cung cấp thành công.');
      fetchSuppliers();
    } catch (err) {
      setSupplierFormError(err?.response?.data?.message || 'Không thể lưu thông tin nhà cung cấp.');
    } finally {
      setSavingSupplier(false);
    }
  };

  // --- Handlers Khu vực kho ---
  const openCreateArea = () => {
    setEditingArea(null);
    setAreaForm(INITIAL_AREA_FORM);
    setAreaFormError('');
    setAreaModalOpen(true);
  };

  const openEditArea = (item) => {
    setEditingArea(item);
    setAreaForm({
      ten_khu_vuc: item.ten_khu_vuc || '',
      mo_ta: item.mo_ta || '',
    });
    setAreaFormError('');
    setAreaModalOpen(true);
  };

  const handleSaveArea = async (e) => {
    e.preventDefault();
    setAreaFormError('');

    if (!areaForm.ten_khu_vuc.trim()) {
      setAreaFormError('Vui lòng nhập tên khu vực kho.');
      return;
    }

    setSavingArea(true);
    try {
      const payload = {
        ten_khu_vuc: areaForm.ten_khu_vuc.trim(),
        mo_ta: areaForm.mo_ta.trim(),
      };

      const res = editingArea
        ? await khuVucKhoService.update(editingArea.ma_khu_vuc, payload)
        : await khuVucKhoService.create(payload);

      setAreaModalOpen(false);
      showToast('success', res?.message || 'Lưu khu vực kho thành công.');
      fetchAreas();
    } catch (err) {
      setAreaFormError(err?.response?.data?.message || 'Không thể lưu thông tin khu vực kho.');
    } finally {
      setSavingArea(false);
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
      const res =
        deleteTarget.kind === 'supplier'
          ? await nhaCungCapService.remove(deleteTarget.item.ma_ncc)
          : await khuVucKhoService.remove(deleteTarget.item.ma_khu_vuc);

      setDeleteTarget(null);
      showToast('success', res?.message || 'Đã xóa thành công.');
      if (deleteTarget.kind === 'supplier') {
        fetchSuppliers();
      } else {
        fetchAreas();
      }
    } catch (err) {
      setDeleteError(
        err?.response?.data?.message || 'Không thể xóa mục này do đang có dữ liệu liên kết.'
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Nhà cung cấp & Khu vực kho</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Quản lý đối tác cung ứng theo nhóm ngành hàng và các khu vực/kệ lưu trữ trong kho.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('suppliers')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'suppliers'
                ? 'bg-white text-emerald-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Truck className="h-4 w-4" />
            Nhà cung cấp
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-700">
              {suppliers.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('areas')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'areas'
                ? 'bg-white text-emerald-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Warehouse className="h-4 w-4" />
            Khu vực kho
            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-bold text-slate-700">
              {areas.length}
            </span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback.message && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.type === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback({ type: '', message: '' })}
            className="rounded-lg p-1 opacity-70 hover:opacity-100"
            aria-label="Đóng thông báo"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* TAB 1: NHÀ CUNG CẤP */}
      {activeTab === 'suppliers' && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          {/* Toolbar */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-1 flex-col gap-3 sm:flex-row">
              <div className="relative flex-1 sm:max-w-sm">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={supplierSearch}
                  onChange={(e) => setSupplierSearch(e.target.value)}
                  placeholder="Tìm tên NCC, SĐT, thương hiệu, địa chỉ..."
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3.5 pl-10 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              <select
                value={selectedNhomHang}
                onChange={(e) => setSelectedNhomHang(e.target.value)}
                aria-label="Lọc theo nhóm hàng"
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              >
                <option value="ALL">Tất cả nhóm hàng</option>
                {nhomHangOptions.map((group) => (
                  <option key={group} value={group}>
                    {group}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={openCreateSupplier}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" />
              Thêm nhà cung cấp
            </button>
          </div>

          {/* Filter pills quick bar */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedNhomHang('ALL')}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                selectedNhomHang === 'ALL'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Tất cả
            </button>
            {nhomHangOptions.map((group) => (
              <button
                key={group}
                type="button"
                onClick={() => setSelectedNhomHang(group)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  selectedNhomHang === group
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {group}
              </button>
            ))}
          </div>

          {/* Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-3">Mã</th>
                  <th className="px-4 py-3">Nhà cung cấp</th>
                  <th className="px-4 py-3">Nhóm hàng</th>
                  <th className="px-4 py-3">Sản phẩm / Thương hiệu</th>
                  <th className="px-4 py-3">Liên hệ & Địa chỉ</th>
                  <th className="px-4 py-3 text-center">Phiếu nhập</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {loadingSuppliers ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                      Đang tải danh sách nhà cung cấp...
                    </td>
                  </tr>
                ) : suppliers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                      Chưa có nhà cung cấp nào phù hợp với bộ lọc hiện tại.
                    </td>
                  </tr>
                ) : (
                  suppliers.map((item) => (
                    <tr
                      key={item.ma_ncc}
                      onClick={() => openDetailSupplier(item)}
                      className="cursor-pointer transition hover:bg-emerald-50/50"
                    >
                      <td className="px-4 py-3.5 font-mono text-xs font-semibold text-slate-500">
                        #{item.ma_ncc}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                            <Building2 className="h-4 w-4" />
                          </div>
                          <span className="font-semibold text-slate-900">{item.ten_ncc}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700">
                          <Tag className="h-3 w-3" />
                          {item.nhom_hang}
                        </span>
                      </td>
                      <td className="max-w-xs px-4 py-3.5 whitespace-normal break-words text-slate-700">
                        {item.san_pham_thuong_hieu || (
                          <span className="text-slate-400 italic">Chưa cập nhật</span>
                        )}
                      </td>
                      <td className="max-w-xs px-4 py-3.5">
                        <div className="space-y-1 text-xs text-slate-600">
                          <div className="flex items-center gap-1.5">
                            <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span>{item.so_dien_thoai || '—'}</span>
                          </div>
                          <div className="flex items-start gap-1.5">
                            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <span className="whitespace-normal break-words">
                              {item.dia_chi || '—'}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <span className="inline-flex min-w-8 items-center justify-center rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                          {item.so_phieu_nhap ?? 0}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openDetailSupplier(item);
                            }}
                            title="Xem chi tiết"
                            aria-label={`Xem chi tiết ${item.ten_ncc}`}
                            className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditSupplier(item);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Sửa
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openDeleteConfirm('supplier', item);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Xóa
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 2: KHU VỰC KHO */}
      {activeTab === 'areas' && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={areaSearch}
                onChange={(e) => setAreaSearch(e.target.value)}
                placeholder="Tìm tên khu vực, kệ hàng, mô tả..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3.5 pl-10 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <button
              type="button"
              onClick={openCreateArea}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" />
              Thêm khu vực kho
            </button>
          </div>

          {loadingAreas ? (
            <div className="rounded-xl border border-slate-200 py-12 text-center text-sm text-slate-500">
              Đang tải danh sách khu vực kho...
            </div>
          ) : areas.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 py-12 text-center text-sm text-slate-500">
              Chưa có khu vực kho nào. Hãy nhấn <strong>Thêm khu vực kho</strong> để tạo mới.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {areas.map((area) => (
                <div
                  key={area.ma_khu_vuc}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/50 p-4 transition hover:border-emerald-300 hover:bg-white hover:shadow-xs"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                          <Warehouse className="h-5 w-5" />
                        </div>
                        <div>
                          <span className="font-mono text-xs font-semibold text-slate-400">
                            Khu #{area.ma_khu_vuc}
                          </span>
                          <h3 className="text-base font-bold text-slate-900">
                            {area.ten_khu_vuc}
                          </h3>
                        </div>
                      </div>

                      <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200">
                        <Package className="h-3.5 w-3.5 text-emerald-600" />
                        {area.so_hang_hoa ?? 0} SP
                      </span>
                    </div>

                    <p className="mt-3 text-sm text-slate-600">
                      {area.mo_ta || <span className="text-slate-400 italic">Không có mô tả</span>}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-end gap-2 border-t border-slate-200/80 pt-3">
                    <button
                      type="button"
                      onClick={() => openEditArea(area)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Sửa
                    </button>
                    <button
                      type="button"
                      onClick={() => openDeleteConfirm('area', area)}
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

      {/* MODAL CHI TIẾT NHÀ CUNG CẤP */}
      <ModalShell
        open={Boolean(detailSupplier)}
        title="Chi tiết nhà cung cấp"
        subtitle={
          detailSupplier
            ? `Mã nhà cung cấp #${detailSupplier.ma_ncc}`
            : undefined
        }
        onClose={closeDetailSupplier}
        maxWidthClass="max-w-2xl"
      >
        {detailSupplier && (
          <div className="space-y-5">
            {/* Thông tin chính */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-500">
                        #{detailSupplier.ma_ncc}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-700 ring-1 ring-sky-200/70">
                        <Tag className="h-3 w-3" />
                        {detailSupplier.nhom_hang}
                      </span>
                    </div>
                    <h4 className="mt-1 text-base font-bold text-slate-900 whitespace-normal break-words">
                      {detailSupplier.ten_ncc}
                    </h4>
                  </div>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-center">
                  <div className="text-[11px] font-medium text-emerald-700">Tổng phiếu nhập</div>
                  <div className="text-base font-bold text-emerald-800">
                    {detailSupplier.so_phieu_nhap ?? 0}
                  </div>
                </div>
              </div>

              <dl className="mt-4 grid gap-3 border-t border-slate-200/80 pt-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-semibold text-slate-500">Mã nhà cung cấp</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-slate-800">
                    #{detailSupplier.ma_ncc}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-semibold text-slate-500">Số điện thoại</dt>
                  <dd className="mt-0.5 flex items-center gap-1.5 text-slate-800">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="whitespace-normal break-words">
                      {detailSupplier.so_dien_thoai || (
                        <span className="text-slate-400 italic">Chưa cập nhật</span>
                      )}
                    </span>
                  </dd>
                </div>

                <div className="sm:col-span-2">
                  <dt className="text-xs font-semibold text-slate-500">
                    Sản phẩm / Thương hiệu cung ứng
                  </dt>
                  <dd className="mt-0.5 text-slate-800 whitespace-normal break-words">
                    {detailSupplier.san_pham_thuong_hieu || (
                      <span className="text-slate-400 italic">Chưa cập nhật</span>
                    )}
                  </dd>
                </div>

                <div className="sm:col-span-2">
                  <dt className="text-xs font-semibold text-slate-500">Địa chỉ đầy đủ</dt>
                  <dd className="mt-0.5 flex items-start gap-1.5 text-slate-800">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="whitespace-normal break-words">
                      {detailSupplier.dia_chi || (
                        <span className="text-slate-400 italic">Chưa cập nhật</span>
                      )}
                    </span>
                  </dd>
                </div>
              </dl>
            </div>

            {/* Danh sách phiếu nhập kho */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h5 className="flex items-center gap-2 text-sm font-bold text-slate-800">
                  <FileText className="h-4 w-4 text-emerald-600" />
                  Phiếu nhập kho đã nhập từ nhà cung cấp
                </h5>
                <span className="text-xs font-medium text-slate-500">
                  {detailSupplier.phieu_nhap?.length ?? detailSupplier.so_phieu_nhap ?? 0} phiếu
                </span>
              </div>

              {detailError && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{detailError}</span>
                </div>
              )}

              {detailLoading ? (
                <div className="rounded-xl border border-slate-200 py-6 text-center text-sm text-slate-500">
                  Đang tải danh sách phiếu nhập kho...
                </div>
              ) : (detailSupplier.phieu_nhap?.length || 0) > 0 ? (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                    <thead className="bg-slate-50 font-semibold text-slate-600 uppercase">
                      <tr>
                        <th className="px-3.5 py-2.5">Mã PN</th>
                        <th className="px-3.5 py-2.5">Ngày nhập</th>
                        <th className="px-3.5 py-2.5 text-right">Tổng tiền</th>
                        <th className="px-3.5 py-2.5">Ghi chú</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {detailSupplier.phieu_nhap.map((pn) => (
                        <tr key={pn.ma_pn} className="hover:bg-slate-50/70">
                          <td className="px-3.5 py-2.5 font-mono font-semibold text-slate-700">
                            #{pn.ma_pn}
                          </td>
                          <td className="px-3.5 py-2.5 whitespace-nowrap text-slate-600">
                            {formatDateTime(pn.ngay_nhap)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-semibold whitespace-nowrap text-emerald-700">
                            {formatCurrency(pn.tong_tien)}
                          </td>
                          <td className="px-3.5 py-2.5 whitespace-normal break-words text-slate-600">
                            {pn.ghi_chu || <span className="text-slate-400 italic">—</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-6 text-center text-sm text-slate-500">
                  Nhà cung cấp này chưa phát sinh phiếu nhập kho nào.
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={closeDetailSupplier}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = detailSupplier;
                  closeDetailSupplier();
                  openEditSupplier(target);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700"
              >
                <Pencil className="h-4 w-4" />
                Chỉnh sửa thông tin
              </button>
            </div>
          </div>
        )}
      </ModalShell>

      {/* MODAL THÊM / SỬA NHÀ CUNG CẤP */}
      <ModalShell
        open={supplierModalOpen}
        title={editingSupplier ? 'Cập nhật nhà cung cấp' : 'Thêm nhà cung cấp mới'}
        subtitle="Điền thông tin liên hệ và nhóm ngành hàng của nhà cung cấp."
        onClose={() => setSupplierModalOpen(false)}
      >
        <form onSubmit={handleSaveSupplier} className="space-y-4">
          {supplierFormError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{supplierFormError}</span>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700">
              Tên nhà cung cấp <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={supplierForm.ten_ncc}
              onChange={(e) => setSupplierForm((p) => ({ ...p, ten_ncc: e.target.value }))}
              placeholder="VD: Công ty TNHH Nước Giải Khát ABC"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Nhóm hàng <span className="text-rose-500">*</span>
              </label>
              <select
                value={supplierForm.nhom_hang}
                onChange={(e) => setSupplierForm((p) => ({ ...p, nhom_hang: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              >
                {nhomHangOptions.map((group) => (
                  <option key={group} value={group}>
                    {group}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Số điện thoại
              </label>
              <input
                type="text"
                value={supplierForm.so_dien_thoai}
                onChange={(e) => setSupplierForm((p) => ({ ...p, so_dien_thoai: e.target.value }))}
                placeholder="VD: 0901234567"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700">
              Sản phẩm / Thương hiệu cung cấp
            </label>
            <input
              type="text"
              value={supplierForm.san_pham_thuong_hieu}
              onChange={(e) =>
                setSupplierForm((p) => ({ ...p, san_pham_thuong_hieu: e.target.value }))
              }
              placeholder="VD: Coca-Cola, Sprite, Dasani"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700">Địa chỉ</label>
            <textarea
              rows={2}
              value={supplierForm.dia_chi}
              onChange={(e) => setSupplierForm((p) => ({ ...p, dia_chi: e.target.value }))}
              placeholder="Số nhà, đường, quận/huyện, tỉnh/thành phố"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setSupplierModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={savingSupplier}
              className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {savingSupplier
                ? 'Đang lưu...'
                : editingSupplier
                  ? 'Lưu thay đổi'
                  : 'Thêm nhà cung cấp'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* MODAL THÊM / SỬA KHU VỰC KHO */}
      <ModalShell
        open={areaModalOpen}
        title={editingArea ? 'Cập nhật khu vực kho' : 'Thêm khu vực kho mới'}
        subtitle="Đặt tên và mô tả vị trí lưu trữ hàng hóa trong cửa hàng."
        onClose={() => setAreaModalOpen(false)}
      >
        <form onSubmit={handleSaveArea} className="space-y-4">
          {areaFormError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{areaFormError}</span>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700">
              Tên khu vực / Kệ kho <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={areaForm.ten_khu_vuc}
              onChange={(e) => setAreaForm((p) => ({ ...p, ten_khu_vuc: e.target.value }))}
              placeholder="VD: Kệ A1 - Đồ uống & Nước giải khát"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700">Mô tả</label>
            <textarea
              rows={3}
              value={areaForm.mo_ta}
              onChange={(e) => setAreaForm((p) => ({ ...p, mo_ta: e.target.value }))}
              placeholder="Ghi chú vị trí, nhiệt độ bảo quản hoặc loại hàng lưu trữ..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setAreaModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={savingArea}
              className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {savingArea ? 'Đang lưu...' : editingArea ? 'Lưu thay đổi' : 'Thêm khu vực'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* MODAL XÁC NHẬN XÓA */}
      <ModalShell
        open={Boolean(deleteTarget)}
        title="Xác nhận xóa"
        onClose={() => setDeleteTarget(null)}
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">
                {deleteTarget?.kind === 'supplier'
                  ? `Bạn có chắc muốn xóa nhà cung cấp "${deleteTarget?.item?.ten_ncc}"?`
                  : `Bạn có chắc muốn xóa khu vực kho "${deleteTarget?.item?.ten_khu_vuc}"?`}
              </p>
              <p className="mt-1 text-xs text-amber-800">
                {deleteTarget?.kind === 'supplier'
                  ? 'Hệ thống sẽ từ chối xóa nếu nhà cung cấp này đã phát sinh phiếu nhập kho.'
                  : 'Hệ thống sẽ từ chối xóa nếu khu vực này đang có hàng hóa được lưu trữ.'}
              </p>
            </div>
          </div>

          {deleteError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{deleteError}</span>
            </div>
          )}

          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Hủy bỏ
            </button>
            <button
              type="button"
              onClick={handleConfirmDelete}
              disabled={deleting}
              className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {deleting ? 'Đang xóa...' : 'Xác nhận xóa'}
            </button>
          </div>
        </div>
      </ModalShell>
    </div>
  );
}
