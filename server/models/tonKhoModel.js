const { query } = require('../config/db');

function createAppError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function mapUnitRow(row) {
  return {
    ma_dv: row.ma_dv,
    ten_dv: row.ten_dv,
    he_so_quy_doi: Number(row.he_so_quy_doi || 1),
    gia_ban: Number(row.gia_ban || 0),
    la_don_vi_co_so: Boolean(row.la_don_vi_co_so),
    ma_hh: row.ma_hh,
  };
}

function resolveStockStatus(soLuongTon, tonToiThieu) {
  const qty = Number(soLuongTon || 0);
  const minQty = Number(tonToiThieu || 0);
  if (qty <= 0) return 'HET_HANG';
  if (qty <= minQty) return 'SAP_HET';
  return 'BINH_THUONG';
}

function resolveExpiryStatus(hanSuDung, soNgayConLai) {
  if (!hanSuDung) return 'KHONG_HSD';
  const days = Number(soNgayConLai);
  if (days < 0) return 'DA_HET_HAN';
  if (days <= 30) return 'SAP_HET_HAN';
  return 'CON_HAN';
}

/**
 * Thống kê tổng quan tồn kho & cảnh báo nhanh:
 * - Tổng số mặt hàng đang kinh doanh
 * - Tổng giá trị tồn kho (so_luong_ton * gia_nhap)
 * - Số mặt hàng sắp hết / hết hàng (so_luong_ton <= ton_toi_thieu)
 * - Số lô hàng đã hết hạn hoặc sắp hết hạn (han_su_dung <= GETDATE() + 30 ngày và so_luong_con_lai > 0)
 */
async function getThongKe() {
  const productStatsResult = await query(
    `SELECT
       COUNT(*) AS tong_mat_hang,
       ISNULL(SUM(CAST(hh.so_luong_ton AS DECIMAL(18, 2)) * CAST(ISNULL(hh.gia_nhap, 0) AS DECIMAL(18, 2))), 0) AS tong_gia_tri_ton,
       SUM(CASE WHEN hh.so_luong_ton <= hh.ton_toi_thieu THEN 1 ELSE 0 END) AS so_mat_hang_canh_bao_ton,
       SUM(CASE WHEN hh.so_luong_ton > 0 AND hh.so_luong_ton <= hh.ton_toi_thieu THEN 1 ELSE 0 END) AS so_mat_hang_sap_het,
       SUM(CASE WHEN hh.so_luong_ton <= 0 THEN 1 ELSE 0 END) AS so_mat_hang_het_hang
     FROM hang_hoa hh
     WHERE hh.trang_thai = 'DANG_BAN'`
  );

  const batchStatsResult = await query(
    `SELECT
       COUNT(*) AS tong_lo_con_hang,
       SUM(
         CASE
           WHEN ctpn.han_su_dung IS NOT NULL
            AND CAST(ctpn.han_su_dung AS DATE) <= DATEADD(DAY, 30, CAST(GETDATE() AS DATE))
           THEN 1 ELSE 0
         END
       ) AS so_lo_canh_bao_hsd,
       SUM(
         CASE
           WHEN ctpn.han_su_dung IS NOT NULL
            AND CAST(ctpn.han_su_dung AS DATE) < CAST(GETDATE() AS DATE)
           THEN 1 ELSE 0
         END
       ) AS so_lo_da_het_han,
       SUM(
         CASE
           WHEN ctpn.han_su_dung IS NOT NULL
            AND CAST(ctpn.han_su_dung AS DATE) >= CAST(GETDATE() AS DATE)
            AND CAST(ctpn.han_su_dung AS DATE) <= DATEADD(DAY, 30, CAST(GETDATE() AS DATE))
           THEN 1 ELSE 0
         END
       ) AS so_lo_sap_het_han
     FROM chi_tiet_phieu_nhap ctpn
     INNER JOIN hang_hoa hh ON hh.ma_hh = ctpn.ma_hh
     WHERE ctpn.so_luong_con_lai > 0`
  );

  const p = productStatsResult.recordset[0] || {};
  const b = batchStatsResult.recordset[0] || {};

  return {
    tong_mat_hang: Number(p.tong_mat_hang || 0),
    tong_gia_tri_ton: Number(p.tong_gia_tri_ton || 0),
    so_mat_hang_canh_bao_ton: Number(p.so_mat_hang_canh_bao_ton || 0),
    so_mat_hang_sap_het: Number(p.so_mat_hang_sap_het || 0),
    so_mat_hang_het_hang: Number(p.so_mat_hang_het_hang || 0),
    tong_lo_con_hang: Number(b.tong_lo_con_hang || 0),
    so_lo_canh_bao_hsd: Number(b.so_lo_canh_bao_hsd || 0),
    so_lo_da_het_han: Number(b.so_lo_da_het_han || 0),
    so_lo_sap_het_han: Number(b.so_lo_sap_het_han || 0),
  };
}

