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
 * Lấy dữ liệu danh mục phục vụ màn hình POS:
 * - Sản phẩm đang bán (kèm tổng đã bán để ưu tiên sản phẩm bán chạy)
 * - Đơn vị tính & giá bán từng đơn vị
 * - Loại hàng
 * - Khách hàng kèm tổng dư nợ hiện tại
 */
async function getPosReferenceData() {
  const [hhRes, dvRes, lhRes, khRes] = await Promise.all([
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
         hh.hinh_anh,
         ISNULL(sold.tong_da_ban, 0) AS tong_da_ban
       FROM hang_hoa hh
       INNER JOIN loai_hang lh ON lh.ma_loai = hh.ma_loai
       LEFT JOIN khu_vuc_kho kv ON kv.ma_khu_vuc = hh.ma_khu_vuc
       OUTER APPLY (
         SELECT SUM(cthd.so_luong * ISNULL(dv_s.he_so_quy_doi, 1)) AS tong_da_ban
         FROM chi_tiet_hoa_don cthd
         LEFT JOIN don_vi_tinh dv_s ON dv_s.ma_dv = cthd.ma_dv
         WHERE cthd.ma_hh = hh.ma_hh
       ) sold
       WHERE hh.trang_thai = 'DANG_BAN'
       ORDER BY ISNULL(sold.tong_da_ban, 0) DESC, hh.ten_hh ASC`
    ),
    query(
      `SELECT ma_dv, ten_dv, he_so_quy_doi, gia_ban, la_don_vi_co_so, ma_hh
       FROM don_vi_tinh
       ORDER BY ma_hh ASC, la_don_vi_co_so DESC, he_so_quy_doi ASC, ma_dv ASC`
    ),
    query(`SELECT ma_loai, ten_loai FROM loai_hang ORDER BY ten_loai ASC`),
    query(
      `SELECT
         kh.ma_kh,
         kh.ten_kh,
         kh.so_dien_thoai,
         kh.dia_chi,
         ISNULL(SUM(CASE WHEN cn.loai = 'NO' THEN cn.so_tien WHEN cn.loai = 'TRA' THEN -cn.so_tien ELSE 0 END), 0) AS tong_no
       FROM khach_hang kh
       LEFT JOIN cong_no cn ON cn.ma_kh = kh.ma_kh
       GROUP BY kh.ma_kh, kh.ten_kh, kh.so_dien_thoai, kh.dia_chi
       ORDER BY kh.ten_kh ASC`
    ),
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
      tong_da_ban: Number(hh.tong_da_ban || 0),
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
    customers: khRes.recordset.map((kh) => ({
      ma_kh: kh.ma_kh,
      ten_kh: kh.ten_kh,
      so_dien_thoai: kh.so_dien_thoai || '',
      dia_chi: kh.dia_chi || '',
      tong_no: Math.max(0, Number(kh.tong_no || 0)),
    })),
  };
}

/**
 * Lấy danh sách hóa đơn bán lẻ.
 * Hỗ trợ tìm kiếm theo mã hóa đơn (#id hoặc id), tên khách, SĐT, tên sản phẩm,
 * lọc theo khoảng ngày và trạng thái nợ.
 */
async function getAll({ search = '', tu_ngay = '', den_ngay = '', trang_thai_no = '' } = {}) {
  const conditions = [];
  const params = {};

  const keyword = String(search || '').trim();
  if (keyword) {
    const cleanSearch = keyword.replace(/^#/, '');
    const idCondition = cleanSearch
      ? `(CAST(hd.ma_hd AS NVARCHAR(20)) LIKE @cleanKeyword OR CONCAT(N'#', CAST(hd.ma_hd AS NVARCHAR(20))) LIKE @keyword)`
      : `CONCAT(N'#', CAST(hd.ma_hd AS NVARCHAR(20))) LIKE @keyword`;

    conditions.push(
      `(${idCondition}
       OR kh.ten_kh LIKE @keyword
       OR kh.so_dien_thoai LIKE @keyword
       OR EXISTS (
         SELECT 1
         FROM chi_tiet_hoa_don ct_s
         INNER JOIN hang_hoa hh_s ON hh_s.ma_hh = ct_s.ma_hh
         WHERE ct_s.ma_hd = hd.ma_hd
           AND (hh_s.ten_hh LIKE @keyword OR hh_s.ma_vach LIKE @keyword)
       ))`
    );
    params.keyword = `%${keyword}%`;
    if (cleanSearch) {
      params.cleanKeyword = `%${cleanSearch}%`;
    }
  }

  if (tu_ngay) {
    conditions.push('CAST(hd.ngay_lap AS DATE) >= @tuNgay');
    params.tuNgay = tu_ngay;
  }

  if (den_ngay) {
    conditions.push('CAST(hd.ngay_lap AS DATE) <= @denNgay');
    params.denNgay = den_ngay;
  }

  if (trang_thai_no === 'CO_NO') {
    conditions.push('ISNULL(cn.so_tien, 0) > 0');
  } else if (trang_thai_no === 'DA_TRA_DU') {
    conditions.push('ISNULL(cn.so_tien, 0) = 0');
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const result = await query(
    `SELECT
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
       COUNT(ct.ma_cthd) AS so_mat_hang,
       ISNULL(cn.so_tien, 0) AS so_tien_no,
       cn.ghi_chu AS ghi_chu_no,
       STRING_AGG(
         CASE
           WHEN hh.ten_hh IS NOT NULL THEN
             CONCAT(hh.ten_hh, N' (x', CAST(CAST(ct.so_luong AS FLOAT) AS NVARCHAR(20)), N' ', ISNULL(dv.ten_dv, N''), N')')
           ELSE NULL
         END,
         N', '
       ) WITHIN GROUP (ORDER BY ct.ma_cthd ASC) AS danh_sach_san_pham
     FROM hoa_don hd
     LEFT JOIN nguoi_dung nd ON nd.ma_nd = hd.ma_nd
     LEFT JOIN khach_hang kh ON kh.ma_kh = hd.ma_kh
     LEFT JOIN chi_tiet_hoa_don ct ON ct.ma_hd = hd.ma_hd
     LEFT JOIN hang_hoa hh ON hh.ma_hh = ct.ma_hh
     LEFT JOIN don_vi_tinh dv ON dv.ma_dv = ct.ma_dv
     OUTER APPLY (
       SELECT TOP 1 so_tien, ghi_chu
       FROM cong_no
       WHERE ma_hd = hd.ma_hd AND loai = 'NO'
       ORDER BY ma_cn DESC
     ) cn
     ${whereClause}
     GROUP BY
       hd.ma_hd,
       hd.ngay_lap,
       hd.tong_tien,
       hd.tien_khach_dua,
       hd.tien_thua,
       hd.ma_kh,
       kh.ten_kh,
       kh.so_dien_thoai,
       kh.dia_chi,
       hd.ma_nd,
       nd.ho_ten,
       cn.so_tien,
       cn.ghi_chu
     ORDER BY hd.ngay_lap DESC, hd.ma_hd DESC`,
    params
  );

  return result.recordset.map((row) => {
    const tongTien = Number(row.tong_tien || 0);
    const tienKhachDua = Number(row.tien_khach_dua || 0);
    const soTienNo = Number(row.so_tien_no || Math.max(0, tongTien - tienKhachDua));
    return {
      ma_hd: row.ma_hd,
      ngay_lap: row.ngay_lap,
      tong_tien: tongTien,
      tien_khach_dua: tienKhachDua,
      tien_thua: Number(row.tien_thua || 0),
      so_tien_no: soTienNo,
      ma_kh: row.ma_kh || null,
      ten_kh: row.ten_kh || null,
      sdt_kh: row.sdt_kh || null,
      dia_chi_kh: row.dia_chi_kh || null,
      ma_nd: row.ma_nd,
      nguoi_lap: row.nguoi_lap || 'Chủ cửa hàng',
      so_mat_hang: Number(row.so_mat_hang || 0),
      ghi_chu_no: row.ghi_chu_no || '',
      danh_sach_san_pham: row.danh_sach_san_pham || '',
    };
  });
}

/**
 * Xem chi tiết 1 hóa đơn (phục vụ hiển thị, in lại hóa đơn K80 và tra cứu đổi trả).
 */
async function getById(maHd) {
  const headerResult = await query(
    `SELECT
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
       cn.ma_cn,
       ISNULL(cn.so_tien, 0) AS so_tien_no,
       cn.ghi_chu AS ghi_chu_no
     FROM hoa_don hd
     LEFT JOIN nguoi_dung nd ON nd.ma_nd = hd.ma_nd
     LEFT JOIN khach_hang kh ON kh.ma_kh = hd.ma_kh
     OUTER APPLY (
       SELECT TOP 1 ma_cn, so_tien, ghi_chu
       FROM cong_no
       WHERE ma_hd = hd.ma_hd AND loai = 'NO'
       ORDER BY ma_cn DESC
     ) cn
     WHERE hd.ma_hd = @maHd`,
    { maHd }
  );

  const header = headerResult.recordset[0];
  if (!header) return null;

  const detailResult = await query(
    `SELECT
       ct.ma_cthd,
       ct.ma_hh,
       hh.ten_hh,
       hh.ma_vach,
       ct.ma_dv,
       dv.ten_dv,
       dv.he_so_quy_doi,
       ct.so_luong,
       ct.don_gia,
       ct.thanh_tien,
       ct.ma_ctpn,
       kv.ten_khu_vuc,
       pn_ct.han_su_dung AS lo_han_su_dung
     FROM chi_tiet_hoa_don ct
     INNER JOIN hang_hoa hh ON hh.ma_hh = ct.ma_hh
     INNER JOIN don_vi_tinh dv ON dv.ma_dv = ct.ma_dv
     LEFT JOIN khu_vuc_kho kv ON kv.ma_khu_vuc = hh.ma_khu_vuc
     LEFT JOIN chi_tiet_phieu_nhap pn_ct ON pn_ct.ma_ctpn = ct.ma_ctpn
     WHERE ct.ma_hd = @maHd
     ORDER BY ct.ma_cthd ASC`,
    { maHd }
  );

  const chiTiet = detailResult.recordset.map((row) => {
    const soLuong = Number(row.so_luong || 0);
    const heSo = Number(row.he_so_quy_doi || 1);
    return {
      ma_cthd: row.ma_cthd,
      ma_hh: row.ma_hh,
      ten_hh: row.ten_hh,
      ma_vach: row.ma_vach || '',
      ma_dv: row.ma_dv,
      ten_dv: row.ten_dv,
      he_so_quy_doi: heSo,
      so_luong: soLuong,
      so_luong_co_so: soLuong * heSo,
      don_gia: Number(row.don_gia || 0),
      thanh_tien: Number(row.thanh_tien || 0),
      ma_ctpn: row.ma_ctpn,
      ten_khu_vuc: row.ten_khu_vuc || '',
      lo_han_su_dung: row.lo_han_su_dung || null,
    };
  });

  const tongTien = Number(header.tong_tien || 0);
  const tienKhachDua = Number(header.tien_khach_dua || 0);
  const soTienNo = Number(header.so_tien_no || Math.max(0, tongTien - tienKhachDua));

  return {
    ma_hd: header.ma_hd,
    ngay_lap: header.ngay_lap,
    tong_tien: tongTien,
    tien_khach_dua: tienKhachDua,
    tien_thua: Number(header.tien_thua || 0),
    so_tien_no: soTienNo,
    ma_cn: header.ma_cn || null,
    ghi_chu_no: header.ghi_chu_no || '',
    ma_kh: header.ma_kh || null,
    ten_kh: header.ten_kh || null,
    sdt_kh: header.sdt_kh || null,
    dia_chi_kh: header.dia_chi_kh || null,
    ma_nd: header.ma_nd,
    nguoi_lap: header.nguoi_lap || 'Chủ cửa hàng',
    chi_tiet: chiTiet,
  };
}

/**
 * Trừ tồn kho theo chuẩn FEFO → FIFO trong Transaction.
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
    throw createAppError(`Sản phẩm "${tenHh}" không còn lô tồn kho khả dụng để bán.`, 400);
  }

  let canTru = soLuongCoSo;
  const deducted = [];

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

    deducted.push({ ma_ctpn: lot.ma_ctpn, so_luong_tru_co_so: tru });
    canTru -= tru;
  }

  if (canTru > 0) {
    throw createAppError(
      `Sản phẩm "${tenHh}" không đủ tồn kho trong các lô để bán (còn thiếu ${canTru} đơn vị cơ sở).`,
      400
    );
  }

  return deducted;
}

/**
 * Tạo mới hóa đơn bán lẻ tại quầy (POS) — SQL Transaction đảm bảo toàn vẹn dữ liệu.
 */
async function create({
  ma_nd,
  ma_kh = null,
  ten_khach_hang = '',
  so_dien_thoai = '',
  dia_chi = '',
  tien_khach_dua,
  ghi_chu = '',
  ngay_lap = null,
  chi_tiet = [],
}) {
  if (!Array.isArray(chi_tiet) || chi_tiet.length === 0) {
    throw createAppError('Giỏ hàng trống — vui lòng chọn ít nhất 1 sản phẩm.', 400);
  }

  const tienKhachDuaVal = Number(tien_khach_dua);
  if (!Number.isFinite(tienKhachDuaVal) || tienKhachDuaVal < 0) {
    throw createAppError('Tiền khách đưa không hợp lệ.', 400);
  }

  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();

  try {
    // 1. Validate sản phẩm, đơn vị tính, tồn kho & tính tổng tiền
    const preparedLines = [];
    let tongTien = 0;

    for (let i = 0; i < chi_tiet.length; i += 1) {
      const line = chi_tiet[i];
      const rowLabel = `Dòng ${i + 1}`;
      const maHh = Number(line.ma_hh);
      const maDv = Number(line.ma_dv);
      const soLuong = Number(line.so_luong);

      if (!maHh || !maDv) {
        throw createAppError(`${rowLabel}: Thiếu thông tin sản phẩm hoặc đơn vị tính.`, 400);
      }
      if (!Number.isFinite(soLuong) || soLuong <= 0) {
        throw createAppError(`${rowLabel}: Số lượng mua phải lớn hơn 0.`, 400);
      }

      const hhReq = new sql.Request(transaction);
      hhReq.input('maHh', maHh);
      const hhRes = await hhReq.query(
        `SELECT ma_hh, ten_hh, so_luong_ton, trang_thai
         FROM hang_hoa
         WHERE ma_hh = @maHh`
      );
      const product = hhRes.recordset[0];
      if (!product) {
        throw createAppError(`${rowLabel}: Sản phẩm (ma_hh=${maHh}) không tồn tại.`, 404);
      }
      if (product.trang_thai !== 'DANG_BAN') {
        throw createAppError(
          `Sản phẩm "${product.ten_hh}" hiện đang ngừng bán.`,
          400
        );
      }

      const dvReq = new sql.Request(transaction);
      dvReq.input('maDv', maDv);
      dvReq.input('maHh', maHh);
      const dvRes = await dvReq.query(
        `SELECT ma_dv, ten_dv, he_so_quy_doi, gia_ban
         FROM don_vi_tinh
         WHERE ma_dv = @maDv AND ma_hh = @maHh`
      );
      const unit = dvRes.recordset[0];
      if (!unit) {
        throw createAppError(
          `${rowLabel} (${product.ten_hh}): Đơn vị tính không hợp lệ cho sản phẩm này.`,
          400
        );
      }

      const heSoQuyDoi = Number(unit.he_so_quy_doi || 1);
      const soLuongCoSo = soLuong * heSoQuyDoi;
      const tonKho = Number(product.so_luong_ton || 0);

      if (tonKho < soLuongCoSo) {
        throw createAppError(
          `Sản phẩm "${product.ten_hh}" không đủ tồn kho. Tồn hiện tại: ${tonKho} (đơn vị cơ sở), cần xuất: ${soLuongCoSo}.`,
          400
        );
      }

      const donGia =
        line.don_gia !== undefined && line.don_gia !== null && line.don_gia !== ''
          ? Number(line.don_gia)
          : Number(unit.gia_ban || 0);

      if (!Number.isFinite(donGia) || donGia < 0) {
        throw createAppError(`${rowLabel} (${product.ten_hh}): Đơn giá không hợp lệ.`, 400);
      }

      const thanhTien = soLuong * donGia;
      tongTien += thanhTien;

      preparedLines.push({
        ma_hh: maHh,
        ten_hh: product.ten_hh,
        ma_dv: maDv,
        so_luong: soLuong,
        don_gia: donGia,
        thanh_tien: thanhTien,
        so_luong_co_so: soLuongCoSo,
      });
    }

    // 2. Tính tiền thừa / nợ & xử lý khách hàng
    const tienThuaRaw = tienKhachDuaVal - tongTien;
    const isGhiNo = tienThuaRaw < 0;
    const soTienNo = isGhiNo ? Math.abs(tienThuaRaw) : 0;
    const tienThuaLuu = isGhiNo ? 0 : tienThuaRaw;

    const cleanTenKh = String(ten_khach_hang || '').trim();
    const cleanSdt = String(so_dien_thoai || '').trim();
    const cleanDiaChi = String(dia_chi || '').trim();

    let resolvedMaKh = null;

    if (ma_kh) {
      const khReq = new sql.Request(transaction);
      khReq.input('maKh', Number(ma_kh));
      const khRes = await khReq.query(
        'SELECT ma_kh, ten_kh, so_dien_thoai, dia_chi FROM khach_hang WHERE ma_kh = @maKh'
      );
      const existingKh = khRes.recordset[0];
      if (!existingKh) {
        throw createAppError('Khách hàng không tồn tại.', 404);
      }
      resolvedMaKh = existingKh.ma_kh;

      // Bổ sung SĐT/địa chỉ nếu hồ sơ cũ chưa có mà người dùng nhập thêm
      const finalSdt = String(existingKh.so_dien_thoai || '').trim() || cleanSdt;
      const finalDiaChi = String(existingKh.dia_chi || '').trim() || cleanDiaChi;

      if (isGhiNo && !finalSdt && !finalDiaChi) {
        throw createAppError(
          'Khách thanh toán thiếu (ghi nợ) — bắt buộc nhập ít nhất SĐT hoặc Địa chỉ của khách hàng.',
          400
        );
      }

      if (
        (cleanSdt && !String(existingKh.so_dien_thoai || '').trim()) ||
        (cleanDiaChi && !String(existingKh.dia_chi || '').trim())
      ) {
        const updKhReq = new sql.Request(transaction);
        updKhReq.input('maKh', resolvedMaKh);
        updKhReq.input('sdt', finalSdt || null);
        updKhReq.input('diaChi', finalDiaChi || null);
        await updKhReq.query(
          `UPDATE khach_hang
           SET so_dien_thoai = COALESCE(NULLIF(LTRIM(RTRIM(so_dien_thoai)), ''), @sdt),
               dia_chi = COALESCE(NULLIF(LTRIM(RTRIM(dia_chi)), ''), @diaChi)
           WHERE ma_kh = @maKh`
        );
      }
    } else if (cleanTenKh) {
      if (isGhiNo && !cleanSdt && !cleanDiaChi) {
        throw createAppError(
          'Khách thanh toán thiếu (ghi nợ) — bắt buộc nhập Tên khách hàng kèm ít nhất SĐT hoặc Địa chỉ.',
          400
        );
      }

      const findReq = new sql.Request(transaction);
      findReq.input('tenKh', cleanTenKh);
      findReq.input('sdt', cleanSdt);

      const findRes = cleanSdt
        ? await findReq.query(
            `SELECT TOP 1 ma_kh, so_dien_thoai, dia_chi
             FROM khach_hang
             WHERE LOWER(LTRIM(RTRIM(ten_kh))) = LOWER(LTRIM(RTRIM(@tenKh)))
               AND LTRIM(RTRIM(ISNULL(so_dien_thoai, ''))) = LTRIM(RTRIM(@sdt))`
          )
        : await findReq.query(
            `SELECT TOP 1 ma_kh, so_dien_thoai, dia_chi
             FROM khach_hang
             WHERE LOWER(LTRIM(RTRIM(ten_kh))) = LOWER(LTRIM(RTRIM(@tenKh)))`
          );

      if (findRes.recordset.length > 0) {
        const matchedKh = findRes.recordset[0];
        resolvedMaKh = matchedKh.ma_kh;
        if (cleanDiaChi && !String(matchedKh.dia_chi || '').trim()) {
          const updKhReq = new sql.Request(transaction);
          updKhReq.input('maKh', resolvedMaKh);
          updKhReq.input('diaChi', cleanDiaChi);
          await updKhReq.query(
            `UPDATE khach_hang SET dia_chi = @diaChi WHERE ma_kh = @maKh`
          );
        }
      } else {
        const insKhReq = new sql.Request(transaction);
        insKhReq.input('tenKh', cleanTenKh);
        insKhReq.input('sdt', cleanSdt || null);
        insKhReq.input('diaChi', cleanDiaChi || null);
        const insKhRes = await insKhReq.query(
          `INSERT INTO khach_hang (ten_kh, so_dien_thoai, dia_chi)
           OUTPUT INSERTED.ma_kh
           VALUES (@tenKh, @sdt, @diaChi)`
        );
        resolvedMaKh = insKhRes.recordset[0].ma_kh;
      }
    } else if (isGhiNo) {
      throw createAppError(
        'Khách thanh toán thiếu (ghi nợ) — bắt buộc nhập Tên khách hàng kèm ít nhất SĐT hoặc Địa chỉ.',
        400
      );
    }

    // 3. Tạo hóa đơn
    const ngayLapStr = normalizeSqlDateTimeString(ngay_lap);
    const insHdReq = new sql.Request(transaction);
    if (ngayLapStr) {
      insHdReq.input('ngayLap', sql.VarChar(25), ngayLapStr);
    }
    insHdReq.input('tongTien', tongTien);
    insHdReq.input('tienKhachDua', tienKhachDuaVal);
    insHdReq.input('tienThua', tienThuaLuu);
    insHdReq.input('maKh', resolvedMaKh);
    insHdReq.input('maNd', ma_nd);

    const ngayLapExpr = ngayLapStr ? 'CONVERT(DATETIME, @ngayLap, 120)' : 'GETDATE()';
    const hdRes = await insHdReq.query(
      `INSERT INTO hoa_don (ngay_lap, tong_tien, tien_khach_dua, tien_thua, ma_kh, ma_nd)
       OUTPUT INSERTED.ma_hd
       VALUES (${ngayLapExpr}, @tongTien, @tienKhachDua, @tienThua, @maKh, @maNd)`
    );
    const maHd = hdRes.recordset[0].ma_hd;

    // 4. Trừ tồn kho FEFO -> FIFO + lưu chi tiết hóa đơn
    for (const item of preparedLines) {
      const deducted = await deductStockFEFO(
        transaction,
        item.ma_hh,
        item.so_luong_co_so,
        item.ten_hh
      );
      const primaryMaCtpn = deducted[0].ma_ctpn;

      const insCtReq = new sql.Request(transaction);
      insCtReq.input('soLuong', item.so_luong);
      insCtReq.input('donGia', item.don_gia);
      insCtReq.input('thanhTien', item.thanh_tien);
      insCtReq.input('maHd', maHd);
      insCtReq.input('maHh', item.ma_hh);
      insCtReq.input('maDv', item.ma_dv);
      insCtReq.input('maCtpn', primaryMaCtpn);

      await insCtReq.query(
        `INSERT INTO chi_tiet_hoa_don (so_luong, don_gia, thanh_tien, ma_hd, ma_hh, ma_dv, ma_ctpn)
         VALUES (@soLuong, @donGia, @thanhTien, @maHd, @maHh, @maDv, @maCtpn)`
      );

      const updHhReq = new sql.Request(transaction);
      updHhReq.input('soLuongCoSo', item.so_luong_co_so);
      updHhReq.input('maHh', item.ma_hh);
      await updHhReq.query(
        `UPDATE hang_hoa
         SET so_luong_ton = so_luong_ton - @soLuongCoSo
         WHERE ma_hh = @maHh`
      );
    }

    // 5. Ghi nợ vào bảng cong_no nếu khách trả thiếu
    if (isGhiNo && soTienNo > 0 && resolvedMaKh) {
      const cleanGhiChu = String(ghi_chu || '').trim();
      const note = cleanGhiChu
        ? `Nợ từ hóa đơn #${maHd} — ${cleanGhiChu}`
        : `Nợ từ hóa đơn bán lẻ #${maHd}`;

      const insCnReq = new sql.Request(transaction);
      if (ngayLapStr) {
        insCnReq.input('ngayLap', sql.VarChar(25), ngayLapStr);
      }
      insCnReq.input('loai', 'NO');
      insCnReq.input('soTien', soTienNo);
      insCnReq.input('ghiChu', note.slice(0, 255));
      insCnReq.input('maKh', resolvedMaKh);
      insCnReq.input('maHd', maHd);

      await insCnReq.query(
        `INSERT INTO cong_no (loai, so_tien, ngay_ghi, ghi_chu, ma_kh, ma_hd)
         VALUES (@loai, @soTien, ${ngayLapExpr}, @ghiChu, @maKh, @maHd)`
      );
    }

    await transaction.commit();
    const detail = await getById(maHd);
    return {
      ...detail,
      ghi_chu: String(ghi_chu || '').trim(),
    };
  } catch (error) {
    await transaction.rollback().catch(() => {});
    throw error;
  }
}

module.exports = {
  getPosReferenceData,
  getAll,
  getById,
  create,
};
