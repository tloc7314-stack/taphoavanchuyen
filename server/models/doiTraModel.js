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

/**
 * Chuẩn hóa loại đổi trả từ cả tên API lẫn giá trị CHECK constraint trong SQL Server:
 * - TRA_HANG / TRA_HOAN_TIEN -> TRA_HOAN_TIEN
 * - DOI_HANG / DOI_SAN_PHAM  -> DOI_SAN_PHAM
 */
function normalizeLoaiDoiTra(raw) {
  const val = String(raw || '').trim().toUpperCase();
  if (val === 'TRA_HANG' || val === 'TRA_HOAN_TIEN') return 'TRA_HOAN_TIEN';
  if (val === 'DOI_HANG' || val === 'DOI_SAN_PHAM') return 'DOI_SAN_PHAM';
  return null;
}

/**
 * Lấy danh mục sản phẩm đang bán & đơn vị tính phục vụ chọn hàng đổi mới.
 */
async function getReferenceData() {
  const [hhRes, dvRes, lhRes] = await Promise.all([
    query(
      `SELECT
         hh.ma_hh,
         hh.ma_vach,
         hh.ten_hh,
         hh.so_luong_ton,
         hh.ton_toi_thieu,
         hh.ma_loai,
         lh.ten_loai,
         hh.ma_khu_vuc,
         kv.ten_khu_vuc,
         hh.hinh_anh
       FROM hang_hoa hh
       INNER JOIN loai_hang lh ON lh.ma_loai = hh.ma_loai
       LEFT JOIN khu_vuc_kho kv ON kv.ma_khu_vuc = hh.ma_khu_vuc
       WHERE hh.trang_thai = 'DANG_BAN'
       ORDER BY hh.ten_hh ASC`
    ),
    query(
      `SELECT ma_dv, ten_dv, he_so_quy_doi, gia_ban, la_don_vi_co_so, ma_hh
       FROM don_vi_tinh
       ORDER BY ma_hh ASC, la_don_vi_co_so DESC, he_so_quy_doi ASC, ma_dv ASC`
    ),
    query(`SELECT ma_loai, ten_loai FROM loai_hang ORDER BY ten_loai ASC`),
  ]);

  return {
    products: hhRes.recordset.map((hh) => ({
      ma_hh: hh.ma_hh,
      ma_vach: hh.ma_vach || '',
      ten_hh: hh.ten_hh,
      so_luong_ton: Number(hh.so_luong_ton || 0),
      ton_toi_thieu: Number(hh.ton_toi_thieu || 0),
      ma_loai: hh.ma_loai,
      ten_loai: hh.ten_loai || '',
      ma_khu_vuc: hh.ma_khu_vuc,
      ten_khu_vuc: hh.ten_khu_vuc || '',
      hinh_anh: hh.hinh_anh || '',
    })),
    units: dvRes.recordset.map((u) => ({
      ma_dv: u.ma_dv,
      ten_dv: u.ten_dv,
      he_so_quy_doi: Number(u.he_so_quy_doi || 1),
      gia_ban: Number(u.gia_ban || 0),
      la_don_vi_co_so: Boolean(u.la_don_vi_co_so),
      ma_hh: u.ma_hh,
    })),
    categories: lhRes.recordset,
  };
}

/**
 * Tra cứu hóa đơn gốc để đổi trả theo:
 * - Mã hóa đơn (#id hoặc id)
 * - Tên khách hàng
 * - Số điện thoại khách hàng
 * Trả về thông tin hóa đơn kèm chi tiết mặt hàng đã mua & số lượng còn có thể đổi trả.
 */
