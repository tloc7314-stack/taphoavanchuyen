const { query, testConnection, authType } = require('../config/db');

const EXPECTED_TABLES = [
  'nguoi_dung',
  'nha_cung_cap',
  'khu_vuc_kho',
  'loai_hang',
  'hang_hoa',
  'don_vi_tinh',
  'phieu_nhap',
  'chi_tiet_phieu_nhap',
  'phieu_xuat',
  'chi_tiet_phieu_xuat',
  'khach_hang',
  'hoa_don',
  'chi_tiet_hoa_don',
  'cong_no',
  'phieu_doi_tra',
];

/**
 * Lấy thông tin kết nối và đối chiếu 15 bảng chuẩn trong CSDL ql_taphoa.
 */
async function getDatabaseOverview() {
  const info = await testConnection();
  const tablesResult = await query(`
    SELECT TABLE_NAME
    FROM INFORMATION_SCHEMA.TABLES
    WHERE TABLE_TYPE = 'BASE TABLE' AND TABLE_NAME <> 'sysdiagrams'
    ORDER BY TABLE_NAME
  `);

  const existingTables = tablesResult.recordset.map((row) => row.TABLE_NAME);
  const existingSet = new Set(existingTables);

  const tableChecklist = EXPECTED_TABLES.map((name) => ({
    name,
    exists: existingSet.has(name),
  }));

  return {
    connected: true,
    authType,
    serverName: info.serverName,
    databaseName: info.databaseName,
    serverTime: info.serverTime,
    expectedCount: EXPECTED_TABLES.length,
    matchedCount: tableChecklist.filter((t) => t.exists).length,
    tables: tableChecklist,
  };
}

/**
 * Lấy dữ liệu tổng hợp cho màn hình Báo cáo thống kê (Trang Tổng quan).
 */
async function getDashboardSummary() {
  const [todayRes, lowStockCountRes, expiringCountRes, debtRes, revenue7DaysRes, lowStockListRes, expiringListRes] =
    await Promise.all([
      query(`
        SELECT
          ISNULL(SUM(tong_tien), 0) AS todayRevenue,
          COUNT(*) AS todayInvoices
        FROM hoa_don
        WHERE CAST(ngay_lap AS DATE) = CAST(GETDATE() AS DATE)
      `),
      query(`
        SELECT COUNT(*) AS lowStockCount
        FROM hang_hoa
        WHERE trang_thai = 'DANG_BAN' AND so_luong_ton <= ton_toi_thieu
      `),
      query(`
        SELECT COUNT(*) AS expiringCount
        FROM chi_tiet_phieu_nhap
        WHERE so_luong_con_lai > 0
          AND han_su_dung IS NOT NULL
          AND han_su_dung <= DATEADD(DAY, 30, CAST(GETDATE() AS DATE))
      `),
      query(`
        SELECT
          ISNULL(SUM(CASE WHEN loai = 'NO' THEN so_tien WHEN loai = 'TRA' THEN -so_tien ELSE 0 END), 0) AS totalDebt
        FROM cong_no
      `),
      query(`
        SELECT
          CONVERT(VARCHAR(10), CAST(ngay_lap AS DATE), 23) AS saleDate,
          ISNULL(SUM(tong_tien), 0) AS revenue,
          COUNT(*) AS invoiceCount
        FROM hoa_don
        WHERE CAST(ngay_lap AS DATE) >= DATEADD(DAY, -6, CAST(GETDATE() AS DATE))
        GROUP BY CAST(ngay_lap AS DATE)
        ORDER BY CAST(ngay_lap AS DATE) ASC
      `),
      query(`
        SELECT TOP 5
          ma_hh,
          ten_hh,
          so_luong_ton,
          ton_toi_thieu
        FROM hang_hoa
        WHERE trang_thai = 'DANG_BAN' AND so_luong_ton <= ton_toi_thieu
        ORDER BY (so_luong_ton - ton_toi_thieu) ASC, ten_hh ASC
      `),
      query(`
        SELECT TOP 5
          c.ma_ctpn,
          c.ma_hh,
          h.ten_hh,
          CONVERT(VARCHAR(10), c.han_su_dung, 23) AS han_su_dung,
          c.so_luong_con_lai,
          DATEDIFF(DAY, CAST(GETDATE() AS DATE), c.han_su_dung) AS daysRemaining
        FROM chi_tiet_phieu_nhap c
        INNER JOIN hang_hoa h ON c.ma_hh = h.ma_hh
        WHERE c.so_luong_con_lai > 0
          AND c.han_su_dung IS NOT NULL
          AND c.han_su_dung <= DATEADD(DAY, 30, CAST(GETDATE() AS DATE))
        ORDER BY c.han_su_dung ASC
      `),
    ]);

  const revenueByDate = new Map(
    revenue7DaysRes.recordset.map((row) => [
      row.saleDate,
      {
        revenue: Number(row.revenue || 0),
        invoiceCount: Number(row.invoiceCount || 0),
      },
    ])
  );

  const revenue7Days = [];
  const today = new Date();
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const isoDate = `${yyyy}-${mm}-${dd}`;
    const existing = revenueByDate.get(isoDate) || { revenue: 0, invoiceCount: 0 };
    revenue7Days.push({
      date: isoDate,
      label: `${dd}/${mm}`,
      revenue: existing.revenue,
      invoiceCount: existing.invoiceCount,
    });
  }

  const lowStockCount = Number(lowStockCountRes.recordset[0]?.lowStockCount || 0);
  const expiringCount = Number(expiringCountRes.recordset[0]?.expiringCount || 0);

  return {
    todayRevenue: Number(todayRes.recordset[0]?.todayRevenue || 0),
    todayInvoices: Number(todayRes.recordset[0]?.todayInvoices || 0),
    lowStockCount,
    expiringCount,
    totalWarnings: lowStockCount + expiringCount,
    totalDebt: Math.max(0, Number(debtRes.recordset[0]?.totalDebt || 0)),
    revenue7Days,
    lowStockItems: lowStockListRes.recordset,
    expiringBatches: expiringListRes.recordset,
  };
}

module.exports = {
  EXPECTED_TABLES,
  getDatabaseOverview,
  getDashboardSummary,
};
