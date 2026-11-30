const fs = require('fs');
const path = require('path');
const { query } = require('../config/db');

const BACKUP_DIR = path.join(__dirname, '..', 'backups');

const BACKUP_TABLES = [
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

function createAppError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatLocalIsoDate(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function getDefaultDateRange() {
  const now = new Date();
  const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
  return {
    tu_ngay: formatLocalIsoDate(firstDay),
    den_ngay: formatLocalIsoDate(now),
  };
}

function normalizeDateFilter(tu_ngay, den_ngay) {
  const defaults = getDefaultDateRange();
  const tu = String(tu_ngay || defaults.tu_ngay).trim();
  const den = String(den_ngay || defaults.den_ngay).trim();

  const isoRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!isoRegex.test(tu) || !isoRegex.test(den)) {
    throw createAppError('Định dạng ngày lọc không hợp lệ (yêu cầu YYYY-MM-DD).', 400);
  }

  const parsedTu = new Date(`${tu}T00:00:00`);
  const parsedDen = new Date(`${den}T00:00:00`);
  if (Number.isNaN(parsedTu.getTime()) || Number.isNaN(parsedDen.getTime())) {
    throw createAppError('Khoảng thời gian lọc không hợp lệ.', 400);
  }
  if (tu > den) {
    throw createAppError('Ngày bắt đầu (tu_ngay) không được lớn hơn ngày kết thúc (den_ngay).', 400);
  }

  return { tu_ngay: tu, den_ngay: den };
}

function normalizeGroupMode(rawMode) {
  const mode = String(rawMode || 'NGAY').trim().toUpperCase();
  return mode === 'THANG' ? 'THANG' : 'NGAY';
}

function buildTimeBuckets(tu_ngay, den_ngay, kieu_xem) {
  const buckets = [];
  const [y1, m1, d1] = tu_ngay.split('-').map(Number);
  const [y2, m2, d2] = den_ngay.split('-').map(Number);

  if (kieu_xem === 'THANG') {
    let year = y1;
    let month = m1;
    let guard = 0;
    while ((year < y2 || (year === y2 && month <= m2)) && guard < 120) {
      const mm = pad2(month);
      buckets.push({
        key: `${year}-${mm}`,
        label: `${mm}/${year}`,
        fullLabel: `Tháng ${mm}/${year}`,
      });
      month += 1;
      if (month > 12) {
        month = 1;
        year += 1;
      }
      guard += 1;
    }
    return buckets;
  }

  const start = new Date(y1, m1 - 1, d1);
  const end = new Date(y2, m2 - 1, d2);
  const diffDays = Math.round((end.getTime() - start.getTime()) / 86400000);

  if (diffDays <= 366) {
    for (let i = 0; i <= diffDays; i += 1) {
      const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const yyyy = cur.getFullYear();
      const mm = pad2(cur.getMonth() + 1);
      const dd = pad2(cur.getDate());
      buckets.push({
        key: `${yyyy}-${mm}-${dd}`,
        label: `${dd}/${mm}`,
        fullLabel: `${dd}/${mm}/${yyyy}`,
      });
    }
  }
  return buckets;
}

/**
 * Báo cáo Doanh thu tổng, Lợi nhuận ước tính & Chuỗi dữ liệu theo Ngày / Tháng.
 */
async function getDoanhThu({ tu_ngay, den_ngay, kieu_xem = 'NGAY' } = {}) {
  const range = normalizeDateFilter(tu_ngay, den_ngay);
  const mode = normalizeGroupMode(kieu_xem);

  const periodExprHd =
    mode === 'THANG'
      ? 'CONVERT(VARCHAR(7), hd.ngay_lap, 23)'
      : 'CONVERT(VARCHAR(10), CAST(hd.ngay_lap AS DATE), 23)';
  const periodExprPx =
    mode === 'THANG'
      ? 'CONVERT(VARCHAR(7), px.ngay_xuat, 23)'
      : 'CONVERT(VARCHAR(10), CAST(px.ngay_xuat AS DATE), 23)';
  const periodExprDt =
    mode === 'THANG'
      ? 'CONVERT(VARCHAR(7), pdt.ngay_doi_tra, 23)'
      : 'CONVERT(VARCHAR(10), CAST(pdt.ngay_doi_tra AS DATE), 23)';

  // Biểu thức đơn giá vốn quy về đơn vị cơ sở cho từng bảng phát sinh
  const retailCostSubquery = `
    SELECT
      ${periodExprHd} AS ky,
      ISNULL(SUM(
        ct.so_luong * ISNULL(dv.he_so_quy_doi, 1) *
        COALESCE(
          CASE WHEN ctpn.ma_ctpn IS NOT NULL THEN CAST(ctpn.gia_nhap AS DECIMAL(18,4)) / NULLIF(ISNULL(dv_lot.he_so_quy_doi, 1), 0) ELSE NULL END,
          latest_lot.unit_cost,
          ISNULL(hh.gia_nhap, 0)
        )
      ), 0) AS gia_von_ban_le
    FROM chi_tiet_hoa_don ct
    INNER JOIN hoa_don hd ON hd.ma_hd = ct.ma_hd
    INNER JOIN hang_hoa hh ON hh.ma_hh = ct.ma_hh
    INNER JOIN don_vi_tinh dv ON dv.ma_dv = ct.ma_dv
    LEFT JOIN chi_tiet_phieu_nhap ctpn ON ctpn.ma_ctpn = ct.ma_ctpn
    LEFT JOIN don_vi_tinh dv_lot ON dv_lot.ma_dv = ctpn.ma_dv
    OUTER APPLY (
      SELECT TOP 1 CAST(c2.gia_nhap AS DECIMAL(18,4)) / NULLIF(ISNULL(dv2.he_so_quy_doi, 1), 0) AS unit_cost
      FROM chi_tiet_phieu_nhap c2
      LEFT JOIN don_vi_tinh dv2 ON dv2.ma_dv = c2.ma_dv
      WHERE c2.ma_hh = ct.ma_hh AND c2.gia_nhap > 0
      ORDER BY c2.ma_ctpn DESC
    ) latest_lot
    WHERE CAST(hd.ngay_lap AS DATE) BETWEEN @tuNgay AND @denNgay
    GROUP BY ${periodExprHd}
  `;

  const wholesaleCostSubquery = `
    SELECT
      ${periodExprPx} AS ky,
      ISNULL(SUM(
        ct.so_luong * ISNULL(dv.he_so_quy_doi, 1) *
        COALESCE(
          CASE WHEN ctpn.ma_ctpn IS NOT NULL THEN CAST(ctpn.gia_nhap AS DECIMAL(18,4)) / NULLIF(ISNULL(dv_lot.he_so_quy_doi, 1), 0) ELSE NULL END,
          latest_lot.unit_cost,
          ISNULL(hh.gia_nhap, 0)
        )
      ), 0) AS gia_von_ban_si
    FROM chi_tiet_phieu_xuat ct
    INNER JOIN phieu_xuat px ON px.ma_px = ct.ma_px
    INNER JOIN hang_hoa hh ON hh.ma_hh = ct.ma_hh
    INNER JOIN don_vi_tinh dv ON dv.ma_dv = ct.ma_dv
    LEFT JOIN chi_tiet_phieu_nhap ctpn ON ctpn.ma_ctpn = ct.ma_ctpn
    LEFT JOIN don_vi_tinh dv_lot ON dv_lot.ma_dv = ctpn.ma_dv
    OUTER APPLY (
      SELECT TOP 1 CAST(c2.gia_nhap AS DECIMAL(18,4)) / NULLIF(ISNULL(dv2.he_so_quy_doi, 1), 0) AS unit_cost
      FROM chi_tiet_phieu_nhap c2
      LEFT JOIN don_vi_tinh dv2 ON dv2.ma_dv = c2.ma_dv
      WHERE c2.ma_hh = ct.ma_hh AND c2.gia_nhap > 0
      ORDER BY c2.ma_ctpn DESC
    ) latest_lot
    WHERE px.loai_xuat IN ('XUAT_SI', 'BAN_SI')
      AND CAST(px.ngay_xuat AS DATE) BETWEEN @tuNgay AND @denNgay
    GROUP BY ${periodExprPx}
  `;

  const returnCostSubquery = `
    SELECT
      ${periodExprDt} AS ky,
      ISNULL(SUM(
        ISNULL(pdt.so_luong_doi, 0) * ISNULL(dv_doi.he_so_quy_doi, 1) * COALESCE(lot_doi.unit_cost, ISNULL(hh_doi.gia_nhap, 0), 0)
        - pdt.so_luong_tra * ISNULL(dv_tra.he_so_quy_doi, 1) * COALESCE(lot_tra.unit_cost, ISNULL(hh_tra.gia_nhap, 0), 0)
      ), 0) AS dieu_chinh_gia_von
    FROM phieu_doi_tra pdt
    INNER JOIN hang_hoa hh_tra ON hh_tra.ma_hh = pdt.ma_hh_tra
    INNER JOIN don_vi_tinh dv_tra ON dv_tra.ma_dv = pdt.ma_dv_tra
    LEFT JOIN hang_hoa hh_doi ON hh_doi.ma_hh = pdt.ma_hh_doi
    LEFT JOIN don_vi_tinh dv_doi ON dv_doi.ma_dv = pdt.ma_dv_doi
    OUTER APPLY (
      SELECT TOP 1 CAST(c1.gia_nhap AS DECIMAL(18,4)) / NULLIF(ISNULL(dv1.he_so_quy_doi, 1), 0) AS unit_cost
      FROM chi_tiet_phieu_nhap c1
      LEFT JOIN don_vi_tinh dv1 ON dv1.ma_dv = c1.ma_dv
      WHERE c1.ma_hh = pdt.ma_hh_tra AND c1.gia_nhap > 0
      ORDER BY c1.ma_ctpn DESC
    ) lot_tra
    OUTER APPLY (
      SELECT TOP 1 CAST(c2.gia_nhap AS DECIMAL(18,4)) / NULLIF(ISNULL(dv2.he_so_quy_doi, 1), 0) AS unit_cost
      FROM chi_tiet_phieu_nhap c2
      LEFT JOIN don_vi_tinh dv2 ON dv2.ma_dv = c2.ma_dv
      WHERE c2.ma_hh = pdt.ma_hh_doi AND c2.gia_nhap > 0
      ORDER BY c2.ma_ctpn DESC
    ) lot_doi
    WHERE CAST(pdt.ngay_doi_tra AS DATE) BETWEEN @tuNgay AND @denNgay
    GROUP BY ${periodExprDt}
  `;

  const [hdRes, pxRes, pdtEventsRes, retailCostRes, wholesaleCostRes, returnCostRes, debtRes] =
    await Promise.all([
      query(
        `SELECT
           ${periodExprHd} AS ky,
           COUNT(*) AS so_hoa_don,
           ISNULL(SUM(hd.tong_tien), 0) AS doanh_thu_ban_le
         FROM hoa_don hd
         WHERE CAST(hd.ngay_lap AS DATE) BETWEEN @tuNgay AND @denNgay
         GROUP BY ${periodExprHd}
         ORDER BY ky ASC`,
        { tuNgay: range.tu_ngay, denNgay: range.den_ngay }
      ),
      query(
        `SELECT
           ${periodExprPx} AS ky,
           SUM(CASE WHEN px.loai_xuat IN ('XUAT_SI', 'BAN_SI') THEN 1 ELSE 0 END) AS so_phieu_ban_si,
           ISNULL(SUM(CASE WHEN px.loai_xuat IN ('XUAT_SI', 'BAN_SI') THEN px.tong_tien ELSE 0 END), 0) AS doanh_thu_ban_si,
           SUM(CASE WHEN px.loai_xuat IN ('XUAT_HUY_HET_HAN', 'XUAT_HUY') THEN 1 ELSE 0 END) AS so_phieu_xuat_huy,
           ISNULL(SUM(CASE WHEN px.loai_xuat IN ('XUAT_HUY_HET_HAN', 'XUAT_HUY') THEN px.tong_tien ELSE 0 END), 0) AS gia_tri_xuat_huy
         FROM phieu_xuat px
         WHERE CAST(px.ngay_xuat AS DATE) BETWEEN @tuNgay AND @denNgay
         GROUP BY ${periodExprPx}
         ORDER BY ky ASC`,
        { tuNgay: range.tu_ngay, denNgay: range.den_ngay }
      ),
      // Gom nhóm theo từng lượt giao dịch đổi trả (ma_hd + ngay_doi_tra + loai_doi_tra) để xử lý chính xác trường hợp 1 phiếu nhiều dòng
      query(
        `SELECT
           ${periodExprDt} AS ky,
           pdt.ma_hd,
           pdt.ngay_doi_tra,
           pdt.loai_doi_tra,
           COUNT(*) AS so_dong,
           ISNULL(SUM(pdt.tien_chenh_lech), 0) AS net_chenh_lech
         FROM phieu_doi_tra pdt
         WHERE CAST(pdt.ngay_doi_tra AS DATE) BETWEEN @tuNgay AND @denNgay
         GROUP BY ${periodExprDt}, pdt.ma_hd, pdt.ngay_doi_tra, pdt.loai_doi_tra
         ORDER BY ky ASC`,
        { tuNgay: range.tu_ngay, denNgay: range.den_ngay }
      ),
      query(retailCostSubquery, { tuNgay: range.tu_ngay, denNgay: range.den_ngay }),
      query(wholesaleCostSubquery, { tuNgay: range.tu_ngay, denNgay: range.den_ngay }),
      query(returnCostSubquery, { tuNgay: range.tu_ngay, denNgay: range.den_ngay }),
      query(
        `SELECT
           ISNULL(SUM(CASE WHEN cn_sum.du_no > 0 THEN cn_sum.du_no ELSE 0 END), 0) AS tong_du_no_hien_tai,
           SUM(CASE WHEN cn_sum.du_no > 0 THEN 1 ELSE 0 END) AS so_khach_dang_no
         FROM (
           SELECT ma_kh, SUM(CASE WHEN loai = 'NO' THEN so_tien WHEN loai = 'TRA' THEN -so_tien ELSE 0 END) AS du_no
           FROM cong_no
           GROUP BY ma_kh
         ) cn_sum`
      ),
    ]);

  const periodMap = new Map();
  const ensurePeriod = (ky) => {
    if (!periodMap.has(ky)) {
      let label = ky;
      let fullLabel = ky;
      if (mode === 'THANG' && /^\d{4}-\d{2}$/.test(ky)) {
        const [y, m] = ky.split('-');
        label = `${m}/${y}`;
        fullLabel = `Tháng ${m}/${y}`;
      } else if (/^\d{4}-\d{2}-\d{2}$/.test(ky)) {
        const [y, m, d] = ky.split('-');
        label = `${d}/${m}`;
        fullLabel = `${d}/${m}/${y}`;
      }
      periodMap.set(ky, {
        key: ky,
        label,
        fullLabel,
        so_hoa_don: 0,
        so_phieu_ban_si: 0,
        so_phieu_xuat_huy: 0,
        so_phieu_doi_tra: 0,
        doanh_thu_ban_le: 0,
        doanh_thu_ban_si: 0,
        tien_hoan_tra: 0,
        tien_thu_them_doi_hang: 0,
        gia_tri_xuat_huy: 0,
        gia_von_ban_le: 0,
        gia_von_ban_si: 0,
        dieu_chinh_gia_von: 0,
      });
    }
    return periodMap.get(ky);
  };

  for (const bucket of buildTimeBuckets(range.tu_ngay, range.den_ngay, mode)) {
    const entry = ensurePeriod(bucket.key);
    entry.label = bucket.label;
    entry.fullLabel = bucket.fullLabel;
  }

  let tongDoanhThuBanLe = 0;
  let tongSoHoaDon = 0;
  for (const row of hdRes.recordset) {
    const entry = ensurePeriod(row.ky);
    const val = Number(row.doanh_thu_ban_le || 0);
    const cnt = Number(row.so_hoa_don || 0);
    entry.doanh_thu_ban_le += val;
    entry.so_hoa_don += cnt;
    tongDoanhThuBanLe += val;
    tongSoHoaDon += cnt;
  }

  let tongDoanhThuBanSi = 0;
  let tongSoPhieuBanSi = 0;
  let tongGiaTriXuatHuy = 0;
  let tongSoPhieuXuatHuy = 0;
  for (const row of pxRes.recordset) {
    const entry = ensurePeriod(row.ky);
    const si = Number(row.doanh_thu_ban_si || 0);
    const cntSi = Number(row.so_phieu_ban_si || 0);
    const huy = Number(row.gia_tri_xuat_huy || 0);
    const cntHuy = Number(row.so_phieu_xuat_huy || 0);

    entry.doanh_thu_ban_si += si;
    entry.so_phieu_ban_si += cntSi;
    entry.gia_tri_xuat_huy += huy;
    entry.so_phieu_xuat_huy += cntHuy;

    tongDoanhThuBanSi += si;
    tongSoPhieuBanSi += cntSi;
    tongGiaTriXuatHuy += huy;
    tongSoPhieuXuatHuy += cntHuy;
  }

  let tongTienHoanTra = 0;
  let tongTienThuThemDoiHang = 0;
  let tongSoPhieuDoiTra = 0;
  for (const ev of pdtEventsRes.recordset) {
    const entry = ensurePeriod(ev.ky);
    const net = Number(ev.net_chenh_lech || 0);
    entry.so_phieu_doi_tra += 1;
    tongSoPhieuDoiTra += 1;
    if (net < 0) {
      const hoan = Math.abs(net);
      entry.tien_hoan_tra += hoan;
      tongTienHoanTra += hoan;
    } else if (net > 0) {
      entry.tien_thu_them_doi_hang += net;
      tongTienThuThemDoiHang += net;
    }
  }

  let tongGiaVonBanLe = 0;
  for (const row of retailCostRes.recordset) {
    const entry = ensurePeriod(row.ky);
    const val = Number(row.gia_von_ban_le || 0);
    entry.gia_von_ban_le += val;
    tongGiaVonBanLe += val;
  }

  let tongGiaVonBanSi = 0;
  for (const row of wholesaleCostRes.recordset) {
    const entry = ensurePeriod(row.ky);
    const val = Number(row.gia_von_ban_si || 0);
    entry.gia_von_ban_si += val;
    tongGiaVonBanSi += val;
  }

  let tongDieuChinhGiaVon = 0;
  for (const row of returnCostRes.recordset) {
    const entry = ensurePeriod(row.ky);
    const val = Number(row.dieu_chinh_gia_von || 0);
    entry.dieu_chinh_gia_von += val;
    tongDieuChinhGiaVon += val;
  }

  const doanhThuTheoThoiGian = Array.from(periodMap.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((p) => {
      const doanhThuGop = p.doanh_thu_ban_le + p.doanh_thu_ban_si;
      const doanhThuThuan = doanhThuGop + p.tien_thu_them_doi_hang - p.tien_hoan_tra;
      const giaVon = Math.max(0, Math.round(p.gia_von_ban_le + p.gia_von_ban_si + p.dieu_chinh_gia_von));
      const loiNhuanGop = Math.round(doanhThuThuan - giaVon);
      const loiNhuanUocTinh = Math.round(loiNhuanGop - p.gia_tri_xuat_huy);
      return {
        key: p.key,
        label: p.label,
        fullLabel: p.fullLabel,
        doanh_thu_ban_le: Math.round(p.doanh_thu_ban_le),
        doanh_thu_ban_si: Math.round(p.doanh_thu_ban_si),
        doanh_thu_gop: Math.round(doanhThuGop),
        tien_hoan_tra: Math.round(p.tien_hoan_tra),
        tien_thu_them_doi_hang: Math.round(p.tien_thu_them_doi_hang),
        doanh_thu_thuan: Math.round(doanhThuThuan),
        gia_tri_xuat_huy: Math.round(p.gia_tri_xuat_huy),
        gia_von_uoc_tinh: giaVon,
        loi_nhuan_gop: loiNhuanGop,
        loi_nhuan_uoc_tinh: loiNhuanUocTinh,
        so_hoa_don: p.so_hoa_don,
        so_phieu_ban_si: p.so_phieu_ban_si,
        so_phieu_xuat_huy: p.so_phieu_xuat_huy,
        so_phieu_doi_tra: p.so_phieu_doi_tra,
        so_giao_dich: p.so_hoa_don + p.so_phieu_ban_si,
      };
    });

  const doanhThuGop = tongDoanhThuBanLe + tongDoanhThuBanSi;
  const doanhThuThuan = doanhThuGop + tongTienThuThemDoiHang - tongTienHoanTra;
  const giaVonUocTinh = Math.max(
    0,
    Math.round(tongGiaVonBanLe + tongGiaVonBanSi + tongDieuChinhGiaVon)
  );
  const loiNhuanGop = Math.round(doanhThuThuan - giaVonUocTinh);
  const loiNhuanUocTinh = Math.round(loiNhuanGop - tongGiaTriXuatHuy);

  const debtRow = debtRes.recordset[0] || {};

  return {
    filter: {
      tu_ngay: range.tu_ngay,
      den_ngay: range.den_ngay,
      kieu_xem: mode,
    },
    tong_quan: {
      doanh_thu_ban_le: Math.round(tongDoanhThuBanLe),
      doanh_thu_ban_si: Math.round(tongDoanhThuBanSi),
      doanh_thu_gop: Math.round(doanhThuGop),
      tien_hoan_tra: Math.round(tongTienHoanTra),
      tien_thu_them_doi_hang: Math.round(tongTienThuThemDoiHang),
      doanh_thu_thuan: Math.round(doanhThuThuan),
      gia_tri_xuat_huy: Math.round(tongGiaTriXuatHuy),
      tong_ton_that_va_hoan: Math.round(tongGiaTriXuatHuy + tongTienHoanTra),
      gia_von_uoc_tinh: giaVonUocTinh,
      loi_nhuan_gop: loiNhuanGop,
      loi_nhuan_uoc_tinh: loiNhuanUocTinh,
      so_hoa_don: tongSoHoaDon,
      so_phieu_ban_si: tongSoPhieuBanSi,
      so_phieu_xuat_huy: tongSoPhieuXuatHuy,
      so_phieu_doi_tra: tongSoPhieuDoiTra,
      tong_du_no_hien_tai: Math.max(0, Math.round(Number(debtRow.tong_du_no_hien_tai || 0))),
      so_khach_dang_no: Number(debtRow.so_khach_dang_no || 0),
    },
    doanhThuTheoThoiGian,
  };
}

/**
 * Thống kê Doanh thu & Số lượng bán ra (quy đổi về đơn vị cơ sở) theo từng mặt sản phẩm
 * từ cả chi_tiet_hoa_don (bán lẻ) và chi_tiet_phieu_xuat (bán sỉ).
 */
async function getDoanhThuSanPham({
  tu_ngay,
  den_ngay,
  search = '',
  ma_loai = null,
} = {}) {
  const range = normalizeDateFilter(tu_ngay, den_ngay);

  const conditions = [];
  const params = {
    tuNgay: range.tu_ngay,
    denNgay: range.den_ngay,
  };

  const keyword = String(search || '').trim();
  if (keyword) {
    conditions.push('(hh.ten_hh LIKE @keyword OR ISNULL(hh.ma_vach, \'\') LIKE @keyword)');
    params.keyword = `%${keyword}%`;
  }

  if (ma_loai !== null && ma_loai !== undefined && ma_loai !== '') {
    const parsedLoai = Number(ma_loai);
    if (Number.isInteger(parsedLoai) && parsedLoai > 0) {
      conditions.push('hh.ma_loai = @maLoai');
      params.maLoai = parsedLoai;
    }
  }

  const extraWhere = conditions.length > 0 ? `AND ${conditions.join(' AND ')}` : '';

  const result = await query(
    `SELECT
       hh.ma_hh,
       hh.ma_vach,
       hh.ten_hh,
       hh.ma_loai,
       lh.ten_loai,
       kv.ten_khu_vuc,
       ISNULL(dv_cs.ten_dv, N'Đơn vị') AS don_vi_co_so,
       ISNULL(retail.so_luong_ban_le, 0) AS so_luong_ban_le,
       ISNULL(retail.doanh_thu_ban_le, 0) AS doanh_thu_ban_le,
       ISNULL(retail.gia_von_ban_le, 0) AS gia_von_ban_le,
       ISNULL(retail.so_luot_ban_le, 0) AS so_luot_ban_le,
       ISNULL(wholesale.so_luong_ban_si, 0) AS so_luong_ban_si,
       ISNULL(wholesale.doanh_thu_ban_si, 0) AS doanh_thu_ban_si,
       ISNULL(wholesale.gia_von_ban_si, 0) AS gia_von_ban_si,
       ISNULL(wholesale.so_luot_ban_si, 0) AS so_luot_ban_si,
       (ISNULL(retail.so_luong_ban_le, 0) + ISNULL(wholesale.so_luong_ban_si, 0)) AS tong_so_luong_co_so,
       (ISNULL(retail.doanh_thu_ban_le, 0) + ISNULL(wholesale.doanh_thu_ban_si, 0)) AS tong_doanh_thu,
       (ISNULL(retail.gia_von_ban_le, 0) + ISNULL(wholesale.gia_von_ban_si, 0)) AS tong_gia_von
     FROM hang_hoa hh
     INNER JOIN loai_hang lh ON lh.ma_loai = hh.ma_loai
     LEFT JOIN khu_vuc_kho kv ON kv.ma_khu_vuc = hh.ma_khu_vuc
     OUTER APPLY (
       SELECT TOP 1 dv.ten_dv
       FROM don_vi_tinh dv
       WHERE dv.ma_hh = hh.ma_hh AND dv.la_don_vi_co_so = 1
       ORDER BY dv.ma_dv ASC
     ) dv_cs
     LEFT JOIN (
       SELECT
         ct.ma_hh,
         SUM(ct.so_luong * ISNULL(dv.he_so_quy_doi, 1)) AS so_luong_ban_le,
         SUM(ct.thanh_tien) AS doanh_thu_ban_le,
         SUM(
           ct.so_luong * ISNULL(dv.he_so_quy_doi, 1) *
           COALESCE(
             CASE WHEN ctpn.ma_ctpn IS NOT NULL THEN CAST(ctpn.gia_nhap AS DECIMAL(18,4)) / NULLIF(ISNULL(dv_lot.he_so_quy_doi, 1), 0) ELSE NULL END,
             latest_lot.unit_cost,
             ISNULL(hh_r.gia_nhap, 0)
           )
         ) AS gia_von_ban_le,
         COUNT(DISTINCT ct.ma_hd) AS so_luot_ban_le
       FROM chi_tiet_hoa_don ct
       INNER JOIN hoa_don hd ON hd.ma_hd = ct.ma_hd
       INNER JOIN hang_hoa hh_r ON hh_r.ma_hh = ct.ma_hh
       INNER JOIN don_vi_tinh dv ON dv.ma_dv = ct.ma_dv
       LEFT JOIN chi_tiet_phieu_nhap ctpn ON ctpn.ma_ctpn = ct.ma_ctpn
       LEFT JOIN don_vi_tinh dv_lot ON dv_lot.ma_dv = ctpn.ma_dv
       OUTER APPLY (
         SELECT TOP 1 CAST(c2.gia_nhap AS DECIMAL(18,4)) / NULLIF(ISNULL(dv2.he_so_quy_doi, 1), 0) AS unit_cost
         FROM chi_tiet_phieu_nhap c2
         LEFT JOIN don_vi_tinh dv2 ON dv2.ma_dv = c2.ma_dv
         WHERE c2.ma_hh = ct.ma_hh AND c2.gia_nhap > 0
         ORDER BY c2.ma_ctpn DESC
       ) latest_lot
       WHERE CAST(hd.ngay_lap AS DATE) BETWEEN @tuNgay AND @denNgay
       GROUP BY ct.ma_hh
     ) retail ON retail.ma_hh = hh.ma_hh
     LEFT JOIN (
       SELECT
         ct.ma_hh,
         SUM(ct.so_luong * ISNULL(dv.he_so_quy_doi, 1)) AS so_luong_ban_si,
         SUM(ct.thanh_tien) AS doanh_thu_ban_si,
         SUM(
           ct.so_luong * ISNULL(dv.he_so_quy_doi, 1) *
           COALESCE(
             CASE WHEN ctpn.ma_ctpn IS NOT NULL THEN CAST(ctpn.gia_nhap AS DECIMAL(18,4)) / NULLIF(ISNULL(dv_lot.he_so_quy_doi, 1), 0) ELSE NULL END,
             latest_lot.unit_cost,
             ISNULL(hh_w.gia_nhap, 0)
           )
         ) AS gia_von_ban_si,
         COUNT(DISTINCT ct.ma_px) AS so_luot_ban_si
       FROM chi_tiet_phieu_xuat ct
       INNER JOIN phieu_xuat px ON px.ma_px = ct.ma_px
       INNER JOIN hang_hoa hh_w ON hh_w.ma_hh = ct.ma_hh
       INNER JOIN don_vi_tinh dv ON dv.ma_dv = ct.ma_dv
       LEFT JOIN chi_tiet_phieu_nhap ctpn ON ctpn.ma_ctpn = ct.ma_ctpn
       LEFT JOIN don_vi_tinh dv_lot ON dv_lot.ma_dv = ctpn.ma_dv
       OUTER APPLY (
         SELECT TOP 1 CAST(c2.gia_nhap AS DECIMAL(18,4)) / NULLIF(ISNULL(dv2.he_so_quy_doi, 1), 0) AS unit_cost
         FROM chi_tiet_phieu_nhap c2
         LEFT JOIN don_vi_tinh dv2 ON dv2.ma_dv = c2.ma_dv
         WHERE c2.ma_hh = ct.ma_hh AND c2.gia_nhap > 0
         ORDER BY c2.ma_ctpn DESC
       ) latest_lot
       WHERE px.loai_xuat IN ('XUAT_SI', 'BAN_SI')
         AND CAST(px.ngay_xuat AS DATE) BETWEEN @tuNgay AND @denNgay
       GROUP BY ct.ma_hh
     ) wholesale ON wholesale.ma_hh = hh.ma_hh
     WHERE (ISNULL(retail.so_luong_ban_le, 0) > 0 OR ISNULL(wholesale.so_luong_ban_si, 0) > 0)
       ${extraWhere}
     ORDER BY tong_doanh_thu DESC, tong_so_luong_co_so DESC, hh.ten_hh ASC`,
    params
  );

  const rows = result.recordset;
  const totalRevenue = rows.reduce((sum, r) => sum + Number(r.tong_doanh_thu || 0), 0);

  let tongSoLuongCoSo = 0;
  let tongGiaVon = 0;
  let tongDoanhThuBanLe = 0;
  let tongDoanhThuBanSi = 0;

  const items = rows.map((row) => {
    const slBanLe = Number(row.so_luong_ban_le || 0);
    const slBanSi = Number(row.so_luong_ban_si || 0);
    const tongSl = Number(row.tong_so_luong_co_so || 0);
    const dtBanLe = Math.round(Number(row.doanh_thu_ban_le || 0));
    const dtBanSi = Math.round(Number(row.doanh_thu_ban_si || 0));
    const dtTong = Math.round(Number(row.tong_doanh_thu || 0));
    const giaVon = Math.round(Number(row.tong_gia_von || 0));
    const loiNhuan = dtTong - giaVon;
    const tyTrong = totalRevenue > 0 ? Number(((dtTong / totalRevenue) * 100).toFixed(1)) : 0;

    tongSoLuongCoSo += tongSl;
    tongGiaVon += giaVon;
    tongDoanhThuBanLe += dtBanLe;
    tongDoanhThuBanSi += dtBanSi;

    return {
      ma_hh: row.ma_hh,
      ma_vach: row.ma_vach || '',
      ten_hh: row.ten_hh,
      ma_loai: row.ma_loai,
      ten_loai: row.ten_loai || '',
      ten_khu_vuc: row.ten_khu_vuc || '',
      don_vi_co_so: row.don_vi_co_so || 'Đơn vị',
      so_luong_ban_le: slBanLe,
      so_luong_ban_si: slBanSi,
      tong_so_luong_co_so: tongSl,
      so_luot_ban_le: Number(row.so_luot_ban_le || 0),
      so_luot_ban_si: Number(row.so_luot_ban_si || 0),
      doanh_thu_ban_le: dtBanLe,
      doanh_thu_ban_si: dtBanSi,
      tong_doanh_thu: dtTong,
      gia_von_uoc_tinh: giaVon,
      loi_nhuan_uoc_tinh: loiNhuan,
      ty_trong_phan_tram: tyTrong,
    };
  });

  return {
    filter: {
      tu_ngay: range.tu_ngay,
      den_ngay: range.den_ngay,
      search: keyword,
      ma_loai: ma_loai || null,
    },
    summary: {
      so_mat_hang_da_ban: items.length,
      tong_so_luong_co_so: tongSoLuongCoSo,
      tong_doanh_thu_ban_le: tongDoanhThuBanLe,
      tong_doanh_thu_ban_si: tongDoanhThuBanSi,
      tong_doanh_thu: Math.round(totalRevenue),
      tong_gia_von_uoc_tinh: tongGiaVon,
      tong_loi_nhuan_uoc_tinh: Math.round(totalRevenue) - tongGiaVon,
    },
    items,
  };
}

/**
 * Thống kê Hàng tồn kho: số lượng tồn hiện tại, đơn vị tính, khu vực lưu trữ,
 * giá nhập (quy đổi đơn vị cơ sở), tổng giá trị vốn tồn kho và trạng thái tồn.
 */
async function getTonKho({
  search = '',
  ma_khu_vuc = null,
  ma_loai = null,
  trang_thai_ton = 'TAT_CA',
} = {}) {
  const conditions = ["hh.trang_thai = 'DANG_BAN'"];
  const params = {};

  const keyword = String(search || '').trim();
  if (keyword) {
    conditions.push('(hh.ten_hh LIKE @keyword OR ISNULL(hh.ma_vach, \'\') LIKE @keyword)');
    params.keyword = `%${keyword}%`;
  }

  if (ma_khu_vuc !== null && ma_khu_vuc !== undefined && ma_khu_vuc !== '') {
    const parsedKv = Number(ma_khu_vuc);
    if (Number.isInteger(parsedKv) && parsedKv > 0) {
      conditions.push('hh.ma_khu_vuc = @maKhuVuc');
      params.maKhuVuc = parsedKv;
    }
  }

  if (ma_loai !== null && ma_loai !== undefined && ma_loai !== '') {
    const parsedLoai = Number(ma_loai);
    if (Number.isInteger(parsedLoai) && parsedLoai > 0) {
      conditions.push('hh.ma_loai = @maLoai');
      params.maLoai = parsedLoai;
    }
  }

  const filterStatus = String(trang_thai_ton || 'TAT_CA').trim().toUpperCase();
  if (filterStatus === 'HET_HANG') {
    conditions.push('hh.so_luong_ton <= 0');
  } else if (filterStatus === 'SAP_HET') {
    conditions.push('hh.so_luong_ton > 0 AND hh.so_luong_ton <= hh.ton_toi_thieu');
  } else if (filterStatus === 'BINH_THUONG') {
    conditions.push('hh.so_luong_ton > hh.ton_toi_thieu');
  } else if (filterStatus === 'CANH_BAO') {
    conditions.push('hh.so_luong_ton <= hh.ton_toi_thieu');
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;

  const res = await query(
    `SELECT
       hh.ma_hh,
       hh.ma_vach,
       hh.ten_hh,
       hh.so_luong_ton,
       hh.ton_toi_thieu,
       hh.trang_thai,
       hh.ma_loai,
       lh.ten_loai,
       hh.ma_khu_vuc,
       kv.ten_khu_vuc,
       hh.gia_nhap AS gia_nhap_raw,
       ISNULL(dv_cs.ten_dv, N'Đơn vị') AS don_vi_tinh,
       ISNULL(dv_cs.gia_ban, 0) AS gia_ban_co_so,
       ISNULL(lot_val.lot_qty, 0) AS lot_qty,
       ISNULL(lot_val.lot_capital, 0) AS lot_capital,
       ISNULL(lot_val.so_lo_con_hang, 0) AS so_lo_con_hang,
       lot_val.han_su_dung_gan_nhat,
       COALESCE(
         NULLIF(latest_lot.unit_cost, 0),
         CASE WHEN hh.gia_nhap > 0 THEN hh.gia_nhap ELSE 0 END
       ) AS gia_nhap_co_so
     FROM hang_hoa hh
     INNER JOIN loai_hang lh ON lh.ma_loai = hh.ma_loai
     INNER JOIN khu_vuc_kho kv ON kv.ma_khu_vuc = hh.ma_khu_vuc
     OUTER APPLY (
       SELECT TOP 1 dv.ten_dv, dv.gia_ban
       FROM don_vi_tinh dv
       WHERE dv.ma_hh = hh.ma_hh AND dv.la_don_vi_co_so = 1
       ORDER BY dv.ma_dv ASC
     ) dv_cs
     OUTER APPLY (
       SELECT
         COUNT(*) AS so_lo_con_hang,
         SUM(c.so_luong_con_lai) AS lot_qty,
         SUM(c.so_luong_con_lai * (CAST(ISNULL(c.gia_nhap, 0) AS DECIMAL(18,4)) / NULLIF(ISNULL(dv_l.he_so_quy_doi, 1), 0))) AS lot_capital,
         MIN(c.han_su_dung) AS han_su_dung_gan_nhat
       FROM chi_tiet_phieu_nhap c
       LEFT JOIN don_vi_tinh dv_l ON dv_l.ma_dv = c.ma_dv
       WHERE c.ma_hh = hh.ma_hh AND c.so_luong_con_lai > 0
     ) lot_val
     OUTER APPLY (
       SELECT TOP 1
         CAST(c2.gia_nhap AS DECIMAL(18,4)) / NULLIF(ISNULL(dv2.he_so_quy_doi, 1), 0) AS unit_cost
       FROM chi_tiet_phieu_nhap c2
       LEFT JOIN don_vi_tinh dv2 ON dv2.ma_dv = c2.ma_dv
       WHERE c2.ma_hh = hh.ma_hh AND c2.gia_nhap > 0
       ORDER BY c2.ma_ctpn DESC
     ) latest_lot
     ${whereClause}
     ORDER BY
       CASE
         WHEN hh.so_luong_ton <= 0 THEN 0
         WHEN hh.so_luong_ton <= hh.ton_toi_thieu THEN 1
         ELSE 2
       END ASC,
       kv.ten_khu_vuc ASC,
       hh.ten_hh ASC`,
    params
  );

  const warehouseMap = new Map();
  let tongSoLuongTon = 0;
  let tongGiaTriVon = 0;
  let soBinhThuong = 0;
  let soSapHet = 0;
  let soHetHang = 0;

  const items = res.recordset.map((row) => {
    const soLuongTon = Number(row.so_luong_ton || 0);
    const tonToiThieu = Number(row.ton_toi_thieu || 0);
    const giaNhapCoSo = Math.round(Number(row.gia_nhap_co_so || 0));
    const lotQty = Number(row.lot_qty || 0);
    const lotCap = Number(row.lot_capital || 0);

    const tongGiaTriVonSp =
      soLuongTon <= 0
        ? 0
        : Math.round(
            lotQty >= soLuongTon
              ? lotCap
              : lotCap + (soLuongTon - lotQty) * Number(row.gia_nhap_co_so || 0)
          );

    let trangThaiTon = 'BINH_THUONG';
    let nhanTrangThai = 'Bình thường';
    if (soLuongTon <= 0) {
      trangThaiTon = 'HET_HANG';
      nhanTrangThai = 'Hết hàng';
      soHetHang += 1;
    } else if (soLuongTon <= tonToiThieu) {
      trangThaiTon = 'SAP_HET';
      nhanTrangThai = 'Sắp hết';
      soSapHet += 1;
    } else {
      soBinhThuong += 1;
    }

    tongSoLuongTon += soLuongTon;
    tongGiaTriVon += tongGiaTriVonSp;

    if (!warehouseMap.has(row.ma_khu_vuc)) {
      warehouseMap.set(row.ma_khu_vuc, {
        ma_khu_vuc: row.ma_khu_vuc,
        ten_khu_vuc: row.ten_khu_vuc,
        so_mat_hang: 0,
        tong_so_luong_ton: 0,
        tong_gia_tri_von: 0,
        so_canh_bao: 0,
      });
    }
    const wh = warehouseMap.get(row.ma_khu_vuc);
    wh.so_mat_hang += 1;
    wh.tong_so_luong_ton += soLuongTon;
    wh.tong_gia_tri_von += tongGiaTriVonSp;
    if (trangThaiTon !== 'BINH_THUONG') wh.so_canh_bao += 1;

    return {
      ma_hh: row.ma_hh,
      ma_vach: row.ma_vach || '',
      ten_hh: row.ten_hh,
      so_luong_ton: soLuongTon,
      ton_toi_thieu: tonToiThieu,
      don_vi_tinh: row.don_vi_tinh || 'Đơn vị',
      ma_loai: row.ma_loai,
      ten_loai: row.ten_loai || '',
      ma_khu_vuc: row.ma_khu_vuc,
      ten_khu_vuc: row.ten_khu_vuc || '',
      gia_nhap: giaNhapCoSo,
      gia_ban: Math.round(Number(row.gia_ban_co_so || 0)),
      tong_gia_tri_von: tongGiaTriVonSp,
      trang_thai_ton: trangThaiTon,
      nhan_trang_thai: nhanTrangThai,
      so_lo_con_hang: Number(row.so_lo_con_hang || 0),
      han_su_dung_gan_nhat: row.han_su_dung_gan_nhat || null,
    };
  });

  const theo_khu_vuc = Array.from(warehouseMap.values()).sort(
    (a, b) => b.tong_gia_tri_von - a.tong_gia_tri_von
  );

  return {
    summary: {
      tong_mat_hang: items.length,
      tong_so_luong_ton: tongSoLuongTon,
      tong_gia_tri_von: tongGiaTriVon,
      so_binh_thuong: soBinhThuong,
      so_sap_het: soSapHet,
      so_het_hang: soHetHang,
    },
    theo_khu_vuc,
    items,
  };
}

function allocateDebtsForCustomer(congNoRows = []) {
  const sorted = [...congNoRows].sort((a, b) => {
    const tA = new Date(a.ngay_ghi).getTime() || 0;
    const tB = new Date(b.ngay_ghi).getTime() || 0;
    if (tA !== tB) return tA - tB;
    return Number(a.ma_cn) - Number(b.ma_cn);
  });

  const debts = [];
  const payments = [];

  for (const row of sorted) {
    const soTien = Number(row.so_tien || 0);
    if (row.loai === 'NO') {
      debts.push({
        ma_cn: Number(row.ma_cn),
        ma_hd: row.ma_hd ? Number(row.ma_hd) : null,
        ngay_ghi: row.ngay_ghi,
        ghi_chu: row.ghi_chu || '',
        so_tien_no_ban_dau: soTien,
        so_tien_da_tra: 0,
        so_tien_con_no: soTien,
      });
    } else if (row.loai === 'TRA') {
      payments.push({
        ma_cn: Number(row.ma_cn),
        ma_hd: row.ma_hd ? Number(row.ma_hd) : null,
        so_tien_tra: soTien,
      });
    }
  }

  const unlinked = [];
  for (const p of payments) {
    let remaining = p.so_tien_tra;
    if (p.ma_hd) {
      for (const d of debts) {
        if (remaining <= 0) break;
        if (d.ma_hd === p.ma_hd && d.so_tien_con_no > 0) {
          const applied = Math.min(remaining, d.so_tien_con_no);
          d.so_tien_da_tra += applied;
          d.so_tien_con_no = Math.max(0, d.so_tien_con_no - applied);
          remaining -= applied;
        }
      }
    }
    if (remaining > 0) unlinked.push(remaining);
  }

  for (let remaining of unlinked) {
    for (const d of debts) {
      if (remaining <= 0) break;
      if (d.so_tien_con_no > 0) {
        const applied = Math.min(remaining, d.so_tien_con_no);
        d.so_tien_da_tra += applied;
        d.so_tien_con_no = Math.max(0, d.so_tien_con_no - applied);
        remaining -= applied;
      }
    }
  }

  const openDebts = debts.filter((d) => d.so_tien_con_no > 0);
  const tongNoBanDau = debts.reduce((s, d) => s + d.so_tien_no_ban_dau, 0);
  const tongDaTra = payments.reduce((s, p) => s + p.so_tien_tra, 0);
  const tongNo = Math.max(0, tongNoBanDau - tongDaTra);

  const ngayGanNhat =
    debts.length > 0 ? debts[debts.length - 1].ngay_ghi : null;
  const ngayCuNhatChuaTra =
    openDebts.length > 0 ? openDebts[0].ngay_ghi : null;

  return {
    tong_no_ban_dau: Math.round(tongNoBanDau),
    tong_da_tra: Math.round(tongDaTra),
    tong_no: Math.round(tongNo),
    so_khoan_no_chua_tat_toan: openDebts.length,
    ngay_phat_sinh_no_gan_nhat: ngayGanNhat,
    ngay_no_cu_nhat_chua_tra: ngayCuNhatChuaTra,
  };
}

/**
 * Thống kê Công nợ khách hàng: tổng dư nợ phải thu và danh sách khách đang có nợ (tong_no > 0).
 */
async function getCongNo({ search = '' } = {}) {
  const keyword = String(search || '').trim();
  const params = {};
  let whereClause = '';

  if (keyword) {
    const cleanSearch = keyword.replace(/^#/, '');
    whereClause = `WHERE (
      kh.ten_kh LIKE @keyword
      OR ISNULL(kh.so_dien_thoai, '') LIKE @keyword
      OR ISNULL(kh.dia_chi, '') LIKE @keyword
      OR CAST(kh.ma_kh AS NVARCHAR(20)) LIKE @cleanKeyword
    )`;
    params.keyword = `%${keyword}%`;
    params.cleanKeyword = `%${cleanSearch || keyword}%`;
  }

  const [khRes, cnRes] = await Promise.all([
    query(
      `SELECT kh.ma_kh, kh.ten_kh, kh.so_dien_thoai, kh.dia_chi
       FROM khach_hang kh
       ${whereClause}`,
      params
    ),
    query(
      `SELECT ma_cn, loai, so_tien, ngay_ghi, ghi_chu, ma_kh, ma_hd
       FROM cong_no
       ORDER BY ngay_ghi ASC, ma_cn ASC`
    ),
  ]);

  const cnByKh = new Map();
  for (const row of cnRes.recordset) {
    if (!cnByKh.has(row.ma_kh)) cnByKh.set(row.ma_kh, []);
    cnByKh.get(row.ma_kh).push(row);
  }

  const debtors = [];
  let tongDuNoPhaiThu = 0;
  let tongKhoanNoChuaTatToan = 0;

  for (const kh of khRes.recordset) {
    const rows = cnByKh.get(kh.ma_kh) || [];
    if (rows.length === 0) continue;

    const alloc = allocateDebtsForCustomer(rows);
    if (alloc.tong_no <= 0) continue;

    tongDuNoPhaiThu += alloc.tong_no;
    tongKhoanNoChuaTatToan += alloc.so_khoan_no_chua_tat_toan;

    debtors.push({
      ma_kh: kh.ma_kh,
      ten_kh: kh.ten_kh,
      so_dien_thoai: kh.so_dien_thoai || '',
      dia_chi: kh.dia_chi || '',
      tong_no_ban_dau: alloc.tong_no_ban_dau,
      tong_da_tra: alloc.tong_da_tra,
      tong_no: alloc.tong_no,
      so_khoan_no_chua_tat_toan: alloc.so_khoan_no_chua_tat_toan,
      ngay_phat_sinh_no_gan_nhat: alloc.ngay_phat_sinh_no_gan_nhat,
      ngay_no_cu_nhat_chua_tra: alloc.ngay_no_cu_nhat_chua_tra,
    });
  }

  debtors.sort((a, b) => b.tong_no - a.tong_no || a.ten_kh.localeCompare(b.ten_kh, 'vi'));

  return {
    summary: {
      tong_du_no_phai_thu: Math.round(tongDuNoPhaiThu),
      so_khach_dang_no: debtors.length,
      tong_khoan_no_chua_tat_toan: tongKhoanNoChuaTatToan,
    },
    items: debtors,
  };
}

function formatFileSize(bytes) {
  const num = Number(bytes || 0);
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Sao lưu dữ liệu CSDL ql_taphoa vào thư mục server/backups/:
 * - Ưu tiên thực thi SQL Server BACKUP DATABASE ql_taphoa TO DISK = '...'
 * - Tự động fallback sang xuất snapshot JSON toàn bộ 15 bảng nếu quyền SQL Server bị giới hạn.
 */
async function backupDatabase(maNd = null) {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });

  const now = new Date();
  const stamp = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}_${pad2(
    now.getHours()
  )}${pad2(now.getMinutes())}${pad2(now.getSeconds())}`;

  const bakFileName = `ql_taphoa_backup_${stamp}.bak`;
  const bakPath = path.join(BACKUP_DIR, bakFileName);

  try {
    await query(
      `BACKUP DATABASE [ql_taphoa] TO DISK = @diskPath WITH FORMAT, INIT, NAME = @backupName`,
      {
        diskPath: bakPath,
        backupName: `ql_taphoa-Full-${stamp}`,
      }
    );

    const stats = fs.statSync(bakPath);
    return {
      file_name: bakFileName,
      relative_path: `server/backups/${bakFileName}`,
      size_bytes: stats.size,
      size_formatted: formatFileSize(stats.size),
      created_at: now.toISOString(),
      method: 'SQL_SERVER_BAK',
      method_label: 'SQL Server Full Backup (.bak)',
      database: 'ql_taphoa',
      created_by: maNd,
    };
  } catch (bakError) {
    // Fallback sang xuất bản sao lưu JSON toàn bộ 15 bảng chính nếu quyền SQL Server bị giới hạn
    if (fs.existsSync(bakPath)) {
      fs.unlinkSync(bakPath);
    }

    const tablesData = {};
    const rowCounts = {};
    for (const table of BACKUP_TABLES) {
      const tableRes = await query(`SELECT * FROM [${table}]`);
      tablesData[table] = tableRes.recordset;
      rowCounts[table] = tableRes.recordset.length;
    }

    const jsonFileName = `ql_taphoa_backup_${stamp}.json`;
    const jsonPath = path.join(BACKUP_DIR, jsonFileName);

    const snapshot = {
      metadata: {
        database: 'ql_taphoa',
        exported_at: now.toISOString(),
        method: 'JSON_FALLBACK',
        sql_backup_error: bakError.message,
        created_by: maNd,
        table_count: BACKUP_TABLES.length,
        row_counts: rowCounts,
      },
      tables: tablesData,
    };

    fs.writeFileSync(jsonPath, JSON.stringify(snapshot, null, 2), 'utf8');
    const stats = fs.statSync(jsonPath);

    return {
      file_name: jsonFileName,
      relative_path: `server/backups/${jsonFileName}`,
      size_bytes: stats.size,
      size_formatted: formatFileSize(stats.size),
      created_at: now.toISOString(),
      method: 'JSON_FALLBACK',
      method_label: 'JSON Snapshot Backup (.json)',
      fallback_reason: bakError.message,
      database: 'ql_taphoa',
      table_count: BACKUP_TABLES.length,
      row_counts: rowCounts,
      created_by: maNd,
    };
  }
}

/**
 * Liệt kê lịch sử các file sao lưu trong thư mục server/backups/.
 */
async function getBackupHistory() {
  if (!fs.existsSync(BACKUP_DIR)) {
    return [];
  }

  const entries = fs.readdirSync(BACKUP_DIR, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (!/\.(bak|json)$/i.test(entry.name)) continue;
    if (entry.name.startsWith('_')) continue;

    const fullPath = path.join(BACKUP_DIR, entry.name);
    const stat = fs.statSync(fullPath);
    const isBak = /\.bak$/i.test(entry.name);

    files.push({
      file_name: entry.name,
      relative_path: `server/backups/${entry.name}`,
      size_bytes: stat.size,
      size_formatted: formatFileSize(stat.size),
      created_at: stat.mtime.toISOString(),
      method: isBak ? 'SQL_SERVER_BAK' : 'JSON_FALLBACK',
      method_label: isBak ? 'SQL Server (.bak)' : 'JSON Snapshot (.json)',
    });
  }

  files.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  return files;
}

function resolveBackupFilePath(fileName) {
  const cleanName = path.basename(String(fileName || '').trim());
  if (!/^[a-zA-Z0-9._-]+\.(bak|json)$/i.test(cleanName)) {
    throw createAppError('Tên tệp sao lưu không hợp lệ.', 400);
  }
  const fullPath = path.join(BACKUP_DIR, cleanName);
  if (!fs.existsSync(fullPath)) {
    throw createAppError('Không tìm thấy tệp sao lưu yêu cầu.', 404);
  }
  return { fileName: cleanName, fullPath };
}

module.exports = {
  getDoanhThu,
  getDoanhThuSanPham,
  getTonKho,
  getCongNo,
  backupDatabase,
  getBackupHistory,
  resolveBackupFilePath,
};
