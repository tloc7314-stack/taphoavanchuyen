import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  BarChart3,
  Boxes,
  CalendarDays,
  CreditCard,
  PackageCheck,
  Receipt,
  RefreshCw,
  ShoppingCart,
  Store,
  TrendingUp,
} from 'lucide-react';
import { useTaiKhoan } from '../context/TaiKhoanContext';
import { tongQuanService } from '../services/api';

const EMPTY_DASHBOARD = {
  todayRevenue: 0,
  todayInvoices: 0,
  lowStockCount: 0,
  expiringCount: 0,
  totalWarnings: 0,
  totalDebt: 0,
  revenue7Days: [],
  lowStockItems: [],
  expiringBatches: [],
};

const QUICK_ACTIONS = [
  {
    to: '/pos',
    title: 'Bán hàng tại quầy',
    description: 'Quét mã vạch, lập hóa đơn & thu tiền',
    icon: ShoppingCart,
    cardClass:
      'border-emerald-200 bg-emerald-50/70 hover:border-emerald-300 hover:bg-emerald-50',
    iconClass: 'bg-emerald-600 text-white shadow-xs',
    textClass: 'text-emerald-900',
  },
  {
    to: '/imports',
    title: 'Nhập kho',
    description: 'Lập phiếu nhập hàng & cập nhật lô mới',
    icon: ArrowDownToLine,
    cardClass: 'border-blue-200 bg-blue-50/60 hover:border-blue-300 hover:bg-blue-50',
    iconClass: 'bg-blue-600 text-white shadow-xs',
    textClass: 'text-blue-900',
  },
  {
    to: '/inventory',
    title: 'Kiểm tra tồn kho',
    description: 'Theo dõi số lượng tồn & hạn sử dụng',
    icon: Boxes,
    cardClass: 'border-amber-200 bg-amber-50/60 hover:border-amber-300 hover:bg-amber-50',
    iconClass: 'bg-amber-500 text-white shadow-xs',
    textClass: 'text-amber-900',
  },
  {
    to: '/reports',
    title: 'Báo cáo doanh thu',
    description: 'Xem doanh thu, lợi nhuận & công nợ',
    icon: BarChart3,
    cardClass: 'border-indigo-200 bg-indigo-50/60 hover:border-indigo-300 hover:bg-indigo-50',
    iconClass: 'bg-indigo-600 text-white shadow-xs',
    textClass: 'text-indigo-900',
  },
];

function formatCurrency(value) {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
}

function formatDateVi(isoDate) {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-');
  return y && m && d ? `${d}/${m}/${y}` : isoDate;
}

