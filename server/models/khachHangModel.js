const { sql, getPool, query } = require('../config/db');

function createAppError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function normalizeSqlDateTimeString(raw) {
  if (!raw) return null;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${raw.getFullYear()}-${pad(raw.getMonth() + 1)}-${pad(raw.getDate())} ${pad(
      raw.getHours()
    )}:${pad(raw.getMinutes())}:${pad(raw.getSeconds())}`;
  }
  const str = String(raw).trim();
  const match = str.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2}))?/);
  if (!match) return null;
  if (/(Z|[+-]\d{2}:\d{2})$/i.test(str)) {
    const parsed = new Date(str);
    if (!Number.isNaN(parsed.getTime())) {
      const pad = (n) => String(n).padStart(2, '0');
      return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(
        parsed.getDate()
      )} ${pad(parsed.getHours())}:${pad(parsed.getMinutes())}:${pad(parsed.getSeconds())}`;
    }
  }
  return `${match[1]} ${match[2]}:${match[3] || '00'}`;
}

function buildNguonNoLabel(row) {
  if (row.ma_hd) {
    const ghiChu = String(row.ghi_chu || '');
    if (/phiếu xuất/i.test(ghiChu)) {
      return `Phiếu xuất #${row.ma_hd}`;
    }
    return `Hóa đơn #${row.ma_hd}`;
  }
  return `Khoản nợ #${row.ma_cn}`;
}

/**
 * Phân bổ các dòng trả nợ (loai = 'TRA') vào từng khoản nợ (loai = 'NO'):
 * 1) Ưu tiên ghép đúng ma_hd trước (theo thứ tự thời gian cũ -> mới).
 * 2) Các khoản trả không gắn ma_hd (hoặc phần dư) phân bổ FIFO vào các khoản nợ còn lại cũ nhất.
 */
function computeDebtAllocations(congNoRows = []) {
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
        nguon_no: buildNguonNoLabel(row),
        ngay_phat_sinh: row.ngay_ghi,
        so_tien_no_ban_dau: soTien,
        so_tien_da_tra: 0,
        so_tien_con_no: soTien,
        trang_thai: soTien > 0 ? 'CON_NO' : 'DA_TRA_DU',
        ghi_chu: row.ghi_chu || '',
        lich_su_tra: [],
      });
    } else if (row.loai === 'TRA') {
      payments.push({
        ma_cn: Number(row.ma_cn),
        ma_hd: row.ma_hd ? Number(row.ma_hd) : null,
        so_tien_tra: soTien,
        ngay_tra: row.ngay_ghi,
        ghi_chu: row.ghi_chu || '',
      });
    }
  }

  const unlinkedPayments = [];

  // Pass 1: ghép theo ma_hd
  for (const p of payments) {
    let remaining = p.so_tien_tra;
    if (p.ma_hd) {
      for (const d of debts) {
        if (remaining <= 0) break;
        if (d.ma_hd === p.ma_hd && d.so_tien_con_no > 0) {
          const applied = Math.min(remaining, d.so_tien_con_no);
          d.so_tien_da_tra += applied;
          d.so_tien_con_no = Math.max(0, d.so_tien_con_no - applied);
          d.trang_thai = d.so_tien_con_no > 0 ? 'CON_NO' : 'DA_TRA_DU';
          d.lich_su_tra.push({
            ma_cn: p.ma_cn,
            ma_hd: p.ma_hd,
            so_tien_tra: applied,
            ngay_tra: p.ngay_tra,
            ghi_chu: p.ghi_chu,
          });
          remaining -= applied;
        }
      }
    }
    if (remaining > 0) {
      unlinkedPayments.push({ ...p, remaining });
    }
  }

  // Pass 2: phân bổ FIFO từ khoản nợ cũ nhất
  for (const p of unlinkedPayments) {
    let remaining = p.remaining;
    for (const d of debts) {
      if (remaining <= 0) break;
      if (d.so_tien_con_no > 0) {
        const applied = Math.min(remaining, d.so_tien_con_no);
        d.so_tien_da_tra += applied;
        d.so_tien_con_no = Math.max(0, d.so_tien_con_no - applied);
        d.trang_thai = d.so_tien_con_no > 0 ? 'CON_NO' : 'DA_TRA_DU';
        d.lich_su_tra.push({
          ma_cn: p.ma_cn,
          ma_hd: p.ma_hd,
          so_tien_tra: applied,
          ngay_tra: p.ngay_tra,
          ghi_chu: p.ghi_chu,
        });
        remaining -= applied;
      }
    }
  }

  const tongNoBanDau = debts.reduce((acc, d) => acc + d.so_tien_no_ban_dau, 0);
  const tongDaTra = payments.reduce((acc, p) => acc + p.so_tien_tra, 0);
  const tongNo = Math.max(0, tongNoBanDau - tongDaTra);

  // Lịch sử trả nợ toàn bộ (mới nhất lên đầu)
  const lichSuTraNo = [...payments].sort((a, b) => {
    const tA = new Date(a.ngay_tra).getTime() || 0;
    const tB = new Date(b.ngay_tra).getTime() || 0;
    if (tB !== tA) return tB - tA;
    return b.ma_cn - a.ma_cn;
  });

  // Map công nợ theo ma_hd để gắn vào lịch sử mua hàng
  const debtByMaHd = new Map();
  for (const d of debts) {
    if (!d.ma_hd) continue;
    const prev = debtByMaHd.get(d.ma_hd) || {
      so_tien_no_ban_dau: 0,
      so_tien_da_tra: 0,
      so_tien_con_no: 0,
    };
    prev.so_tien_no_ban_dau += d.so_tien_no_ban_dau;
    prev.so_tien_da_tra += d.so_tien_da_tra;
    prev.so_tien_con_no += d.so_tien_con_no;
    debtByMaHd.set(d.ma_hd, prev);
  }

  return {
    khoan_no: debts,
    lich_su_tra_no: lichSuTraNo,
    debtByMaHd,
    tong_no_ban_dau: tongNoBanDau,
    tong_da_tra: tongDaTra,
    tong_no: tongNo,
  };
}