/**
 * Danh sách tồn kho theo sản phẩm.
 * Hỗ trợ tìm kiếm theo tên/mã vạch, lọc theo khu vực kho (ma_khu_vuc),
 * lọc theo loại hàng (ma_loai), và lọc theo trạng thái cảnh báo tồn:
 * TAT_CA | SAP_HET | HET_HANG | BINH_THUONG | CANH_BAO (SAP_HET + HET_HANG)
 */
async function getSanPhamTonKho({
  search = '',
  ma_khu_vuc = null,
  ma_loai = null,
  trang_thai_ton = 'TAT_CA',
} = {}) {
  const conditions = ["hh.trang_thai = 'DANG_BAN'"];
  const params = {};

  const keyword = String(search || '').trim();
  if (keyword) {
    conditions.push('(hh.ten_hh LIKE @keyword OR hh.ma_vach LIKE @keyword)');
    params.keyword = `%${keyword}%`;
  }

  if (ma_khu_vuc !== null && ma_khu_vuc !== undefined && ma_khu_vuc !== '') {
    conditions.push('hh.ma_khu_vuc = @maKhuVuc');
    params.maKhuVuc = Number(ma_khu_vuc);
  }

  if (ma_loai !== null && ma_loai !== undefined && ma_loai !== '') {
    conditions.push('hh.ma_loai = @maLoai');
    params.maLoai = Number(ma_loai);
  }

  const normalizedStockFilter = String(trang_thai_ton || 'TAT_CA').trim().toUpperCase();
  if (normalizedStockFilter === 'SAP_HET') {
    conditions.push('hh.so_luong_ton > 0 AND hh.so_luong_ton <= hh.ton_toi_thieu');
  } else if (normalizedStockFilter === 'HET_HANG') {
    conditions.push('hh.so_luong_ton <= 0');
  } else if (normalizedStockFilter === 'CANH_BAO') {
    conditions.push('hh.so_luong_ton <= hh.ton_toi_thieu');
  } else if (normalizedStockFilter === 'BINH_THUONG') {
    conditions.push('hh.so_luong_ton > hh.ton_toi_thieu');
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;

  const productResult = await query(
    `SELECT
       hh.ma_hh,
       hh.ma_vach,
       hh.ten_hh,
       hh.so_luong_ton,
       hh.ton_toi_thieu,
       hh.trang_thai,
       hh.ma_loai,
       lh.ten_loai,
       lh.co_han_su_dung,
       hh.ma_khu_vuc,
       kv.ten_khu_vuc,
       hh.hinh_anh,
       hh.gia_nhap,
       lo_summary.han_su_dung_gan_nhat,
       lo_summary.so_ngay_con_lai_gan_nhat,
       ISNULL(lo_summary.so_lo_con_hang, 0) AS so_lo_con_hang
     FROM hang_hoa hh
     INNER JOIN loai_hang lh ON lh.ma_loai = hh.ma_loai
     INNER JOIN khu_vuc_kho kv ON kv.ma_khu_vuc = hh.ma_khu_vuc
     OUTER APPLY (
       SELECT
         MIN(CASE WHEN ctpn.han_su_dung IS NOT NULL THEN ctpn.han_su_dung ELSE NULL END) AS han_su_dung_gan_nhat,
         MIN(
           CASE
             WHEN ctpn.han_su_dung IS NOT NULL
             THEN DATEDIFF(DAY, CAST(GETDATE() AS DATE), CAST(ctpn.han_su_dung AS DATE))
             ELSE NULL
           END
         ) AS so_ngay_con_lai_gan_nhat,
         COUNT(*) AS so_lo_con_hang
       FROM chi_tiet_phieu_nhap ctpn
       WHERE ctpn.ma_hh = hh.ma_hh AND ctpn.so_luong_con_lai > 0
     ) lo_summary
     ${whereClause}
     ORDER BY
       CASE
         WHEN hh.so_luong_ton <= 0 THEN 0
         WHEN hh.so_luong_ton <= hh.ton_toi_thieu THEN 1
         ELSE 2
       END ASC,
       hh.so_luong_ton ASC,
       hh.ten_hh ASC`,
    params
  );

  const rows = productResult.recordset;
  if (rows.length === 0) {
    return [];
  }

  const unitsResult = await query(
    `SELECT ma_dv, ten_dv, he_so_quy_doi, gia_ban, la_don_vi_co_so, ma_hh
     FROM don_vi_tinh
     ORDER BY la_don_vi_co_so DESC, he_so_quy_doi ASC, ma_dv ASC`
  );

  const unitsByProduct = new Map();
  for (const unitRow of unitsResult.recordset) {
    const mapped = mapUnitRow(unitRow);
    if (!unitsByProduct.has(mapped.ma_hh)) {
      unitsByProduct.set(mapped.ma_hh, []);
    }
    unitsByProduct.get(mapped.ma_hh).push(mapped);
  }

  return rows.map((row) => {
    const units = unitsByProduct.get(row.ma_hh) || [];
    const baseUnit = units.find((u) => u.la_don_vi_co_so) || units[0] || null;
    const conversionUnits = units.filter((u) => !u.la_don_vi_co_so);
    const soLuongTon = Number(row.so_luong_ton || 0);
    const tonToiThieu = Number(row.ton_toi_thieu || 0);
    const giaNhap = Number(row.gia_nhap || 0);
    const soNgayGanNhat =
      row.so_ngay_con_lai_gan_nhat !== null && row.so_ngay_con_lai_gan_nhat !== undefined
        ? Number(row.so_ngay_con_lai_gan_nhat)
        : null;

    return {
      ma_hh: row.ma_hh,
      ma_vach: row.ma_vach || '',
      ten_hh: row.ten_hh,
      so_luong_ton: soLuongTon,
      ton_toi_thieu: tonToiThieu,
      trang_thai: row.trang_thai,
      trang_thai_ton: resolveStockStatus(soLuongTon, tonToiThieu),
      ma_loai: row.ma_loai,
      ten_loai: row.ten_loai,
      co_han_su_dung: Boolean(row.co_han_su_dung),
      ma_khu_vuc: row.ma_khu_vuc,
      ten_khu_vuc: row.ten_khu_vuc,
      hinh_anh: row.hinh_anh || null,
      gia_nhap: giaNhap,
      gia_tri_ton: soLuongTon * giaNhap,
      don_vi_co_so: baseUnit ? baseUnit.ten_dv : '',
      ma_dv_co_so: baseUnit ? baseUnit.ma_dv : null,
      gia_ban: baseUnit ? baseUnit.gia_ban : 0,
      don_vi_quy_doi: conversionUnits,
      tat_ca_don_vi: units,
      han_su_dung_gan_nhat: row.han_su_dung_gan_nhat || null,
      so_ngay_con_lai_gan_nhat: soNgayGanNhat,
      tinh_trang_hsd_gan_nhat: resolveExpiryStatus(row.han_su_dung_gan_nhat, soNgayGanNhat),
      so_lo_con_hang: Number(row.so_lo_con_hang || 0),
    };
  });
}

/**
 * Danh sách chi tiết theo từng lô hàng còn tồn (so_luong_con_lai > 0) & Cảnh báo HSD (FEFO).
 * Hỗ trợ lọc theo tinh_trang_hsd: TAT_CA | CANH_BAO | DA_HET_HAN | SAP_HET_HAN | CON_HAN | KHONG_HSD
 */
async function getLoHang({
  search = '',
  ma_khu_vuc = null,
  ma_loai = null,
  tinh_trang_hsd = 'TAT_CA',
} = {}) {
  const conditions = ['ctpn.so_luong_con_lai > 0'];
  const params = {};

  const keyword = String(search || '').trim();
  if (keyword) {
    const cleanSearch = keyword.replace(/^#/, '');
    conditions.push(
      `(hh.ten_hh LIKE @keyword
       OR hh.ma_vach LIKE @keyword
       OR ncc.ten_ncc LIKE @keyword
       OR CAST(pn.ma_pn AS NVARCHAR(20)) LIKE @cleanKeyword)`
    );
    params.keyword = `%${keyword}%`;
    params.cleanKeyword = `%${cleanSearch || keyword}%`;
  }

  if (ma_khu_vuc !== null && ma_khu_vuc !== undefined && ma_khu_vuc !== '') {
    conditions.push('hh.ma_khu_vuc = @maKhuVuc');
    params.maKhuVuc = Number(ma_khu_vuc);
  }

  if (ma_loai !== null && ma_loai !== undefined && ma_loai !== '') {
    conditions.push('hh.ma_loai = @maLoai');
    params.maLoai = Number(ma_loai);
  }

  const normalizedExpiryFilter = String(tinh_trang_hsd || 'TAT_CA').trim().toUpperCase();
  if (normalizedExpiryFilter === 'DA_HET_HAN') {
    conditions.push('ctpn.han_su_dung IS NOT NULL AND CAST(ctpn.han_su_dung AS DATE) < CAST(GETDATE() AS DATE)');
  } else if (normalizedExpiryFilter === 'SAP_HET_HAN') {
    conditions.push(
      'ctpn.han_su_dung IS NOT NULL AND DATEDIFF(DAY, CAST(GETDATE() AS DATE), CAST(ctpn.han_su_dung AS DATE)) BETWEEN 0 AND 30'
    );
  } else if (normalizedExpiryFilter === 'CANH_BAO') {
    conditions.push(
      'ctpn.han_su_dung IS NOT NULL AND CAST(ctpn.han_su_dung AS DATE) <= DATEADD(DAY, 30, CAST(GETDATE() AS DATE))'
    );
  } else if (normalizedExpiryFilter === 'CON_HAN') {
    conditions.push(
      'ctpn.han_su_dung IS NOT NULL AND DATEDIFF(DAY, CAST(GETDATE() AS DATE), CAST(ctpn.han_su_dung AS DATE)) > 30'
    );
  } else if (normalizedExpiryFilter === 'KHONG_HSD') {
    conditions.push('ctpn.han_su_dung IS NULL');
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;

  const result = await query(
    `SELECT
       ctpn.ma_ctpn,
       ctpn.ma_pn,
       pn.ngay_nhap,
       pn.ma_ncc,
       ncc.ten_ncc,
       ctpn.ma_hh,
       hh.ma_vach,
       hh.ten_hh,
       hh.hinh_anh,
       hh.gia_nhap AS gia_nhap_sp,
       hh.trang_thai AS trang_thai_hh,
       hh.ma_loai,
       lh.ten_loai,
       lh.co_han_su_dung,
       hh.ma_khu_vuc,
       kv.ten_khu_vuc,
       ctpn.ma_dv,
       dv_nhap.ten_dv AS ten_dv_nhap,
       dv_nhap.he_so_quy_doi AS he_so_nhap,
       dv_co_so.ma_dv AS ma_dv_co_so,
       dv_co_so.ten_dv AS don_vi_co_so,
       ctpn.so_luong AS so_luong_nhap,
       ctpn.so_luong_con_lai,
       ctpn.gia_nhap,
       ctpn.han_su_dung,
       CASE
         WHEN ctpn.han_su_dung IS NOT NULL
         THEN DATEDIFF(DAY, CAST(GETDATE() AS DATE), CAST(ctpn.han_su_dung AS DATE))
         ELSE NULL
       END AS so_ngay_con_lai
     FROM chi_tiet_phieu_nhap ctpn
     INNER JOIN phieu_nhap pn ON pn.ma_pn = ctpn.ma_pn
     LEFT JOIN nha_cung_cap ncc ON ncc.ma_ncc = pn.ma_ncc
     INNER JOIN hang_hoa hh ON hh.ma_hh = ctpn.ma_hh
     INNER JOIN loai_hang lh ON lh.ma_loai = hh.ma_loai
     INNER JOIN khu_vuc_kho kv ON kv.ma_khu_vuc = hh.ma_khu_vuc
     LEFT JOIN don_vi_tinh dv_nhap ON dv_nhap.ma_dv = ctpn.ma_dv
     OUTER APPLY (
       SELECT TOP 1 dv.ma_dv, dv.ten_dv
       FROM don_vi_tinh dv
       WHERE dv.ma_hh = hh.ma_hh AND dv.la_don_vi_co_so = 1
       ORDER BY dv.ma_dv ASC
     ) dv_co_so
     ${whereClause}
     ORDER BY
       CASE WHEN ctpn.han_su_dung IS NULL THEN 1 ELSE 0 END ASC,
       ctpn.han_su_dung ASC,
       pn.ngay_nhap ASC,
       ctpn.ma_ctpn ASC`,
    params
  );

  return result.recordset.map((row) => {
    const soNgayConLai =
      row.so_ngay_con_lai !== null && row.so_ngay_con_lai !== undefined
        ? Number(row.so_ngay_con_lai)
        : null;
    const rawBatchImportPrice = Number(row.gia_nhap || 0);
    const heSoNhap = Number(row.he_so_nhap || 1);
    const giaNhapCoSo =
      rawBatchImportPrice > 0
        ? Math.round(rawBatchImportPrice / (heSoNhap > 0 ? heSoNhap : 1))
        : Math.round(Number(row.gia_nhap_sp || 0));

    return {
      ma_ctpn: row.ma_ctpn,
      ma_pn: row.ma_pn,
      ngay_nhap: row.ngay_nhap,
      ma_ncc: row.ma_ncc || null,
      ten_ncc: row.ten_ncc || 'Không rõ NCC',
      ma_hh: row.ma_hh,
      ma_vach: row.ma_vach || '',
      ten_hh: row.ten_hh,
      hinh_anh: row.hinh_anh || null,
      trang_thai_hh: row.trang_thai_hh,
      ma_loai: row.ma_loai,
      ten_loai: row.ten_loai,
      co_han_su_dung: Boolean(row.co_han_su_dung),
      ma_khu_vuc: row.ma_khu_vuc,
      ten_khu_vuc: row.ten_khu_vuc,
      ma_dv_nhap: row.ma_dv,
      ten_dv_nhap: row.ten_dv_nhap || '',
      he_so_nhap: heSoNhap,
      ma_dv_co_so: row.ma_dv_co_so || null,
      don_vi_co_so: row.don_vi_co_so || row.ten_dv_nhap || '',
      so_luong_nhap: Number(row.so_luong_nhap || 0),
      so_luong_con_lai: Number(row.so_luong_con_lai || 0),
      gia_nhap: rawBatchImportPrice > 0 ? rawBatchImportPrice : Number(row.gia_nhap_sp || 0),
      gia_nhap_co_so: giaNhapCoSo,
      han_su_dung: row.han_su_dung || null,
      so_ngay_con_lai: soNgayConLai,
      tinh_trang_hsd: resolveExpiryStatus(row.han_su_dung, soNgayConLai),
    };
  });
}

/**
 * Cập nhật nhanh mức tồn tối thiểu của một sản phẩm.
 */
async function updateTonToiThieu(maHh, tonToiThieu) {
  const numericId = Number(maHh);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw createAppError('Mã hàng hóa không hợp lệ.', 400);
  }

  const parsedMinStock = Number(tonToiThieu);
  if (!Number.isFinite(parsedMinStock) || parsedMinStock < 0) {
    throw createAppError('Mức tồn tối thiểu phải là số không âm.', 400);
  }

  const existing = await query(
    `SELECT ma_hh, ten_hh, so_luong_ton, ton_toi_thieu
     FROM hang_hoa
     WHERE ma_hh = @maHh`,
    { maHh: numericId }
  );

  if (existing.recordset.length === 0) {
    throw createAppError('Không tìm thấy hàng hóa.', 404);
  }

  await query(
    `UPDATE hang_hoa
     SET ton_toi_thieu = @tonToiThieu
     WHERE ma_hh = @maHh`,
    { maHh: numericId, tonToiThieu: parsedMinStock }
  );

  const updated = await query(
    `SELECT ma_hh, ten_hh, so_luong_ton, ton_toi_thieu
     FROM hang_hoa
     WHERE ma_hh = @maHh`,
    { maHh: numericId }
  );

  const row = updated.recordset[0];
  return {
    ma_hh: row.ma_hh,
    ten_hh: row.ten_hh,
    so_luong_ton: Number(row.so_luong_ton || 0),
    ton_toi_thieu: Number(row.ton_toi_thieu || 0),
    trang_thai_ton: resolveStockStatus(row.so_luong_ton, row.ton_toi_thieu),
  };
}

module.exports = {
  getThongKe,
  getSanPhamTonKho,
  getLoHang,
  updateTonToiThieu,
};