async function traCuuHoaDon(search = '') {
  const keyword = String(search || '').trim();
  const params = {};
  let whereClause = '';

  if (keyword) {
    const cleanSearch = keyword.replace(/^#/, '').trim();
    const numericId = /^\d+$/.test(cleanSearch) ? Number(cleanSearch) : null;

    const idCondition = numericId
      ? `(hd.ma_hd = @numericId OR CAST(hd.ma_hd AS NVARCHAR(20)) LIKE @cleanKeyword)`
      : `(CAST(hd.ma_hd AS NVARCHAR(20)) LIKE @cleanKeyword OR CONCAT(N'#', CAST(hd.ma_hd AS NVARCHAR(20))) LIKE @keyword)`;

    whereClause = `WHERE (${idCondition}
      OR kh.ten_kh LIKE @keyword
      OR kh.so_dien_thoai LIKE @keyword)`;

    params.keyword = `%${keyword}%`;
    params.cleanKeyword = `%${cleanSearch || keyword}%`;
    if (numericId) {
      params.numericId = numericId;
    }
  }

  const headerRes = await query(
    `SELECT TOP 20
       hd.ma_hd,
       hd.ngay_lap,
       hd.tong_tien,
       hd.tien_khach_dua,
       hd.tien_thua,
       hd.ma_kh,
       kh.ten_kh,
       kh.so_dien_thoai AS sdt_kh,
       kh.dia_chi AS dia_chi_kh,
       hd.ma_nd,
       nd.ho_ten AS nguoi_lap,
       ISNULL(hd_debt.no_con_lai_hd, 0) AS so_tien_no_hoa_don,
       ISNULL(kh_debt.tong_no_khach, 0) AS tong_no_khach,
       ISNULL(ret_cnt.so_phieu_doi_tra, 0) AS so_phieu_doi_tra
     FROM hoa_don hd
     LEFT JOIN khach_hang kh ON kh.ma_kh = hd.ma_kh
     LEFT JOIN nguoi_dung nd ON nd.ma_nd = hd.ma_nd
     OUTER APPLY (
       SELECT SUM(CASE WHEN loai = 'NO' THEN so_tien WHEN loai = 'TRA' THEN -so_tien ELSE 0 END) AS no_con_lai_hd
       FROM cong_no
       WHERE ma_hd = hd.ma_hd
     ) hd_debt
     OUTER APPLY (
       SELECT SUM(CASE WHEN loai = 'NO' THEN so_tien WHEN loai = 'TRA' THEN -so_tien ELSE 0 END) AS tong_no_khach
       FROM cong_no
       WHERE ma_kh = hd.ma_kh
     ) kh_debt
     OUTER APPLY (
       SELECT COUNT(*) AS so_phieu_doi_tra
       FROM phieu_doi_tra
       WHERE ma_hd = hd.ma_hd
     ) ret_cnt
     ${whereClause}
     ORDER BY hd.ngay_lap DESC, hd.ma_hd DESC`,
    params
  );

  const invoices = headerRes.recordset;
  if (invoices.length === 0) return [];

  const invoiceIds = invoices.map((r) => Number(r.ma_hd));
  const idList = invoiceIds.join(',');

  // Lấy chi tiết mặt hàng đã mua + tổng số lượng đã đổi/trả trước đó (quy về đơn vị cơ sở) theo từng (ma_hd, ma_hh)
  const [detailsRes, returnedRes] = await Promise.all([
    query(
      `SELECT
         ct.ma_cthd,
         ct.ma_hd,
         ct.ma_hh,
         hh.ten_hh,
         hh.ma_vach,
         hh.hinh_anh,
         hh.trang_thai,
         ct.ma_dv,
         dv.ten_dv,
         dv.he_so_quy_doi,
         ct.so_luong,
         ct.don_gia,
         ct.thanh_tien,
         ct.ma_ctpn,
         kv.ten_khu_vuc
       FROM chi_tiet_hoa_don ct
       INNER JOIN hang_hoa hh ON hh.ma_hh = ct.ma_hh
       INNER JOIN don_vi_tinh dv ON dv.ma_dv = ct.ma_dv
       LEFT JOIN khu_vuc_kho kv ON kv.ma_khu_vuc = hh.ma_khu_vuc
       WHERE ct.ma_hd IN (${idList})
       ORDER BY ct.ma_hd DESC, ct.ma_cthd ASC`
    ),
    query(
      `SELECT
         pdt.ma_hd,
         pdt.ma_hh_tra AS ma_hh,
         SUM(pdt.so_luong_tra * ISNULL(dv.he_so_quy_doi, 1)) AS da_tra_co_so
       FROM phieu_doi_tra pdt
       LEFT JOIN don_vi_tinh dv ON dv.ma_dv = pdt.ma_dv_tra
       WHERE pdt.ma_hd IN (${idList})
       GROUP BY pdt.ma_hd, pdt.ma_hh_tra`
    ),
  ]);

  // Map tổng đã trả cơ sở theo `${ma_hd}_${ma_hh}`
  const returnedBaseMap = new Map();
  for (const r of returnedRes.recordset) {
    returnedBaseMap.set(`${r.ma_hd}_${r.ma_hh}`, Number(r.da_tra_co_so || 0));
  }

  // Nhóm chi tiết theo ma_hd và phân bổ phần đã trả theo từng dòng
  const remainingPoolMap = new Map(returnedBaseMap);
  const detailsByHd = new Map();

  for (const row of detailsRes.recordset) {
    const key = `${row.ma_hd}_${row.ma_hh}`;
    const heSo = Number(row.he_so_quy_doi || 1);
    const soLuongMua = Number(row.so_luong || 0);
    const purchasedBase = soLuongMua * heSo;

    const daTraPool = remainingPoolMap.get(key) || 0;
    const allocatedReturnedBase = Math.min(purchasedBase, daTraPool);
    remainingPoolMap.set(key, Math.max(0, daTraPool - allocatedReturnedBase));

    const conLaiBase = Math.max(0, purchasedBase - allocatedReturnedBase);
    const soLuongDaTra = Number((allocatedReturnedBase / heSo).toFixed(2));
    const soLuongConCoTheTra = Number((conLaiBase / heSo).toFixed(2));

    const item = {
      ma_cthd: row.ma_cthd,
      ma_hh: row.ma_hh,
      ten_hh: row.ten_hh,
      ma_vach: row.ma_vach || '',
      hinh_anh: row.hinh_anh || '',
      trang_thai_hh: row.trang_thai,
      ma_dv: row.ma_dv,
      ten_dv: row.ten_dv,
      he_so_quy_doi: heSo,
      so_luong: soLuongMua,
      so_luong_da_mua: soLuongMua,
      so_luong_da_tra: soLuongDaTra,
      so_luong_con_co_the_tra: soLuongConCoTheTra,
      so_luong_con_co_the_tra_co_so: conLaiBase,
      don_gia: Number(row.don_gia || 0),
      thanh_tien: Number(row.thanh_tien || 0),
      ma_ctpn: row.ma_ctpn,
      ten_khu_vuc: row.ten_khu_vuc || '',
    };

    if (!detailsByHd.has(row.ma_hd)) detailsByHd.set(row.ma_hd, []);
    detailsByHd.get(row.ma_hd).push(item);
  }

  return invoices.map((hd) => {
    const chiTiet = detailsByHd.get(hd.ma_hd) || [];
    const noHd = Math.max(0, Number(hd.so_tien_no_hoa_don || 0));
    const tongNoKhach = Math.max(0, Number(hd.tong_no_khach || 0));
    return {
      ma_hd: hd.ma_hd,
      ngay_lap: hd.ngay_lap,
      tong_tien: Number(hd.tong_tien || 0),
      tien_khach_dua: Number(hd.tien_khach_dua || 0),
      tien_thua: Number(hd.tien_thua || 0),
      so_tien_no_hoa_don: noHd,
      tong_no_khach: tongNoKhach,
      ma_kh: hd.ma_kh || null,
      ten_kh: hd.ten_kh || null,
      sdt_kh: hd.sdt_kh || null,
      dia_chi_kh: hd.dia_chi_kh || null,
      ma_nd: hd.ma_nd,
      nguoi_lap: hd.nguoi_lap || 'Chủ cửa hàng',
      so_phieu_doi_tra: Number(hd.so_phieu_doi_tra || 0),
      co_the_doi_tra: chiTiet.some((c) => c.so_luong_con_co_the_tra > 0),
      chi_tiet: chiTiet,
    };
  });
}

/**
 * Trừ tồn kho theo chuẩn FEFO → FIFO trong SQL Transaction khi xuất sản phẩm đổi mới.
 */
async function deductStockFEFO(transaction, maHh, soLuongCoSo, tenHh) {
  const loReq = new sql.Request(transaction);
  loReq.input('maHh', maHh);
  const loRes = await loReq.query(
    `SELECT ma_ctpn, so_luong_con_lai, han_su_dung
     FROM chi_tiet_phieu_nhap
     WHERE ma_hh = @maHh AND so_luong_con_lai > 0
     ORDER BY
       CASE WHEN han_su_dung IS NULL THEN 1 ELSE 0 END ASC,
       han_su_dung ASC,
       ma_ctpn ASC`
  );

  const lots = loRes.recordset;
  if (!lots || lots.length === 0) {
    throw createAppError(`Sản phẩm đổi "${tenHh}" không còn lô tồn kho khả dụng.`, 400);
  }

  let canTru = soLuongCoSo;
  for (const lot of lots) {
    if (canTru <= 0) break;
    const conLai = Number(lot.so_luong_con_lai);
    const tru = Math.min(canTru, conLai);

    const updReq = new sql.Request(transaction);
    updReq.input('soLuongTru', tru);
    updReq.input('maCtpn', lot.ma_ctpn);
    await updReq.query(
      `UPDATE chi_tiet_phieu_nhap
       SET so_luong_con_lai = so_luong_con_lai - @soLuongTru
       WHERE ma_ctpn = @maCtpn`
    );

    canTru -= tru;
  }

  if (canTru > 0) {
    throw createAppError(
      `Sản phẩm đổi "${tenHh}" không đủ tồn kho trong các lô (còn thiếu ${canTru} đơn vị cơ sở).`,
      400
    );
  }
}

/**
 * Hoàn lại tồn kho vào hang_hoa.so_luong_ton và lô nhập gần nhất trong chi_tiet_phieu_nhap.
 */
async function restoreStockOnReturn(transaction, maHh, soLuongCoSo) {
  const updHhReq = new sql.Request(transaction);
  updHhReq.input('soLuongCoSo', soLuongCoSo);
  updHhReq.input('maHh', maHh);
  await updHhReq.query(
    `UPDATE hang_hoa
     SET so_luong_ton = so_luong_ton + @soLuongCoSo
     WHERE ma_hh = @maHh`
  );

  const lotReq = new sql.Request(transaction);
  lotReq.input('maHh', maHh);
  const lotRes = await lotReq.query(
    `SELECT TOP 1 ma_ctpn
     FROM chi_tiet_phieu_nhap
     WHERE ma_hh = @maHh
     ORDER BY ma_ctpn DESC`
  );

  if (lotRes.recordset.length > 0) {
    const latestMaCtpn = lotRes.recordset[0].ma_ctpn;
    const updLotReq = new sql.Request(transaction);
    updLotReq.input('soLuongCoSo', soLuongCoSo);
    updLotReq.input('maCtpn', latestMaCtpn);
    await updLotReq.query(
      `UPDATE chi_tiet_phieu_nhap
       SET so_luong_con_lai = so_luong_con_lai + @soLuongCoSo
       WHERE ma_ctpn = @maCtpn`
    );
  }
}

/**
 * Chuẩn hóa danh sách dòng hàng trả & hàng đổi từ payload.
 */
function parseReturnPayloadLines(body) {
  let rawTra = Array.isArray(body.items_tra)
    ? body.items_tra
    : Array.isArray(body.chi_tiet_tra)
    ? body.chi_tiet_tra
    : [];

  if (rawTra.length === 0 && body.ma_hh_tra) {
    rawTra = [
      {
        ma_hh: body.ma_hh_tra,
        ma_dv: body.ma_dv_tra,
        so_luong_tra: body.so_luong_tra,
      },
    ];
  }

  let rawDoi = Array.isArray(body.items_doi)
    ? body.items_doi
    : Array.isArray(body.chi_tiet_doi)
    ? body.chi_tiet_doi
    : [];

  if (rawDoi.length === 0 && body.ma_hh_doi) {
    rawDoi = [
      {
        ma_hh: body.ma_hh_doi,
        ma_dv: body.ma_dv_doi,
        so_luong_doi: body.so_luong_doi,
        don_gia: body.don_gia_doi,
      },
    ];
  }

  return { rawTra, rawDoi };
}

/**
 * Lập phiếu Đổi / Trả hàng hóa — SQL Transaction đảm bảo toàn vẹn dữ liệu.
 */
async function create(payload) {
  const {
    ma_nd,
    ma_hd,
    loai_doi_tra,
    loai,
    ly_do,
    ngay_doi_tra = null,
    tru_cong_no = true,
  } = payload || {};

  const maHd = Number(ma_hd);
  if (!Number.isInteger(maHd) || maHd <= 0) {
    throw createAppError('Vui lòng chọn hóa đơn gốc hợp lệ.', 400);
  }

  const loaiNormalized = normalizeLoaiDoiTra(loai_doi_tra || loai);
  if (!loaiNormalized) {
    throw createAppError(
      'Loại đổi trả không hợp lệ (chỉ chấp nhận TRA_HOAN_TIEN / TRA_HANG hoặc DOI_SAN_PHAM / DOI_HANG).',
      400
    );
  }

  const cleanLyDo = String(ly_do || '').trim();
  if (!cleanLyDo) {
    throw createAppError('Vui lòng nhập lý do đổi / trả hàng.', 400);
  }

  const { rawTra, rawDoi } = parseReturnPayloadLines(payload || {});
  if (rawTra.length === 0) {
    throw createAppError('Vui lòng chọn ít nhất 1 sản phẩm khách trả từ hóa đơn.', 400);
  }
  if (loaiNormalized === 'DOI_SAN_PHAM' && rawDoi.length === 0) {
    throw createAppError('Vui lòng chọn ít nhất 1 sản phẩm mới khách lấy thay thế.', 400);
  }

  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();

  try {
    // 1. Kiểm tra hóa đơn gốc tồn tại
    const hdReq = new sql.Request(transaction);
    hdReq.input('maHd', maHd);
    const hdRes = await hdReq.query(
      `SELECT hd.ma_hd, hd.ma_kh, hd.tong_tien, kh.ten_kh
       FROM hoa_don hd
       LEFT JOIN khach_hang kh ON kh.ma_kh = hd.ma_kh
       WHERE hd.ma_hd = @maHd`
    );
    const hoaDon = hdRes.recordset[0];
    if (!hoaDon) {
      throw createAppError(`Không tìm thấy hóa đơn gốc #${maHd}.`, 404);
    }

    // 2. Lấy chi tiết hóa đơn gốc & số lượng đã trả trước đó theo sản phẩm
    const ctReq = new sql.Request(transaction);
    ctReq.input('maHd', maHd);
    const ctRes = await ctReq.query(
      `SELECT
         ct.ma_cthd,
         ct.ma_hh,
         hh.ten_hh,
         ct.ma_dv,
         dv.ten_dv,
         dv.he_so_quy_doi,
         ct.so_luong,
         ct.don_gia
       FROM chi_tiet_hoa_don ct
       INNER JOIN hang_hoa hh ON hh.ma_hh = ct.ma_hh
       INNER JOIN don_vi_tinh dv ON dv.ma_dv = ct.ma_dv
       WHERE ct.ma_hd = @maHd`
    );

    const prevReq = new sql.Request(transaction);
    prevReq.input('maHd', maHd);
    const prevRes = await prevReq.query(
      `SELECT
         pdt.ma_hh_tra AS ma_hh,
         ISNULL(SUM(pdt.so_luong_tra * ISNULL(dv.he_so_quy_doi, 1)), 0) AS da_tra_co_so
       FROM phieu_doi_tra pdt
       LEFT JOIN don_vi_tinh dv ON dv.ma_dv = pdt.ma_dv_tra
       WHERE pdt.ma_hd = @maHd
       GROUP BY pdt.ma_hh_tra`
    );

    // Tổng đã mua (đơn vị cơ sở) & tổng tiền đã mua (tính bình quân đơn giá cơ sở) theo ma_hh
    const purchasedByProduct = new Map();
    for (const row of ctRes.recordset) {
      const maHh = Number(row.ma_hh);
      const heSo = Number(row.he_so_quy_doi || 1);
      const sl = Number(row.so_luong || 0);
      const donGia = Number(row.don_gia || 0);
      const baseQty = sl * heSo;
      const lineTotal = sl * donGia;

      if (!purchasedByProduct.has(maHh)) {
        purchasedByProduct.set(maHh, {
          ma_hh: maHh,
          ten_hh: row.ten_hh,
          purchasedBase: 0,
          purchasedAmount: 0,
          lines: [],
        });
      }
      const entry = purchasedByProduct.get(maHh);
      entry.purchasedBase += baseQty;
      entry.purchasedAmount += lineTotal;
      entry.lines.push({
        ma_cthd: row.ma_cthd,
        ma_dv: row.ma_dv,
        ten_dv: row.ten_dv,
        he_so_quy_doi: heSo,
        don_gia: donGia,
      });
    }

    const prevReturnedMap = new Map();
    for (const r of prevRes.recordset) {
      prevReturnedMap.set(Number(r.ma_hh), Number(r.da_tra_co_so || 0));
    }

    // 3. Validate từng dòng hàng trả & kiểm tra không vượt quá số lượng còn có thể trả
    const requestedBaseByProduct = new Map();
    const preparedTra = [];
    let tongTienHangTra = 0;

    for (let i = 0; i < rawTra.length; i += 1) {
      const row = rawTra[i];
      const maHh = Number(row.ma_hh ?? row.ma_hh_tra);
      const soLuongTra = Number(row.so_luong_tra ?? row.so_luong);

      if (!Number.isInteger(maHh) || maHh <= 0) {
        throw createAppError(`Hàng trả dòng ${i + 1}: Thiếu mã hàng hóa.`, 400);
      }
      if (!Number.isFinite(soLuongTra) || soLuongTra <= 0) {
        throw createAppError(`Hàng trả dòng ${i + 1}: Số lượng trả phải lớn hơn 0.`, 400);
      }

      const purchased = purchasedByProduct.get(maHh);
      if (!purchased) {
        throw createAppError(
          `Sản phẩm (ma_hh=${maHh}) không có trong hóa đơn #${maHd}.`,
          400
        );
      }

      const requestedMaDv = row.ma_dv ?? row.ma_dv_tra;
      const maDvTra = requestedMaDv ? Number(requestedMaDv) : purchased.lines[0].ma_dv;

      const dvReq = new sql.Request(transaction);
      dvReq.input('maDv', maDvTra);
      dvReq.input('maHh', maHh);
      const dvRes = await dvReq.query(
        `SELECT ma_dv, ten_dv, he_so_quy_doi
         FROM don_vi_tinh
         WHERE ma_dv = @maDv AND ma_hh = @maHh`
      );
      const unitTra = dvRes.recordset[0];
      if (!unitTra) {
        throw createAppError(
          `Đơn vị tính trả không hợp lệ cho sản phẩm "${purchased.ten_hh}".`,
          400
        );
      }

      const heSoTra = Number(unitTra.he_so_quy_doi || 1);
      const soLuongCoSoTra = soLuongTra * heSoTra;

      const daTraTruoc = prevReturnedMap.get(maHh) || 0;
      const dangYeuCauThem = (requestedBaseByProduct.get(maHh) || 0) + soLuongCoSoTra;
      const conCoTheTraBase = Math.max(0, purchased.purchasedBase - daTraTruoc);

      if (dangYeuCauThem > conCoTheTraBase + 1e-6) {
        throw createAppError(
          `Sản phẩm "${purchased.ten_hh}" vượt quá số lượng có thể trả (còn lại ${Number(
            (conCoTheTraBase / heSoTra).toFixed(2)
          )} ${unitTra.ten_dv}).`,
          400
        );
      }
      requestedBaseByProduct.set(maHh, dangYeuCauThem);

      // Xác định đơn giá mua theo đơn vị tính trả
      const exactLine = purchased.lines.find((l) => l.ma_dv === maDvTra);
      const donGiaMua = exactLine
        ? exactLine.don_gia
        : Math.round((purchased.purchasedAmount / purchased.purchasedBase) * heSoTra);

      const thanhTienTra = Math.round(soLuongTra * donGiaMua);
      tongTienHangTra += thanhTienTra;

      preparedTra.push({
        ma_hh: maHh,
        ten_hh: purchased.ten_hh,
        ma_dv: maDvTra,
        ten_dv: unitTra.ten_dv,
        he_so_quy_doi: heSoTra,
        so_luong_tra: soLuongTra,
        so_luong_co_so: soLuongCoSoTra,
        don_gia: donGiaMua,
        thanh_tien: thanhTienTra,
      });
    }

    // 4. Hoàn lại tồn kho & lô nhập gần nhất cho các sản phẩm khách trả
    for (const itemTra of preparedTra) {
      await restoreStockOnReturn(transaction, itemTra.ma_hh, itemTra.so_luong_co_so);
    }

    // 5. Nếu DOI_SAN_PHAM: kiểm tra & trừ tồn kho FEFO -> FIFO cho hàng đổi mới
    const preparedDoi = [];
    let tongTienHangMoi = 0;

    if (loaiNormalized === 'DOI_SAN_PHAM') {
      for (let i = 0; i < rawDoi.length; i += 1) {
        const row = rawDoi[i];
        const maHhDoi = Number(row.ma_hh ?? row.ma_hh_doi);
        const maDvDoi = Number(row.ma_dv ?? row.ma_dv_doi);
        const soLuongDoi = Number(row.so_luong_doi ?? row.so_luong);

        if (!Number.isInteger(maHhDoi) || maHhDoi <= 0 || !Number.isInteger(maDvDoi) || maDvDoi <= 0) {
          throw createAppError(`Hàng đổi mới dòng ${i + 1}: Thiếu sản phẩm hoặc đơn vị tính.`, 400);
        }
        if (!Number.isFinite(soLuongDoi) || soLuongDoi <= 0) {
          throw createAppError(`Hàng đổi mới dòng ${i + 1}: Số lượng đổi phải lớn hơn 0.`, 400);
        }

        const hhReq = new sql.Request(transaction);
        hhReq.input('maHh', maHhDoi);
        const hhRes = await hhReq.query(
          `SELECT ma_hh, ten_hh, so_luong_ton, trang_thai
           FROM hang_hoa
           WHERE ma_hh = @maHh`
        );
        const prodDoi = hhRes.recordset[0];
        if (!prodDoi) {
          throw createAppError(`Sản phẩm đổi (ma_hh=${maHhDoi}) không tồn tại.`, 404);
        }
        if (prodDoi.trang_thai !== 'DANG_BAN') {
          throw createAppError(`Sản phẩm đổi "${prodDoi.ten_hh}" hiện đang ngừng bán.`, 400);
        }

        const dvReq = new sql.Request(transaction);
        dvReq.input('maDv', maDvDoi);
        dvReq.input('maHh', maHhDoi);
        const dvRes = await dvReq.query(
          `SELECT ma_dv, ten_dv, he_so_quy_doi, gia_ban
           FROM don_vi_tinh
           WHERE ma_dv = @maDv AND ma_hh = @maHh`
        );
        const unitDoi = dvRes.recordset[0];
        if (!unitDoi) {
          throw createAppError(
            `Đơn vị tính không hợp lệ cho sản phẩm đổi "${prodDoi.ten_hh}".`,
            400
          );
        }

        const heSoDoi = Number(unitDoi.he_so_quy_doi || 1);
        const soLuongCoSoDoi = soLuongDoi * heSoDoi;
        const tonHienTai = Number(prodDoi.so_luong_ton || 0);

        if (tonHienTai < soLuongCoSoDoi) {
          throw createAppError(
            `Sản phẩm đổi "${prodDoi.ten_hh}" không đủ tồn kho (tồn hiện tại: ${tonHienTai} đv cơ sở, cần: ${soLuongCoSoDoi}).`,
            400
          );
        }

        const donGiaDoi =
          row.don_gia !== undefined && row.don_gia !== null && row.don_gia !== ''
            ? Number(row.don_gia)
            : Number(unitDoi.gia_ban || 0);

        if (!Number.isFinite(donGiaDoi) || donGiaDoi < 0) {
          throw createAppError(`Đơn giá sản phẩm đổi "${prodDoi.ten_hh}" không hợp lệ.`, 400);
        }

        await deductStockFEFO(transaction, maHhDoi, soLuongCoSoDoi, prodDoi.ten_hh);

        const updHhReq = new sql.Request(transaction);
        updHhReq.input('soLuongCoSo', soLuongCoSoDoi);
        updHhReq.input('maHh', maHhDoi);
        await updHhReq.query(
          `UPDATE hang_hoa
           SET so_luong_ton = so_luong_ton - @soLuongCoSo
           WHERE ma_hh = @maHh`
        );

        const thanhTienDoi = Math.round(soLuongDoi * donGiaDoi);
        tongTienHangMoi += thanhTienDoi;

        preparedDoi.push({
          ma_hh: maHhDoi,
          ten_hh: prodDoi.ten_hh,
          ma_dv: maDvDoi,
          ten_dv: unitDoi.ten_dv,
          he_so_quy_doi: heSoDoi,
          so_luong_doi: soLuongDoi,
          so_luong_co_so: soLuongCoSoDoi,
          don_gia: donGiaDoi,
          thanh_tien: thanhTienDoi,
        });
      }
    }

    // 6. Tính chênh lệch tài chính: chenh_lech = tong_tien_hang_moi - tong_tien_hang_tra
    const chenhLechTong = tongTienHangMoi - tongTienHangTra;
    const tienKhachTraThem = chenhLechTong > 0 ? chenhLechTong : 0;
    const tienHoanLai = chenhLechTong < 0 ? Math.abs(chenhLechTong) : 0;

    // 7. Ghi vào bảng phieu_doi_tra
    const ngayStr = normalizeSqlDateTimeString(ngay_doi_tra);
    const ngayExpr = ngayStr ? 'CONVERT(DATETIME, @ngayDoiTra, 120)' : 'GETDATE()';
    const rowCount = Math.max(preparedTra.length, preparedDoi.length);
    const createdIds = [];

    for (let idx = 0; idx < rowCount; idx += 1) {
      const traItem = idx < preparedTra.length ? preparedTra[idx] : preparedTra[0];
      const soLuongTraRow = idx < preparedTra.length ? traItem.so_luong_tra : 0;
      const tienTraRow = idx < preparedTra.length ? traItem.thanh_tien : 0;

      const doiItem = idx < preparedDoi.length ? preparedDoi[idx] : null;
      const soLuongDoiRow = doiItem ? doiItem.so_luong_doi : null;
      const tienDoiRow = doiItem ? doiItem.thanh_tien : 0;

      const lineChenhLech = tienDoiRow - tienTraRow;

      const insReq = new sql.Request(transaction);
      if (ngayStr) {
        insReq.input('ngayDoiTra', sql.VarChar(25), ngayStr);
      }
      insReq.input('loaiDoiTra', loaiNormalized);
      insReq.input('soLuongTra', soLuongTraRow);
      insReq.input('soLuongDoi', soLuongDoiRow);
      insReq.input('tienChenhLech', lineChenhLech);
      insReq.input('lyDo', cleanLyDo.slice(0, 255));
      insReq.input('maHd', maHd);
      insReq.input('maHhTra', traItem.ma_hh);
      insReq.input('maDvTra', traItem.ma_dv);
      insReq.input('maHhDoi', doiItem ? doiItem.ma_hh : null);
      insReq.input('maDvDoi', doiItem ? doiItem.ma_dv : null);
      insReq.input('maNd', ma_nd);

      const insRes = await insReq.query(
        `INSERT INTO phieu_doi_tra (
           ngay_doi_tra, loai_doi_tra, so_luong_tra, so_luong_doi,
           tien_chenh_lech, ly_do, ma_hd, ma_hh_tra, ma_dv_tra, ma_hh_doi, ma_dv_doi, ma_nd
         )
         OUTPUT INSERTED.ma_dt
         VALUES (
           ${ngayExpr}, @loaiDoiTra, @soLuongTra, @soLuongDoi,
           @tienChenhLech, @lyDo, @maHd, @maHhTra, @maDvTra, @maHhDoi, @maDvDoi, @maNd
         )`
      );
      createdIds.push(insRes.recordset[0].ma_dt);
    }

    const primaryMaDt = createdIds[0];

    // 8. Nếu cửa hàng cần hoàn tiền và hóa đơn gốc đang còn công nợ -> hỗ trợ trừ bớt công nợ
    let soTienTruNo = 0;
    let tienHoanTienMat = tienHoanLai;

    if (tienHoanLai > 0 && hoaDon.ma_kh && tru_cong_no !== false) {
      const debtReq = new sql.Request(transaction);
      debtReq.input('maHd', maHd);
      const debtRes = await debtReq.query(
        `SELECT ISNULL(SUM(CASE WHEN loai = 'NO' THEN so_tien WHEN loai = 'TRA' THEN -so_tien ELSE 0 END), 0) AS no_con_lai
         FROM cong_no
         WHERE ma_hd = @maHd`
      );
      const noConLaiHd = Math.max(0, Number(debtRes.recordset[0]?.no_con_lai || 0));

      if (noConLaiHd > 0) {
        soTienTruNo = Math.min(noConLaiHd, tienHoanLai);
        tienHoanTienMat = Math.max(0, tienHoanLai - soTienTruNo);

        const cnReq = new sql.Request(transaction);
        if (ngayStr) {
          cnReq.input('ngayDoiTra', sql.VarChar(25), ngayStr);
        }
        cnReq.input('loai', 'TRA');
        cnReq.input('soTien', soTienTruNo);
        cnReq.input(
          'ghiChu',
          `Trừ công nợ do đổi/trả hàng HĐ #${maHd} (Phiếu ĐT #${primaryMaDt})`.slice(0, 255)
        );
        cnReq.input('maKh', hoaDon.ma_kh);
        cnReq.input('maHd', maHd);

        await cnReq.query(
          `INSERT INTO cong_no (loai, so_tien, ngay_ghi, ghi_chu, ma_kh, ma_hd)
           VALUES (@loai, @soTien, ${ngayExpr}, @ghiChu, @maKh, @maHd)`
        );
      }
    }

    await transaction.commit();

    const detail = await getById(primaryMaDt);
    return {
      ...detail,
      created_ids: createdIds,
      tong_tien_hang_tra: tongTienHangTra,
      tong_tien_hang_moi: tongTienHangMoi,
      tien_chenh_lech_tong: chenhLechTong,
      tien_hoan_lai: tienHoanLai,
      tien_khach_tra_them: tienKhachTraThem,
      so_tien_tru_no: soTienTruNo,
      tien_hoan_tien_mat: tienHoanTienMat,
    };
  } catch (error) {
    await transaction.rollback().catch(() => {});
    throw error;
  }
}

/**
 * Danh sách & Lịch sử phiếu Đổi / Trả hàng hóa.
 */
async function getAll({ search = '', loai = '', loai_doi_tra = '', tu_ngay = '', den_ngay = '' } = {}) {
  const conditions = [];
  const params = {};

  const keyword = String(search || '').trim();
  if (keyword) {
    const cleanSearch = keyword.replace(/^#/, '').trim();
    const numericId = /^\d+$/.test(cleanSearch) ? Number(cleanSearch) : null;

    const idExpr = numericId
      ? `(pdt.ma_dt = @numericId OR pdt.ma_hd = @numericId OR CAST(pdt.ma_dt AS NVARCHAR(20)) LIKE @cleanKeyword OR CAST(pdt.ma_hd AS NVARCHAR(20)) LIKE @cleanKeyword)`
      : `(CAST(pdt.ma_dt AS NVARCHAR(20)) LIKE @cleanKeyword OR CAST(pdt.ma_hd AS NVARCHAR(20)) LIKE @cleanKeyword)`;

    conditions.push(
      `(${idExpr}
       OR kh.ten_kh LIKE @keyword
       OR kh.so_dien_thoai LIKE @keyword
       OR hh_tra.ten_hh LIKE @keyword
       OR hh_doi.ten_hh LIKE @keyword
       OR pdt.ly_do LIKE @keyword)`
    );
    params.keyword = `%${keyword}%`;
    params.cleanKeyword = `%${cleanSearch || keyword}%`;
    if (numericId) {
      params.numericId = numericId;
    }
  }

  const loaiFilter = normalizeLoaiDoiTra(loai_doi_tra || loai);
  if (loaiFilter) {
    conditions.push('pdt.loai_doi_tra = @loaiDoiTra');
    params.loaiDoiTra = loaiFilter;
  }

  if (tu_ngay) {
    conditions.push('CAST(pdt.ngay_doi_tra AS DATE) >= @tuNgay');
    params.tuNgay = tu_ngay;
  }

  if (den_ngay) {
    conditions.push('CAST(pdt.ngay_doi_tra AS DATE) <= @denNgay');
    params.denNgay = den_ngay;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const res = await query(
    `SELECT
       pdt.ma_dt,
       pdt.ngay_doi_tra,
       pdt.loai_doi_tra,
       pdt.so_luong_tra,
       pdt.so_luong_doi,
       pdt.tien_chenh_lech,
       pdt.ly_do,
       pdt.ma_hd,
       hd.ngay_lap AS ngay_lap_hd,
       hd.ma_kh,
       kh.ten_kh,
       kh.so_dien_thoai AS sdt_kh,
       pdt.ma_hh_tra,
       hh_tra.ten_hh AS ten_hh_tra,
       pdt.ma_dv_tra,
       dv_tra.ten_dv AS ten_dv_tra,
       pdt.ma_hh_doi,
       hh_doi.ten_hh AS ten_hh_doi,
       pdt.ma_dv_doi,
       dv_doi.ten_dv AS ten_dv_doi,
       dv_doi.gia_ban AS don_gia_doi,
       pdt.ma_nd,
       nd.ho_ten AS nguoi_lap,
       orig_price.don_gia_mua
     FROM phieu_doi_tra pdt
     INNER JOIN hoa_don hd ON hd.ma_hd = pdt.ma_hd
     LEFT JOIN khach_hang kh ON kh.ma_kh = hd.ma_kh
     LEFT JOIN nguoi_dung nd ON nd.ma_nd = pdt.ma_nd
     INNER JOIN hang_hoa hh_tra ON hh_tra.ma_hh = pdt.ma_hh_tra
     INNER JOIN don_vi_tinh dv_tra ON dv_tra.ma_dv = pdt.ma_dv_tra
     LEFT JOIN hang_hoa hh_doi ON hh_doi.ma_hh = pdt.ma_hh_doi
     LEFT JOIN don_vi_tinh dv_doi ON dv_doi.ma_dv = pdt.ma_dv_doi
     OUTER APPLY (
       SELECT TOP 1
         CASE
           WHEN cthd.ma_dv = pdt.ma_dv_tra THEN cthd.don_gia
           ELSE ROUND(cthd.don_gia / NULLIF(dv_orig.he_so_quy_doi, 0) * ISNULL(dv_tra.he_so_quy_doi, 1), 0)
         END AS don_gia_mua
       FROM chi_tiet_hoa_don cthd
       INNER JOIN don_vi_tinh dv_orig ON dv_orig.ma_dv = cthd.ma_dv
       WHERE cthd.ma_hd = pdt.ma_hd AND cthd.ma_hh = pdt.ma_hh_tra
       ORDER BY CASE WHEN cthd.ma_dv = pdt.ma_dv_tra THEN 0 ELSE 1 END ASC
     ) orig_price
     ${whereClause}
     ORDER BY pdt.ngay_doi_tra DESC, pdt.ma_dt DESC`,
    params
  );

  return res.recordset.map((row) => {
    const chenhLech = Number(row.tien_chenh_lech || 0);
    const soLuongTra = Number(row.so_luong_tra || 0);
    const soLuongDoi = row.so_luong_doi !== null ? Number(row.so_luong_doi) : null;
    const donGiaMua = Number(row.don_gia_mua || 0);
    const donGiaDoi = row.don_gia_doi !== null ? Number(row.don_gia_doi) : null;
    return {
      ma_dt: row.ma_dt,
      ngay_doi_tra: row.ngay_doi_tra,
      loai_doi_tra: row.loai_doi_tra,
      so_luong_tra: soLuongTra,
      so_luong_doi: soLuongDoi,
      tien_chenh_lech: chenhLech,
      tien_hoan_lai: chenhLech < 0 ? Math.abs(chenhLech) : 0,
      tien_khach_tra_them: chenhLech > 0 ? chenhLech : 0,
      ly_do: row.ly_do || '',
      ma_hd: row.ma_hd,
      ngay_lap_hd: row.ngay_lap_hd,
      ma_kh: row.ma_kh || null,
      ten_kh: row.ten_kh || null,
      sdt_kh: row.sdt_kh || null,
      ma_hh_tra: row.ma_hh_tra,
      ten_hh_tra: row.ten_hh_tra,
      ma_dv_tra: row.ma_dv_tra,
      ten_dv_tra: row.ten_dv_tra,
      don_gia_tra: donGiaMua,
      ma_hh_doi: row.ma_hh_doi || null,
      ten_hh_doi: row.ten_hh_doi || null,
      ma_dv_doi: row.ma_dv_doi || null,
      ten_dv_doi: row.ten_dv_doi || null,
      don_gia_doi: donGiaDoi,
      ma_nd: row.ma_nd,
      nguoi_lap: row.nguoi_lap || 'Chủ cửa hàng',
    };
  });
}

/**
 * Xem chi tiết 1 phiếu Đổi / Trả hàng hóa theo ma_dt.
 */
async function getById(maDt) {
  const res = await query(
    `SELECT
       pdt.ma_dt,
       pdt.ngay_doi_tra,
       pdt.loai_doi_tra,
       pdt.so_luong_tra,
       pdt.so_luong_doi,
       pdt.tien_chenh_lech,
       pdt.ly_do,
       pdt.ma_hd,
       hd.ngay_lap AS ngay_lap_hd,
       hd.tong_tien AS tong_tien_hd,
       hd.tien_khach_dua AS tien_khach_dua_hd,
       hd.ma_kh,
       kh.ten_kh,
       kh.so_dien_thoai AS sdt_kh,
       kh.dia_chi AS dia_chi_kh,
       pdt.ma_hh_tra,
       hh_tra.ten_hh AS ten_hh_tra,
       hh_tra.ma_vach AS ma_vach_tra,
       pdt.ma_dv_tra,
       dv_tra.ten_dv AS ten_dv_tra,
       dv_tra.he_so_quy_doi AS he_so_tra,
       pdt.ma_hh_doi,
       hh_doi.ten_hh AS ten_hh_doi,
       hh_doi.ma_vach AS ma_vach_doi,
       pdt.ma_dv_doi,
       dv_doi.ten_dv AS ten_dv_doi,
       dv_doi.he_so_quy_doi AS he_so_doi,
       dv_doi.gia_ban AS don_gia_doi,
       pdt.ma_nd,
       nd.ho_ten AS nguoi_lap,
       orig_price.don_gia_mua
     FROM phieu_doi_tra pdt
     INNER JOIN hoa_don hd ON hd.ma_hd = pdt.ma_hd
     LEFT JOIN khach_hang kh ON kh.ma_kh = hd.ma_kh
     LEFT JOIN nguoi_dung nd ON nd.ma_nd = pdt.ma_nd
     INNER JOIN hang_hoa hh_tra ON hh_tra.ma_hh = pdt.ma_hh_tra
     INNER JOIN don_vi_tinh dv_tra ON dv_tra.ma_dv = pdt.ma_dv_tra
     LEFT JOIN hang_hoa hh_doi ON hh_doi.ma_hh = pdt.ma_hh_doi
     LEFT JOIN don_vi_tinh dv_doi ON dv_doi.ma_dv = pdt.ma_dv_doi
     OUTER APPLY (
       SELECT TOP 1
         CASE
           WHEN cthd.ma_dv = pdt.ma_dv_tra THEN cthd.don_gia
           ELSE ROUND(cthd.don_gia / NULLIF(dv_orig.he_so_quy_doi, 0) * ISNULL(dv_tra.he_so_quy_doi, 1), 0)
         END AS don_gia_mua
       FROM chi_tiet_hoa_don cthd
       INNER JOIN don_vi_tinh dv_orig ON dv_orig.ma_dv = cthd.ma_dv
       WHERE cthd.ma_hd = pdt.ma_hd AND cthd.ma_hh = pdt.ma_hh_tra
       ORDER BY CASE WHEN cthd.ma_dv = pdt.ma_dv_tra THEN 0 ELSE 1 END ASC
     ) orig_price
     WHERE pdt.ma_dt = @maDt`,
    { maDt }
  );

  const row = res.recordset[0];
  if (!row) return null;

  // Lấy lịch sử trừ nợ (nếu có) liên quan tới phiếu đổi trả này trên hóa đơn gốc
  const debtRes = await query(
    `SELECT ma_cn, so_tien, ngay_ghi, ghi_chu
     FROM cong_no
     WHERE ma_hd = @maHd AND loai = 'TRA'
       AND ghi_chu LIKE @pattern
     ORDER BY ma_cn DESC`,
    {
      maHd: row.ma_hd,
      pattern: `%#${row.ma_dt})%`,
    }
  );

  const chenhLech = Number(row.tien_chenh_lech || 0);
  const soLuongTra = Number(row.so_luong_tra || 0);
  const soLuongDoi = row.so_luong_doi !== null ? Number(row.so_luong_doi) : null;
  const donGiaTra = Number(row.don_gia_mua || 0);
  const thanhTienTra = Math.round(soLuongTra * donGiaTra);

  const donGiaDoi = row.don_gia_doi !== null ? Number(row.don_gia_doi) : null;
  const thanhTienDoi =
    row.ma_hh_doi && soLuongDoi !== null
      ? Math.max(0, thanhTienTra + chenhLech)
      : 0;

  return {
    ma_dt: row.ma_dt,
    ngay_doi_tra: row.ngay_doi_tra,
    loai_doi_tra: row.loai_doi_tra,
    so_luong_tra: soLuongTra,
    so_luong_doi: soLuongDoi,
    tien_chenh_lech: chenhLech,
    tien_hoan_lai: chenhLech < 0 ? Math.abs(chenhLech) : 0,
    tien_khach_tra_them: chenhLech > 0 ? chenhLech : 0,
    ly_do: row.ly_do || '',
    ma_hd: row.ma_hd,
    ngay_lap_hd: row.ngay_lap_hd,
    tong_tien_hd: Number(row.tong_tien_hd || 0),
    tien_khach_dua_hd: Number(row.tien_khach_dua_hd || 0),
    ma_kh: row.ma_kh || null,
    ten_kh: row.ten_kh || null,
    sdt_kh: row.sdt_kh || null,
    dia_chi_kh: row.dia_chi_kh || null,
    ma_nd: row.ma_nd,
    nguoi_lap: row.nguoi_lap || 'Chủ cửa hàng',
    san_pham_tra: {
      ma_hh: row.ma_hh_tra,
      ten_hh: row.ten_hh_tra,
      ma_vach: row.ma_vach_tra || '',
      ma_dv: row.ma_dv_tra,
      ten_dv: row.ten_dv_tra,
      he_so_quy_doi: Number(row.he_so_tra || 1),
      so_luong: soLuongTra,
      don_gia: donGiaTra,
      thanh_tien: thanhTienTra,
    },
    san_pham_doi: row.ma_hh_doi
      ? {
          ma_hh: row.ma_hh_doi,
          ten_hh: row.ten_hh_doi,
          ma_vach: row.ma_vach_doi || '',
          ma_dv: row.ma_dv_doi,
          ten_dv: row.ten_dv_doi,
          he_so_quy_doi: Number(row.he_so_doi || 1),
          so_luong: soLuongDoi,
          don_gia:
            soLuongDoi && soLuongDoi > 0
              ? Math.round(thanhTienDoi / soLuongDoi)
              : donGiaDoi || 0,
          thanh_tien: thanhTienDoi,
        }
      : null,
    tru_cong_no: debtRes.recordset[0]
      ? {
          ma_cn: debtRes.recordset[0].ma_cn,
          so_tien: Number(debtRes.recordset[0].so_tien || 0),
          ngay_ghi: debtRes.recordset[0].ngay_ghi,
          ghi_chu: debtRes.recordset[0].ghi_chu,
        }
      : null,
  };
}

module.exports = {
  getReferenceData,
  traCuuHoaDon,
  create,
  getAll,
  getById,
};