function getGreetingByHour(hour) {
  if (hour < 12) return 'Chào buổi sáng';
  if (hour < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}

function formatTodayLabel(date) {
  return date.toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function buildFallback7Days() {
  const days = [];
  const today = new Date();
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    days.push({
      date: `${d.getFullYear()}-${mm}-${dd}`,
      label: `${dd}/${mm}`,
      revenue: 0,
      invoiceCount: 0,
    });
  }
  return days;
}

export default function TongQuanPage() {
  const { refreshDb } = useOutletContext();
  const { user } = useTaiKhoan();

  const [dashboard, setDashboard] = useState(() => ({
    ...EMPTY_DASHBOARD,
    revenue7Days: buildFallback7Days(),
  }));
  const [loadingDash, setLoadingDash] = useState(true);

  const fetchDashboard = useCallback(async () => {
    setLoadingDash(true);
    try {
      const res = await tongQuanService.getDashboard();
      if (res?.data) {
        setDashboard(res.data);
      }
    } catch {
      setDashboard((prev) => ({
        ...EMPTY_DASHBOARD,
        revenue7Days: prev.revenue7Days?.length ? prev.revenue7Days : buildFallback7Days(),
      }));
    } finally {
      setLoadingDash(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const handleRefreshAll = () => {
    refreshDb();
    fetchDashboard();
  };

  const todayMeta = useMemo(() => {
    const now = new Date();
    return {
      greeting: getGreetingByHour(now.getHours()),
      dateLabel: formatTodayLabel(now),
    };
  }, []);

  const days = dashboard.revenue7Days?.length ? dashboard.revenue7Days : buildFallback7Days();
  const maxRevenue = Math.max(...days.map((d) => d.revenue), 0);
  const hasAnyRevenue = maxRevenue > 0;

  const urgentItems = useMemo(() => {
    const items = [];

    (dashboard.expiringBatches || []).forEach((batch) => {
      const daysLeft = Number(batch.daysRemaining);
      const isExpired = daysLeft < 0;
      items.push({
        id: `exp-${batch.ma_ctpn}`,
        name: batch.ten_hh,
        detail: `Hạn dùng: ${formatDateVi(batch.han_su_dung)} • Còn ${batch.so_luong_con_lai} sản phẩm`,
        badge: isExpired ? 'Đã quá hạn' : daysLeft === 0 ? 'Hết hạn hôm nay' : `Còn ${daysLeft} ngày`,
        severity: isExpired ? 'critical' : 'warning',
        actionTo: '/inventory',
        actionLabel: 'Kiểm tra lô',
      });
    });

    (dashboard.lowStockItems || []).forEach((item) => {
      const isOut = Number(item.so_luong_ton) <= 0;
      items.push({
        id: `low-${item.ma_hh}`,
        name: item.ten_hh,
        detail: `Tồn hiện tại: ${item.so_luong_ton} • Mức tối thiểu: ${item.ton_toi_thieu}`,
        badge: isOut ? 'Hết hàng' : 'Sắp hết hàng',
        severity: isOut ? 'critical' : 'amber',
        actionTo: '/imports',
        actionLabel: 'Nhập thêm',
      });
    });

    return items;
  }, [dashboard.expiringBatches, dashboard.lowStockItems]);

  const statCards = [
    {
      title: 'Doanh thu hôm nay',
      value: formatCurrency(dashboard.todayRevenue),
      subtitle: 'Tổng tiền bán hàng ghi nhận trong ngày',
      icon: TrendingUp,
      iconClass: 'bg-emerald-50 text-emerald-600',
    },
    {
      title: 'Số đơn hàng hôm nay',
      value: `${dashboard.todayInvoices} đơn`,
      subtitle: 'Hóa đơn đã thanh toán tại quầy hôm nay',
      icon: Receipt,
      iconClass: 'bg-blue-50 text-blue-600',
    },
    {
      title: 'Cảnh báo hàng sắp hết / hết hạn',
      value: `${dashboard.totalWarnings} cảnh báo`,
      subtitle: `${dashboard.lowStockCount} sắp hết • ${dashboard.expiringCount} cận / quá hạn`,
      icon: AlertTriangle,
      iconClass:
        dashboard.totalWarnings > 0
          ? 'bg-amber-50 text-amber-600'
          : 'bg-slate-100 text-slate-500',
    },
    {
      title: 'Tổng công nợ khách hàng',
      value: formatCurrency(dashboard.totalDebt),
      subtitle: 'Tổng dư nợ khách hàng chưa thanh toán',
      icon: CreditCard,
      iconClass:
        dashboard.totalDebt > 0 ? 'bg-rose-50 text-rose-600' : 'bg-violet-50 text-violet-600',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Lời chào chủ cửa hàng */}
      <section className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-600 to-teal-600 p-6 text-white shadow-sm">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-emerald-50">
              <CalendarDays className="h-3.5 w-3.5" />
              <span className="capitalize">{todayMeta.dateLabel}</span>
            </div>
            <h2 className="mt-3 flex items-center gap-2.5 text-2xl font-bold tracking-tight sm:text-3xl">
              <Store className="h-7 w-7 shrink-0 text-emerald-100" />
              <span>
                {todayMeta.greeting}, {user?.ho_ten || 'Quản lý'}!
              </span>
            </h2>
            <p className="mt-1.5 text-sm text-emerald-50 sm:text-base">
              Theo dõi nhanh doanh thu trong ngày, tình trạng tồn kho và các mặt hàng cần xử lý
              tại Tạp Hóa Vân Chuyển.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleRefreshAll}
              className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur-xs transition hover:bg-white/25"
            >
              <RefreshCw className={`h-4 w-4 ${loadingDash ? 'animate-spin' : ''}`} />
              Làm mới số liệu
            </button>

            <Link
              to="/pos"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-emerald-700 shadow-xs transition hover:bg-emerald-50"
            >
              <ShoppingCart className="h-4 w-4" />
              Mở quầy bán hàng
            </Link>
          </div>
        </div>
      </section>

      {/* 4 thẻ chỉ số hoạt động hôm nay */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.title}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="text-sm font-medium text-slate-500">{card.title}</span>
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${card.iconClass}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
                {loadingDash ? '...' : card.value}
              </p>
              <p className="mt-1 text-xs text-slate-500">{card.subtitle}</p>
            </div>
          );
        })}
      </section>

      {/* Các nút truy cập nhanh */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">Truy cập nhanh</h3>
            <p className="text-xs text-slate-500">
              Chọn nhanh nghiệp vụ bán hàng, nhập kho hoặc xem báo cáo cửa hàng
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {QUICK_ACTIONS.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.to}
                to={action.to}
                className={`group flex items-center gap-3.5 rounded-xl border p-4 transition ${action.cardClass}`}
              >
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${action.iconClass}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-sm font-bold ${action.textClass}`}>{action.title}</p>
                  <p className="mt-0.5 line-clamp-1 text-xs text-slate-600">{action.description}</p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-slate-700" />
              </Link>
            );
          })}
        </div>
      </section>

      {/* Biểu đồ doanh thu 7 ngày & Danh sách cảnh báo hàng hóa cần xử lý ngay */}
      <section className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">Biểu đồ doanh thu 7 ngày</h3>
              <p className="text-xs text-slate-500">Tổng hợp doanh thu bán hàng theo từng ngày</p>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
              7 ngày gần nhất
            </span>
          </div>

          <div className="mt-6">
            <div className="flex h-60 items-end gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-4 pt-8 pb-4">
              {days.map((day) => {
                const heightPercent = hasAnyRevenue
                  ? Math.max(6, Math.round((day.revenue / maxRevenue) * 100))
                  : 4;
                return (
                  <div
                    key={day.date}
                    className="group flex h-full flex-1 flex-col items-center justify-end gap-2"
                    title={`${day.label}: ${formatCurrency(day.revenue)} (${day.invoiceCount} đơn hàng)`}
                  >
                    <span className="text-[11px] font-semibold text-slate-600">
                      {day.revenue > 0 ? formatCurrency(day.revenue) : '0 ₫'}
                    </span>
                    <div className="flex w-full flex-1 items-end justify-center">
                      <div
                        style={{ height: `${heightPercent}%` }}
                        className={`w-full max-w-12 rounded-t-lg transition-all ${
                          day.revenue > 0
                            ? 'bg-emerald-500 group-hover:bg-emerald-600'
                            : 'bg-slate-200'
                        }`}
                      />
                    </div>
                    <span className="text-xs font-medium text-slate-600">{day.label}</span>
                  </div>
                );
              })}
            </div>

            {!hasAnyRevenue && (
              <p className="mt-3 text-center text-xs text-slate-500">
                Chưa có giao dịch bán hàng trong 7 ngày qua. Biểu đồ sẽ tự động cập nhật khi có đơn
                hàng mới.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Cảnh báo hàng hóa cần xử lý ngay
              </h3>
              <p className="text-xs text-slate-500">Hàng sắp hết tồn kho hoặc sắp / quá hạn dùng</p>
            </div>
            <Link
              to="/inventory"
              className="shrink-0 text-xs font-semibold text-emerald-700 hover:underline"
            >
              Xem tất cả
            </Link>
          </div>

          {urgentItems.length > 0 ? (
            <div className="mt-4 flex-1 space-y-2.5 overflow-y-auto">
              {urgentItems.map((item) => {
                const isCritical = item.severity === 'critical';
                const isOrange = item.severity === 'warning';
                const boxClass = isCritical
                  ? 'border-rose-200 bg-rose-50/80'
                  : isOrange
                    ? 'border-orange-200 bg-orange-50/70'
                    : 'border-amber-200 bg-amber-50/70';
                const badgeClass = isCritical
                  ? 'bg-rose-100 text-rose-800'
                  : isOrange
                    ? 'bg-orange-100 text-orange-800'
                    : 'bg-amber-100 text-amber-800';
                const detailClass = isCritical
                  ? 'text-rose-700'
                  : isOrange
                    ? 'text-orange-700'
                    : 'text-amber-800';

                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border px-3.5 py-2.5 ${boxClass}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-slate-800">{item.name}</p>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badgeClass}`}
                      >
                        {item.badge}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <p className={`text-xs ${detailClass}`}>{item.detail}</p>
                      <Link
                        to={item.actionTo}
                        className="shrink-0 text-xs font-semibold text-slate-700 underline-offset-2 hover:text-emerald-700 hover:underline"
                      >
                        {item.actionLabel}
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center">
              <PackageCheck className="h-9 w-9 text-emerald-500" />
              <p className="mt-2 text-sm font-semibold text-slate-700">
                Tất cả hàng hóa đều ổn định
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Hiện chưa có mặt hàng nào dưới mức tồn kho tối thiểu hoặc sắp hết hạn trong 30
                ngày tới.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
