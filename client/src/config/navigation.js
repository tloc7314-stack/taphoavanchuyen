import {
  LayoutDashboard,
  ShoppingCart,
  RefreshCw,
  Package,
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  Truck,
  Users,
  BarChart3,
  UserCog,
} from 'lucide-react';

export const NAVIGATION_GROUPS = [
  {
    group: 'Tổng quan & Bán hàng',
    items: [
      {
        path: '/',
        label: 'Tổng quan hệ thống',
        shortLabel: 'Tổng quan',
        icon: LayoutDashboard,
        description: 'Theo dõi doanh thu trong ngày, cảnh báo tồn kho và truy cập nhanh các nghiệp vụ.',
      },
      {
        path: '/pos',
        label: 'Bán hàng tại quầy (POS)',
        shortLabel: 'Bán hàng POS',
        icon: ShoppingCart,
        description: 'Quét mã vạch, bán hàng đa đơn vị tính, tính tiền thừa, ghi nợ & in hóa đơn.',
      },
      {
        path: '/returns',
        label: 'Đổi trả hàng hóa',
        shortLabel: 'Đổi trả hàng',
        icon: RefreshCw,
        description: 'Tra cứu hóa đơn theo mã hoặc tên khách, đổi sản phẩm hoặc hoàn tiền & hoàn kho.',
      },
    ],
  },
  {
    group: 'Quản lý Kho & Hàng hóa',
    items: [
      {
        path: '/products',
        label: 'Hàng hóa & Đơn vị tính',
        shortLabel: 'Hàng hóa',
        icon: Package,
        description: 'Quản lý loại hàng, mã vạch, hình ảnh sản phẩm, đơn vị quy đổi và trạng thái bán.',
      },
      {
        path: '/imports',
        label: 'Nhập kho & Phân khu',
        shortLabel: 'Nhập kho',
        icon: ArrowDownToLine,
        description: 'Lập phiếu nhập từ nhà cung cấp, ghi nhận lô hàng, hạn sử dụng và phân khu vực kho.',
      },
      {
        path: '/exports',
        label: 'Xuất kho (Sỉ / Hủy HSD)',
        shortLabel: 'Xuất kho',
        icon: ArrowUpFromLine,
        description: 'Xuất bán sỉ hoặc xuất hủy hàng hết hạn sử dụng theo thứ tự ưu tiên hạn dùng.',
      },
      {
        path: '/inventory',
        label: 'Tồn kho & Cảnh báo',
        shortLabel: 'Tồn kho',
        icon: Boxes,
        description: 'Theo dõi chi tiết từng lô nhập, cảnh báo hàng sắp hết và lô sắp hết hạn sử dụng.',
      },
    ],
  },
  {
    group: 'Đối tác & Khách hàng',
    items: [
      {
        path: '/suppliers',
        label: 'Nhà cung cấp & Kho',
        shortLabel: 'NCC & Kho',
        icon: Truck,
        description: 'Quản lý danh mục khu vực lưu trữ và nhà cung cấp theo nhóm ngành hàng.',
      },
      {
        path: '/customers',
        label: 'Khách hàng & Công nợ',
        shortLabel: 'Khách & Nợ',
        icon: Users,
        description: 'Hồ sơ khách hàng, lịch sử mua hàng và quản lý ghi nợ / thanh toán trả nợ.',
      },
    ],
  },
  {
    group: 'Báo cáo & Hệ thống',
    items: [
      {
        path: '/reports',
        label: 'Báo cáo & Sao lưu',
        shortLabel: 'Báo cáo',
        icon: BarChart3,
        description: 'Thống kê doanh thu, tồn kho, công nợ và sao lưu / khôi phục dữ liệu.',
      },
      {
        path: '/account',
        label: 'Tài khoản & Đổi mật khẩu',
        shortLabel: 'Tài khoản',
        icon: UserCog,
        description: 'Đăng nhập, đổi mật khẩu và quản lý phiên làm việc tài khoản.',
      },
    ],
  },
];

export const ALL_NAV_ITEMS = NAVIGATION_GROUPS.flatMap((group) => group.items);