/**
 * Lấy danh sách khách hàng & tổng hợp công nợ toàn cửa hàng.
 * Hỗ trợ tìm kiếm theo tên, SĐT, địa chỉ; lọc trạng thái nợ: TAT_CA | DANG_NO | KHONG_NO.
 */
async function getAll({ search = '', trang_thai_no = 'TAT_CA' } = {}) {
  const conditions = [];
  const params = {};

  const keyword = String(search || '').trim();
  if (keyword) {
    const cleanSearch = keyword.replace(/^#/, '');
    const idCondition = cleanSearch
      ? `(CAST(kh.ma_kh AS NVARCHAR(20)) LIKE @cleanKeyword OR CONCAT(N'#', CAST(kh.ma_kh AS NVARCHAR(20))) LIKE @keyword)`
      : `CONCAT(N'#', CAST(kh.ma_kh AS NVARCHAR(20))) LIKE @keyword`;

    conditions.push(
      `(${idCondition}
       OR kh.ten_kh LIKE @keyword
       OR ISNULL(kh.so_dien_thoai, '') LIKE @keyword
       OR ISNULL(kh.dia_chi, '') LIKE @keyword)`
    );
    params.keyword = `%${keyword}%`;
    if (cleanSearch) {
      params.cleanKeyword = `%${cleanSearch}%`;
    }
  }

  const filterDebt = String(trang_thai_no || 'TAT_CA').trim().toUpperCase();
  const netDebtExpr = `(CASE WHEN ISNULL(cn.tong_no_raw, 0) > 0 THEN ISNULL(cn.tong_no_raw, 0) ELSE 0 END)`;

  if (filterDebt === 'DANG_NO') {
    conditions.push(`${netDebtExpr} > 0`);
  } else if (filterDebt === 'KHONG_NO') {
    conditions.push(`${netDebtExpr} = 0`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [listRes, summaryRes] = await Promise.all([
    query(
      `SELECT
         kh.ma_kh,
         kh.ten_kh,
         kh.so_dien_thoai,
         kh.dia_chi,
         ISNULL(hd_agg.so_hoa_don, 0) AS so_hoa_don,
         ISNULL(hd_agg.tong_mua_hd, 0) AS tong_mua_hd,
         ISNULL(px_agg.so_phieu_xuat, 0) AS so_phieu_xuat,
         ISNULL(px_agg.tong_mua_px, 0) AS tong_mua_px,
         (ISNULL(hd_agg.so_hoa_don, 0) + ISNULL(px_agg.so_phieu_xuat, 0)) AS so_giao_dich,
         (ISNULL(hd_agg.tong_mua_hd, 0) + ISNULL(px_agg.tong_mua_px, 0)) AS tong_tien_da_mua,
         ISNULL(cn.tong_no_ban_dau, 0) AS tong_no_ban_dau,
         ISNULL(cn.tong_da_tra, 0) AS tong_da_tra,
         ${netDebtExpr} AS tong_no,
         CASE
           WHEN hd_agg.lan_mua_hd IS NOT NULL AND px_agg.lan_mua_px IS NOT NULL THEN
             CASE WHEN hd_agg.lan_mua_hd >= px_agg.lan_mua_px THEN hd_agg.lan_mua_hd ELSE px_agg.lan_mua_px END
           ELSE COALESCE(hd_agg.lan_mua_hd, px_agg.lan_mua_px)
         END AS lan_mua_gan_nhat
       FROM khach_hang kh
       OUTER APPLY (
         SELECT
           COUNT(*) AS so_hoa_don,
           ISNULL(SUM(tong_tien), 0) AS tong_mua_hd,
           MAX(ngay_lap) AS lan_mua_hd
         FROM hoa_don
         WHERE ma_kh = kh.ma_kh
       ) hd_agg
       OUTER APPLY (
         SELECT
           COUNT(*) AS so_phieu_xuat,
           ISNULL(SUM(tong_tien), 0) AS tong_mua_px,
           MAX(ngay_xuat) AS lan_mua_px
         FROM phieu_xuat
         WHERE ma_kh = kh.ma_kh
       ) px_agg
       OUTER APPLY (
         SELECT
           ISNULL(SUM(CASE WHEN loai = 'NO' THEN so_tien ELSE 0 END), 0) AS tong_no_ban_dau,
           ISNULL(SUM(CASE WHEN loai = 'TRA' THEN so_tien ELSE 0 END), 0) AS tong_da_tra,
           ISNULL(SUM(CASE WHEN loai = 'NO' THEN so_tien WHEN loai = 'TRA' THEN -so_tien ELSE 0 END), 0) AS tong_no_raw
         FROM cong_no
         WHERE ma_kh = kh.ma_kh
       ) cn
       ${whereClause}
       ORDER BY
         CASE WHEN ${netDebtExpr} > 0 THEN 0 ELSE 1 END ASC,
         ${netDebtExpr} DESC,
         kh.ten_kh ASC`,
      params
    ),
    query(
      `SELECT
         COUNT(*) AS tong_khach_hang,
         SUM(CASE WHEN ISNULL(cn.tong_no_raw, 0) > 0 THEN 1 ELSE 0 END) AS so_khach_dang_no,
         ISNULL(SUM(CASE WHEN ISNULL(cn.tong_no_raw, 0) > 0 THEN cn.tong_no_raw ELSE 0 END), 0) AS tong_du_no_phai_thu
       FROM khach_hang kh
       OUTER APPLY (
         SELECT
           ISNULL(SUM(CASE WHEN loai = 'NO' THEN so_tien WHEN loai = 'TRA' THEN -so_tien ELSE 0 END), 0) AS tong_no_raw
         FROM cong_no
         WHERE ma_kh = kh.ma_kh
       ) cn`
    ),
  ]);

  const items = listRes.recordset.map((row) => ({
    ma_kh: row.ma_kh,
    ten_kh: row.ten_kh,
    so_dien_thoai: row.so_dien_thoai || '',
    dia_chi: row.dia_chi || '',
    so_hoa_don: Number(row.so_hoa_don || 0),
    so_phieu_xuat: Number(row.so_phieu_xuat || 0),
    so_giao_dich: Number(row.so_giao_dich || 0),
    tong_tien_da_mua: Number(row.tong_tien_da_mua || 0),
    tong_no_ban_dau: Number(row.tong_no_ban_dau || 0),
    tong_da_tra: Number(row.tong_da_tra || 0),
    tong_no: Math.max(0, Number(row.tong_no || 0)),
    lan_mua_gan_nhat: row.lan_mua_gan_nhat || null,
  }));

  const sRow = summaryRes.recordset[0] || {};
  const summary = {
    tong_khach_hang: Number(sRow.tong_khach_hang || 0),
    so_khach_dang_no: Number(sRow.so_khach_dang_no || 0),
    tong_du_no_phai_thu: Math.max(0, Number(sRow.tong_du_no_phai_thu || 0)),
  };

  return { items, summary };
}

/**
 * Xem chi tiết 1 khách hàng, lịch sử mua hàng (cả Hóa đơn bán lẻ & Phiếu xuất bán sỉ),
 * danh sách các khoản công nợ và lịch sử các lần trả nợ.
 */
async function getById(maKh) {
  const khRes = await query(
    `SELECT ma_kh, ten_kh, so_dien_thoai, dia_chi
     FROM khach_hang
     WHERE ma_kh = @maKh`,
    { maKh }
  );
  const kh = khRes.recordset[0];
  if (!kh) return null;

  const [hdRes, pxRes, cnRes] = await Promise.all([
    query(
      `SELECT
         hd.ma_hd,
         hd.ngay_lap,
         hd.tong_tien,
         hd.tien_khach_dua,
         hd.tien_thua,
         nd.ho_ten AS nguoi_lap
       FROM hoa_don hd
       LEFT JOIN nguoi_dung nd ON nd.ma_nd = hd.ma_nd
       WHERE hd.ma_kh = @maKh
       ORDER BY hd.ngay_lap DESC, hd.ma_hd DESC`,
      { maKh }
    ),
    query(
      `SELECT
         px.ma_px,
         px.ngay_xuat,
         px.loai_xuat,
         px.tong_tien,
         px.ghi_chu,
         nd.ho_ten AS nguoi_lap
       FROM phieu_xuat px
       LEFT JOIN nguoi_dung nd ON nd.ma_nd = px.ma_nd
       WHERE px.ma_kh = @maKh
       ORDER BY px.ngay_xuat DESC, px.ma_px DESC`,
      { maKh }
    ),
    query(
      `SELECT ma_cn, loai, so_tien, ngay_ghi, ghi_chu, ma_kh, ma_hd
       FROM cong_no
       WHERE ma_kh = @maKh
       ORDER BY ngay_ghi ASC, ma_cn ASC`,
      { maKh }
    ),
  ]);

  const debtSummary = computeDebtAllocations(cnRes.recordset);

  const hdIds = hdRes.recordset.map((r) => Number(r.ma_hd));
  const pxIds = pxRes.recordset.map((r) => Number(r.ma_px));

  const [cthdRes, ctpxRes] = await Promise.all([
    hdIds.length > 0
      ? query(
          `SELECT
             ct.ma_cthd,
             ct.ma_hd,
             ct.ma_hh,
             hh.ten_hh,
             hh.ma_vach,
             ct.ma_dv,
             dv.ten_dv,
             dv.he_so_quy_doi,
             ct.so_luong,
             ct.don_gia,
             ct.thanh_tien
           FROM chi_tiet_hoa_don ct
           INNER JOIN hang_hoa hh ON hh.ma_hh = ct.ma_hh
           INNER JOIN don_vi_tinh dv ON dv.ma_dv = ct.ma_dv
           WHERE ct.ma_hd IN (${hdIds.join(',')})
           ORDER BY ct.ma_hd DESC, ct.ma_cthd ASC`
        )
      : Promise.resolve({ recordset: [] }),
    pxIds.length > 0
      ? query(
          `SELECT
             ct.ma_ctpx,
             ct.ma_px,
             ct.ma_hh,
             hh.ten_hh,
             hh.ma_vach,
             ct.ma_dv,
             dv.ten_dv,
             dv.he_so_quy_doi,
             ct.so_luong,
             ct.don_gia,
             ct.thanh_tien
           FROM chi_tiet_phieu_xuat ct
           INNER JOIN hang_hoa hh ON hh.ma_hh = ct.ma_hh
           INNER JOIN don_vi_tinh dv ON dv.ma_dv = ct.ma_dv
           WHERE ct.ma_px IN (${pxIds.join(',')})
           ORDER BY ct.ma_px DESC, ct.ma_ctpx ASC`
        )
      : Promise.resolve({ recordset: [] }),
  ]);

  const hdDetailsMap = new Map();
  for (const r of cthdRes.recordset) {
    if (!hdDetailsMap.has(r.ma_hd)) hdDetailsMap.set(r.ma_hd, []);
    hdDetailsMap.get(r.ma_hd).push({
      ma_chi_tiet: r.ma_cthd,
      ma_hh: r.ma_hh,
      ten_hh: r.ten_hh,
      ma_vach: r.ma_vach || '',
      ma_dv: r.ma_dv,
      ten_dv: r.ten_dv,
      he_so_quy_doi: Number(r.he_so_quy_doi || 1),
      so_luong: Number(r.so_luong || 0),
      don_gia: Number(r.don_gia || 0),
      thanh_tien: Number(r.thanh_tien || 0),
    });
  }

  const pxDetailsMap = new Map();
  for (const r of ctpxRes.recordset) {
    if (!pxDetailsMap.has(r.ma_px)) pxDetailsMap.set(r.ma_px, []);
    pxDetailsMap.get(r.ma_px).push({
      ma_chi_tiet: r.ma_ctpx,
      ma_hh: r.ma_hh,
      ten_hh: r.ten_hh,
      ma_vach: r.ma_vach || '',
      ma_dv: r.ma_dv,
      ten_dv: r.ten_dv,
      he_so_quy_doi: Number(r.he_so_quy_doi || 1),
      so_luong: Number(r.so_luong || 0),
      don_gia: Number(r.don_gia || 0),
      thanh_tien: Number(r.thanh_tien || 0),
    });
  }

  const lichSuMuaHang = [];

  for (const hd of hdRes.recordset) {
    const tongTien = Number(hd.tong_tien || 0);
    const tienKhachDua = Number(hd.tien_khach_dua || 0);
    const debtInfo = debtSummary.debtByMaHd.get(Number(hd.ma_hd));
    const soTienNoBanDau = debtInfo
      ? debtInfo.so_tien_no_ban_dau
      : Math.max(0, tongTien - tienKhachDua);
    const soTienDaTraNo = debtInfo ? debtInfo.so_tien_da_tra : 0;
    const soTienConNo = debtInfo ? debtInfo.so_tien_con_no : Math.max(0, tongTien - tienKhachDua);

    lichSuMuaHang.push({
      loai_giao_dich: 'HOA_DON',
      ma_phieu: hd.ma_hd,
      ma_hien_thi: `HĐ #${hd.ma_hd}`,
      ngay_mua: hd.ngay_lap,
      tong_tien: tongTien,
      tien_khach_dua: tienKhachDua,
      tien_thua: Number(hd.tien_thua || 0),
      so_tien_no_ban_dau: soTienNoBanDau,
      so_tien_da_tra_no: soTienDaTraNo,
      so_tien_no: soTienConNo,
      ghi_chu: '',
      nguoi_lap: hd.nguoi_lap || 'Chủ cửa hàng',
      chi_tiet: hdDetailsMap.get(hd.ma_hd) || [],
    });
  }

  for (const px of pxRes.recordset) {
    const tongTien = Number(px.tong_tien || 0);
    lichSuMuaHang.push({
      loai_giao_dich: 'PHIEU_XUAT',
      loai_xuat: px.loai_xuat,
      ma_phieu: px.ma_px,
      ma_hien_thi: `PX #${px.ma_px}`,
      ngay_mua: px.ngay_xuat,
      tong_tien: tongTien,
      tien_khach_dua: tongTien,
      tien_thua: 0,
      so_tien_no_ban_dau: 0,
      so_tien_da_tra_no: 0,
      so_tien_no: 0,
      ghi_chu: px.ghi_chu || '',
      nguoi_lap: px.nguoi_lap || 'Chủ cửa hàng',
      chi_tiet: pxDetailsMap.get(px.ma_px) || [],
    });
  }

  lichSuMuaHang.sort((a, b) => {
    const tA = new Date(a.ngay_mua).getTime() || 0;
    const tB = new Date(b.ngay_mua).getTime() || 0;
    if (tB !== tA) return tB - tA;
    return Number(b.ma_phieu) - Number(a.ma_phieu);
  });

  const tongTienDaMua = lichSuMuaHang.reduce((acc, g) => acc + g.tong_tien, 0);

  // Sắp xếp danh sách khoản nợ: khoản còn nợ lên trước, sau đó mới nhất trước
  const khoanNoOrdered = [...debtSummary.khoan_no].sort((a, b) => {
    if (a.so_tien_con_no > 0 && b.so_tien_con_no === 0) return -1;
    if (a.so_tien_con_no === 0 && b.so_tien_con_no > 0) return 1;
    const tA = new Date(a.ngay_phat_sinh).getTime() || 0;
    const tB = new Date(b.ngay_phat_sinh).getTime() || 0;
    if (tB !== tA) return tB - tA;
    return b.ma_cn - a.ma_cn;
  });

  return {
    khach_hang: {
      ma_kh: kh.ma_kh,
      ten_kh: kh.ten_kh,
      so_dien_thoai: kh.so_dien_thoai || '',
      dia_chi: kh.dia_chi || '',
      so_hoa_don: hdRes.recordset.length,
      so_phieu_xuat: pxRes.recordset.length,
      so_giao_dich: lichSuMuaHang.length,
      tong_tien_da_mua: tongTienDaMua,
      tong_no_ban_dau: debtSummary.tong_no_ban_dau,
      tong_da_tra: debtSummary.tong_da_tra,
      tong_no: debtSummary.tong_no,
    },
    lich_su_mua_hang: lichSuMuaHang,
    khoan_no: khoanNoOrdered,
    lich_su_tra_no: debtSummary.lich_su_tra_no,
  };
}

/**
 * Cập nhật thông tin khách hàng (ten_kh, so_dien_thoai, dia_chi).
 */
async function update(maKh, { ten_kh, so_dien_thoai = '', dia_chi = '' }) {
  const cleanTen = String(ten_kh || '').trim();
  const cleanSdt = String(so_dien_thoai || '').trim();
  const cleanDiaChi = String(dia_chi || '').trim();

  if (!cleanTen) {
    throw createAppError('Tên khách hàng không được để trống.', 400);
  }
  if (cleanTen.length > 100) {
    throw createAppError('Tên khách hàng không được vượt quá 100 ký tự.', 400);
  }
  if (cleanSdt) {
    if (cleanSdt.length > 15) {
      throw createAppError('Số điện thoại không được vượt quá 15 ký tự.', 400);
    }
    if (!/^[0-9+\-\s().]{7,15}$/.test(cleanSdt)) {
      throw createAppError('Số điện thoại không đúng định dạng.', 400);
    }
  }
  if (cleanDiaChi.length > 255) {
    throw createAppError('Địa chỉ không được vượt quá 255 ký tự.', 400);
  }

  const checkRes = await query('SELECT ma_kh FROM khach_hang WHERE ma_kh = @maKh', { maKh });
  if (checkRes.recordset.length === 0) {
    throw createAppError('Không tìm thấy khách hàng cần cập nhật.', 404);
  }

  const updRes = await query(
    `UPDATE khach_hang
     SET ten_kh = @tenKh,
         so_dien_thoai = @sdt,
         dia_chi = @diaChi
     OUTPUT INSERTED.ma_kh, INSERTED.ten_kh, INSERTED.so_dien_thoai, INSERTED.dia_chi
     WHERE ma_kh = @maKh`,
    {
      maKh,
      tenKh: cleanTen,
      sdt: cleanSdt || null,
      diaChi: cleanDiaChi || null,
    }
  );

  const row = updRes.recordset[0];
  return {
    ma_kh: row.ma_kh,
    ten_kh: row.ten_kh,
    so_dien_thoai: row.so_dien_thoai || '',
    dia_chi: row.dia_chi || '',
  };
}

/**
 * Ghi nhận thanh toán / trả nợ cho khách hàng — dùng SQL Transaction đảm bảo toàn vẹn dữ liệu.
 * - Nếu truyền ma_cn: trừ đúng khoản nợ đó (kiểm tra không vượt quá số tiền còn nợ của khoản đó).
 * - Nếu không truyền ma_cn: tự động phân bổ trừ dần theo FIFO từ khoản nợ cũ nhất.
 * - Lưu bản ghi trả nợ (loai = 'TRA') vào bảng cong_no kèm ngay_tra thực tế & ghi_chu.
 */
async function traNo(maKh, { ma_cn = null, so_tien_tra, ngay_tra = null, ghi_chu = '' }) {
  const soTienTra = Number(so_tien_tra);
  if (!Number.isFinite(soTienTra) || soTienTra <= 0) {
    throw createAppError('Số tiền trả nợ phải lớn hơn 0.', 400);
  }

  const targetMaCn =
    ma_cn !== undefined && ma_cn !== null && ma_cn !== '' ? Number(ma_cn) : null;
  if (targetMaCn !== null && (!Number.isInteger(targetMaCn) || targetMaCn <= 0)) {
    throw createAppError('Mã khoản công nợ không hợp lệ.', 400);
  }

  const cleanGhiChu = String(ghi_chu || '').trim();
  const ngayTraStr = normalizeSqlDateTimeString(ngay_tra);
  const ngayExpr = ngayTraStr ? 'CONVERT(DATETIME, @ngayTra, 120)' : 'GETDATE()';

  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();

  try {
    // 1. Kiểm tra khách hàng tồn tại
    const khReq = new sql.Request(transaction);
    khReq.input('maKh', maKh);
    const khRes = await khReq.query(
      'SELECT ma_kh, ten_kh, so_dien_thoai, dia_chi FROM khach_hang WHERE ma_kh = @maKh'
    );
    const kh = khRes.recordset[0];
    if (!kh) {
      throw createAppError('Không tìm thấy khách hàng.', 404);
    }

    // 2. Khóa & lấy toàn bộ công nợ hiện tại của khách trong Transaction
    const cnReq = new sql.Request(transaction);
    cnReq.input('maKh', maKh);
    const cnRes = await cnReq.query(
      `SELECT ma_cn, loai, so_tien, ngay_ghi, ghi_chu, ma_kh, ma_hd
       FROM cong_no WITH (UPDLOCK, HOLDLOCK)
       WHERE ma_kh = @maKh
       ORDER BY ngay_ghi ASC, ma_cn ASC`
    );

    const debtState = computeDebtAllocations(cnRes.recordset);
    const tongNoTruoc = debtState.tong_no;

    if (tongNoTruoc <= 0) {
      throw createAppError(`Khách hàng "${kh.ten_kh}" hiện không có công nợ cần thu.`, 400);
    }

    const allocations = [];

    if (targetMaCn !== null) {
      const targetDebt = debtState.khoan_no.find((d) => d.ma_cn === targetMaCn);
      if (!targetDebt) {
        throw createAppError('Không tìm thấy khoản nợ được chọn của khách hàng này.', 404);
      }
      if (targetDebt.so_tien_con_no <= 0) {
        throw createAppError('Khoản nợ này đã được thanh toán đủ trước đó.', 400);
      }
      if (soTienTra > targetDebt.so_tien_con_no) {
        throw createAppError(
          `Số tiền trả (${soTienTra.toLocaleString('vi-VN')} đ) vượt quá số tiền còn nợ của ${targetDebt.nguon_no} (${targetDebt.so_tien_con_no.toLocaleString('vi-VN')} đ).`,
          400
        );
      }

      allocations.push({
        ma_cn_no: targetDebt.ma_cn,
        ma_hd: targetDebt.ma_hd,
        nguon_no: targetDebt.nguon_no,
        so_tien_tra: soTienTra,
        con_no_sau: targetDebt.so_tien_con_no - soTienTra,
      });
    } else {
      if (soTienTra > tongNoTruoc) {
        throw createAppError(
          `Số tiền trả (${soTienTra.toLocaleString('vi-VN')} đ) vượt quá tổng nợ hiện tại của khách hàng (${tongNoTruoc.toLocaleString('vi-VN')} đ).`,
          400
        );
      }

      let remainingToPay = soTienTra;
      for (const debt of debtState.khoan_no) {
        if (remainingToPay <= 0) break;
        if (debt.so_tien_con_no <= 0) continue;

        const slice = Math.min(remainingToPay, debt.so_tien_con_no);
        allocations.push({
          ma_cn_no: debt.ma_cn,
          ma_hd: debt.ma_hd,
          nguon_no: debt.nguon_no,
          so_tien_tra: slice,
          con_no_sau: debt.so_tien_con_no - slice,
        });
        remainingToPay -= slice;
      }
    }

    // 3. Lưu từng bản ghi thanh toán (loai = 'TRA') vào cong_no
    const createdPaymentIds = [];
    for (const alloc of allocations) {
      const baseLabel = alloc.ma_hd
        ? `Thu nợ ${alloc.nguon_no}`
        : `Thu nợ khoản #${alloc.ma_cn_no}`;
      const note = cleanGhiChu ? `${baseLabel} — ${cleanGhiChu}` : baseLabel;

      const insReq = new sql.Request(transaction);
      if (ngayTraStr) {
        insReq.input('ngayTra', sql.VarChar(25), ngayTraStr);
      }
      insReq.input('loai', 'TRA');
      insReq.input('soTien', alloc.so_tien_tra);
      insReq.input('ghiChu', note.slice(0, 255));
      insReq.input('maKh', maKh);
      insReq.input('maHd', alloc.ma_hd || null);

      const insRes = await insReq.query(
        `INSERT INTO cong_no (loai, so_tien, ngay_ghi, ghi_chu, ma_kh, ma_hd)
         OUTPUT INSERTED.ma_cn, INSERTED.ngay_ghi
         VALUES (@loai, @soTien, ${ngayExpr}, @ghiChu, @maKh, @maHd)`
      );

      createdPaymentIds.push({
        ma_cn_tra: insRes.recordset[0].ma_cn,
        ngay_tra: insRes.recordset[0].ngay_ghi,
        ...alloc,
      });
    }

    await transaction.commit();

    const updatedDetail = await getById(maKh);

    return {
      payment: {
        ma_kh: maKh,
        ten_kh: kh.ten_kh,
        so_tien_tra: soTienTra,
        ngay_tra: createdPaymentIds[0]?.ngay_tra || ngayTraStr,
        ghi_chu: cleanGhiChu,
        tong_no_truoc: tongNoTruoc,
        tong_no_sau: updatedDetail.khach_hang.tong_no,
        allocations: createdPaymentIds,
      },
      detail: updatedDetail,
    };
  } catch (error) {
    await transaction.rollback().catch(() => {});
    throw error;
  }
}

module.exports = {
  getAll,
  getById,
  update,
  traNo,
};
