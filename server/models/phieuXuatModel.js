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
 * Lấy danh sách phiếu xuất kho.
 * Hỗ trợ tìm kiếm theo mã phiếu / tên khách hàng / tên sản phẩm xuất / ghi chú,
 * lọc theo loại xuất (XUAT_SI / XUAT_HUY_HET_HAN) và khoảng ngày.
 */
async function getAll({ search = '', loai_xuat = '', tu_ngay = '', den_ngay = '' } = {}) {
  const conditions = [];
  const params = {};

  const keyword = String(search || '').trim();
  if (keyword) {
    const cleanSearch = keyword.replace(/^#/, '');
    const idCondition = cleanSearch
      ? '(CAST(px.ma_px AS NVARCHAR(20)) LIKE @cleanKeyword OR CONCAT(N\'#\', CAST(px.ma_px AS NVARCHAR(20))) LIKE @keyword)'
      : 'CONCAT(N\'#\', CAST(px.ma_px AS NVARCHAR(20))) LIKE @keyword';

    conditions.push(
      `(${idCondition}
       OR px.ghi_chu LIKE @keyword
       OR kh.ten_kh LIKE @keyword
       OR EXISTS (
         SELECT 1
         FROM chi_tiet_phieu_xuat ct_s
         INNER JOIN hang_hoa hh_s ON hh_s.ma_hh = ct_s.ma_hh
         WHERE ct_s.ma_px = px.ma_px AND hh_s.ten_hh LIKE @keyword
       ))`
    );
    params.keyword = `%${keyword}%`;
    if (cleanSearch) {
      params.cleanKeyword = `%${cleanSearch}%`;
    }
  }

  const validLoai = ['XUAT_SI', 'XUAT_HUY_HET_HAN'];
  if (loai_xuat && validLoai.includes(loai_xuat)) {
    conditions.push('px.loai_xuat = @loaiXuat');
    params.loaiXuat = loai_xuat;
  }

  if (tu_ngay) {
    conditions.push('CAST(px.ngay_xuat AS DATE) >= @tuNgay');
    params.tuNgay = tu_ngay;
  }

  if (den_ngay) {
    conditions.push('CAST(px.ngay_xuat AS DATE) <= @denNgay');
    params.denNgay = den_ngay;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const result = await query(
    `SELECT
       px.ma_px,
       px.ngay_xuat,
       px.loai_xuat,
       px.tong_tien,
       px.ghi_chu,
       px.ma_nd,
       nd.ho_ten AS nguoi_lap,
       kh.ma_kh,
       kh.ten_kh,
       kh.so_dien_thoai AS sdt_kh,
       COUNT(ct.ma_ctpx) AS so_mat_hang,
       ISNULL(SUM(ct.thanh_tien), 0) AS tong_thanh_tien,
       cn.so_tien AS tien_no,
       STRING_AGG(
         CASE
           WHEN hh.ten_hh IS NOT NULL THEN
             CONCAT(hh.ten_hh, N' (x', CAST(CAST(ct.so_luong AS FLOAT) AS NVARCHAR(20)), N' ', ISNULL(dv.ten_dv, N''), N')')
           ELSE NULL
         END,
         N', '
       ) WITHIN GROUP (ORDER BY ct.ma_ctpx ASC) AS danh_sach_san_pham
     FROM phieu_xuat px
     LEFT JOIN nguoi_dung nd ON nd.ma_nd = px.ma_nd
     LEFT JOIN chi_tiet_phieu_xuat ct ON ct.ma_px = px.ma_px
     LEFT JOIN hang_hoa hh ON hh.ma_hh = ct.ma_hh
     LEFT JOIN don_vi_tinh dv ON dv.ma_dv = ct.ma_dv
     LEFT JOIN cong_no cn ON cn.ma_hd = px.ma_px AND cn.loai = 'NO'
     LEFT JOIN khach_hang kh ON kh.ma_kh = COALESCE(px.ma_kh, cn.ma_kh)
     ${whereClause}
     GROUP BY
       px.ma_px,
       px.ngay_xuat,
       px.loai_xuat,
       px.tong_tien,
       px.ghi_chu,
       px.ma_nd,
       nd.ho_ten,
       kh.ma_kh,
       kh.ten_kh,
       kh.so_dien_thoai,
       cn.so_tien
     ORDER BY px.ngay_xuat DESC, px.ma_px DESC`,
    params
  );

  return result.recordset.map((row) => ({
    ma_px: row.ma_px,
    ngay_xuat: row.ngay_xuat,
    loai_xuat: row.loai_xuat,
    tong_tien: Number(row.tong_tien || 0),
    ghi_chu: row.ghi_chu || '',
    ma_nd: row.ma_nd,
    nguoi_lap: row.nguoi_lap || 'Chủ cửa hàng',
    ma_kh: row.ma_kh || null,
    ten_kh: row.ten_kh || null,
    sdt_kh: row.sdt_kh || null,
    so_mat_hang: Number(row.so_mat_hang || 0),
    tong_thanh_tien: Number(row.tong_thanh_tien || 0),
    tien_no: row.tien_no ? Number(row.tien_no) : null,
    danh_sach_san_pham: row.danh_sach_san_pham || '',
  }));
}

/**
 * Xem chi tiết 1 phiếu xuất kèm danh sách các dòng hàng và lô đã trừ.
 */
async function getById(maPx) {
  const headerResult = await query(
    `SELECT
       px.ma_px,
       px.ngay_xuat,
       px.loai_xuat,
       px.tong_tien,
       px.ghi_chu,
       px.ma_nd,
       nd.ho_ten AS nguoi_lap,
       cn.ma_cn,
       COALESCE(px.ma_kh, cn.ma_kh) AS ma_kh,
       cn.so_tien AS tien_no,
       cn.ghi_chu AS ghi_chu_no,
       kh.ten_kh,
       kh.so_dien_thoai AS sdt_kh,
       kh.dia_chi AS dia_chi_kh
     FROM phieu_xuat px
     LEFT JOIN nguoi_dung nd ON nd.ma_nd = px.ma_nd
     LEFT JOIN cong_no cn ON cn.ma_hd = px.ma_px AND cn.loai = 'NO'
     LEFT JOIN khach_hang kh ON kh.ma_kh = COALESCE(px.ma_kh, cn.ma_kh)
     WHERE px.ma_px = @maPx`,
    { maPx }
  );

  const header = headerResult.recordset[0];
  if (!header) return null;

  const detailResult = await query(
    `SELECT
       ct.ma_ctpx,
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
       hh.ma_khu_vuc,
       kv.ten_khu_vuc,
       pn_ct.han_su_dung AS lo_han_su_dung,
       pn_ct.so_luong_con_lai AS lo_con_lai_sau_xuat
     FROM chi_tiet_phieu_xuat ct
     INNER JOIN hang_hoa hh ON hh.ma_hh = ct.ma_hh
     INNER JOIN don_vi_tinh dv ON dv.ma_dv = ct.ma_dv
     LEFT JOIN khu_vuc_kho kv ON kv.ma_khu_vuc = hh.ma_khu_vuc
     LEFT JOIN chi_tiet_phieu_nhap pn_ct ON pn_ct.ma_ctpn = ct.ma_ctpn
     WHERE ct.ma_px = @maPx
     ORDER BY ct.ma_ctpx ASC`,
    { maPx }
  );

  const chiTiet = detailResult.recordset.map((row) => ({
    ma_ctpx: row.ma_ctpx,
    ma_hh: row.ma_hh,
    ten_hh: row.ten_hh,
    ma_vach: row.ma_vach || '',
    ma_dv: row.ma_dv,
    ten_dv: row.ten_dv,
    he_so_quy_doi: Number(row.he_so_quy_doi || 1),
    so_luong: Number(row.so_luong || 0),
    don_gia: Number(row.don_gia || 0),
    thanh_tien: Number(row.thanh_tien || 0),
    ma_ctpn: row.ma_ctpn || null,
    ma_khu_vuc: row.ma_khu_vuc,
    ten_khu_vuc: row.ten_khu_vuc || '',
    lo_han_su_dung: row.lo_han_su_dung || null,
    lo_con_lai_sau_xuat: row.lo_con_lai_sau_xuat !== undefined ? Number(row.lo_con_lai_sau_xuat) : null,
  }));

  return {
    ma_px: header.ma_px,
    ngay_xuat: header.ngay_xuat,
    loai_xuat: header.loai_xuat,
    tong_tien: Number(header.tong_tien || 0),
    ghi_chu: header.ghi_chu || '',
    ma_nd: header.ma_nd,
    nguoi_lap: header.nguoi_lap || 'Chủ cửa hàng',
    ma_cn: header.ma_cn || null,
    ma_kh: header.ma_kh || null,
    ten_kh: header.ten_kh || null,
    sdt_kh: header.sdt_kh || null,
    dia_chi_kh: header.dia_chi_kh || null,
    tien_no: header.tien_no ? Number(header.tien_no) : null,
    ghi_chu_no: header.ghi_chu_no || null,
    chi_tiet: chiTiet,
  };
}

/**
 * Lấy dữ liệu danh mục phục vụ giao diện lập phiếu xuất:
 * - Tất cả hàng hóa đang bán kèm đơn vị tính và tồn kho
 * - Danh sách khu vực kho
 * - Danh sách khách hàng
 */
async function getReferenceData() {
  const [hhRes, dvRes, kvRes, khRes] = await Promise.all([
    query(
      `SELECT
         hh.ma_hh, hh.ma_vach, hh.ten_hh, hh.so_luong_ton,
         hh.gia_nhap, hh.ma_khu_vuc, kv.ten_khu_vuc
       FROM hang_hoa hh
       LEFT JOIN khu_vuc_kho kv ON kv.ma_khu_vuc = hh.ma_khu_vuc
       WHERE hh.trang_thai = 'DANG_BAN'
       ORDER BY hh.ten_hh ASC`
    ),
    query(
      `SELECT ma_dv, ten_dv, he_so_quy_doi, gia_ban, la_don_vi_co_so, ma_hh
       FROM don_vi_tinh
       ORDER BY ma_hh ASC, la_don_vi_co_so DESC, he_so_quy_doi DESC`
    ),
    query(`SELECT ma_khu_vuc, ten_khu_vuc FROM khu_vuc_kho ORDER BY ten_khu_vuc ASC`),
    query(`SELECT ma_kh, ten_kh, so_dien_thoai, dia_chi FROM khach_hang ORDER BY ten_kh ASC`),
  ]);

  return {
    products: hhRes.recordset.map((hh) => ({
      ma_hh: hh.ma_hh,
      ma_vach: hh.ma_vach || '',
      ten_hh: hh.ten_hh,
      so_luong_ton: Number(hh.so_luong_ton || 0),
      gia_nhap: Number(hh.gia_nhap || 0),
      ma_khu_vuc: hh.ma_khu_vuc,
      ten_khu_vuc: hh.ten_khu_vuc || '',
    })),
    units: dvRes.recordset.map((u) => ({
      ma_dv: u.ma_dv,
      ten_dv: u.ten_dv,
      he_so_quy_doi: Number(u.he_so_quy_doi || 1),
      gia_ban: Number(u.gia_ban || 0),
      la_don_vi_co_so: Boolean(u.la_don_vi_co_so),
      ma_hh: u.ma_hh,
    })),
    warehouses: kvRes.recordset,
    customers: khRes.recordset.map((kh) => ({
      ma_kh: kh.ma_kh,
      ten_kh: kh.ten_kh,
      so_dien_thoai: kh.so_dien_thoai || '',
      dia_chi: kh.dia_chi || '',
    })),
  };
}

/**
 * Trừ tồn kho theo chuẩn FEFO → FIFO trong Transaction.
 * - Hàng có HSD: ưu tiên lô gần hết hạn nhất (han_su_dung ASC)
 * - Hàng lâu dài (han_su_dung IS NULL): ưu tiên lô nhập trước (ma_ctpn ASC)
 * - Nếu chỉ định ma_ctpn cụ thể (xuất hủy): trừ đích danh lô đó
 *
 * Trả về mảng các bản ghi đã trừ: { ma_ctpn, so_luong_tru_co_so }
 */
async function deductStockFEFO(transaction, maHh, soLuongCoSo, tenHh, maCtpnChiDinh = null) {
  // Lấy các lô còn hàng, sắp xếp FEFO → FIFO
  let loQuery;
  let loParams = {};

  if (maCtpnChiDinh) {
    // Xuất hủy chỉ định đích danh lô
    loQuery = `
      SELECT ma_ctpn, so_luong_con_lai, han_su_dung
      FROM chi_tiet_phieu_nhap
      WHERE ma_hh = @maHh AND ma_ctpn = @maCtpn AND so_luong_con_lai > 0
    `;
    loParams = { maHh, maCtpn: maCtpnChiDinh };
  } else {
    // FEFO: lô có HSD lên trước (NULL cuối), rồi FIFO theo ma_ctpn
    loQuery = `
      SELECT ma_ctpn, so_luong_con_lai, han_su_dung
      FROM chi_tiet_phieu_nhap
      WHERE ma_hh = @maHh AND so_luong_con_lai > 0
      ORDER BY
        CASE WHEN han_su_dung IS NULL THEN 1 ELSE 0 END ASC,
        han_su_dung ASC,
        ma_ctpn ASC
    `;
    loParams = { maHh };
  }

  const loReq = new sql.Request(transaction);
  loReq.input('maHh', maHh);
  if (maCtpnChiDinh) loReq.input('maCtpn', maCtpnChiDinh);
  const loRes = await loReq.query(loQuery);
  const lots = loRes.recordset;

  if (!lots || lots.length === 0) {
    throw createAppError(
      `Hàng hóa "${tenHh}" không có lô tồn kho nào để xuất.`,
      400
    );
  }

  let canTru = soLuongCoSo;
  const deducted = [];

  for (const lot of lots) {
    if (canTru <= 0) break;
    const soLuongConLai = Number(lot.so_luong_con_lai);
    const soLuongTru = Math.min(canTru, soLuongConLai);

    const updReq = new sql.Request(transaction);
    updReq.input('soLuongTru', soLuongTru);
    updReq.input('maCtpn', lot.ma_ctpn);
    await updReq.query(
      `UPDATE chi_tiet_phieu_nhap
       SET so_luong_con_lai = so_luong_con_lai - @soLuongTru
       WHERE ma_ctpn = @maCtpn`
    );

    deducted.push({ ma_ctpn: lot.ma_ctpn, so_luong_tru_co_so: soLuongTru });
    canTru -= soLuongTru;
  }

  if (canTru > 0) {
    throw createAppError(
      `Hàng hóa "${tenHh}" không đủ tồn kho trong các lô để xuất (còn thiếu ${canTru} đơn vị cơ sở).`,
      400
    );
  }

  return deducted;
}

/**
 * Tạo mới phiếu xuất kho — SQL Transaction đảm bảo toàn vẹn dữ liệu.
 *
 * Hỗ trợ 2 loại:
 *   BAN_SI  — xuất bán sỉ số lượng lớn, có thể ghi nợ khách hàng
 *   XUAT_HUY — xuất hủy hàng hết hạn / hư hỏng
 *
 * @param {object} payload
 *   loai_xuat        'BAN_SI' | 'XUAT_HUY'
 *   ma_nd            ID người lập
 *   ngay_xuat        Ngày xuất (ISO string)
 *   ghi_chu          Ghi chú tổng (bắt buộc với XUAT_HUY)
 *   chi_tiet[]       Danh sách dòng hàng
 *     .ma_hh         ID hàng hóa
 *     .ma_dv         ID đơn vị tính
 *     .so_luong      Số lượng (theo đơn vị xuất)
 *     .don_gia       Đơn giá xuất
 *     .ma_ctpn       (tùy chọn) Chỉ định đích danh lô — dùng cho XUAT_HUY
 *
 *   === Chỉ dùng khi BAN_SI ===
 *   ma_kh            ID khách hàng (nếu đã có)
 *   ten_kh_moi       Tên khách hàng mới (nếu chưa có)
 *   sdt_kh_moi       SĐT khách hàng mới
 *   dia_chi_kh_moi   Địa chỉ khách hàng mới
 *   tien_khach_tra   Số tiền khách thanh toán
 */
async function create({
  loai_xuat,
  ma_nd,
  ngay_xuat,
  ghi_chu,
  chi_tiet,
  ma_kh,
  ten_kh_moi,
  sdt_kh_moi,
  dia_chi_kh_moi,
  tien_khach_tra,
}) {
  // --- Validation cơ bản ---
  if (!loai_xuat || !['XUAT_SI', 'XUAT_HUY_HET_HAN'].includes(loai_xuat)) {
    throw createAppError('Loại xuất không hợp lệ. Phải là XUAT_SI hoặc XUAT_HUY_HET_HAN.', 400);
  }
  if (!Array.isArray(chi_tiet) || chi_tiet.length === 0) {
    throw createAppError('Danh sách hàng hóa xuất kho không được để trống.', 400);
  }
  if (loai_xuat === 'XUAT_HUY_HET_HAN' && !String(ghi_chu || '').trim()) {
    throw createAppError('Vui lòng nhập lý do xuất hủy vào ô Ghi chú.', 400);
  }

  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();

  try {
    // -------------------------------------------------------
    // 1. Xử lý khách hàng (chỉ cần cho BAN_SI)
    // -------------------------------------------------------
    let resolvedMaKh = null;
    if (loai_xuat === 'XUAT_SI') {
      if (ma_kh) {
        // Dùng khách hàng đã có
        const khReq = new sql.Request(transaction);
        khReq.input('maKh', ma_kh);
        const khRes = await khReq.query('SELECT ma_kh FROM khach_hang WHERE ma_kh = @maKh');
        if (khRes.recordset.length === 0) {
          throw createAppError('Khách hàng không tồn tại.', 404);
        }
        resolvedMaKh = ma_kh;
      } else if (ten_kh_moi && String(ten_kh_moi).trim()) {
        // Tạo mới hoặc tái dùng khách hàng theo tên
        const tenKh = String(ten_kh_moi).trim();
        const findKhReq = new sql.Request(transaction);
        findKhReq.input('tenKh', tenKh);
        const findKhRes = await findKhReq.query(
          `SELECT TOP 1 ma_kh FROM khach_hang
           WHERE LOWER(LTRIM(RTRIM(ten_kh))) = LOWER(LTRIM(RTRIM(@tenKh)))`
        );
        if (findKhRes.recordset.length > 0) {
          resolvedMaKh = findKhRes.recordset[0].ma_kh;
        } else {
          const insKhReq = new sql.Request(transaction);
          insKhReq.input('tenKh', tenKh);
          insKhReq.input('soDienThoai', sdt_kh_moi ? String(sdt_kh_moi).trim() : null);
          insKhReq.input('diaChi', dia_chi_kh_moi ? String(dia_chi_kh_moi).trim() : null);
          const insKhRes = await insKhReq.query(
            `INSERT INTO khach_hang (ten_kh, so_dien_thoai, dia_chi)
             OUTPUT INSERTED.ma_kh
             VALUES (@tenKh, @soDienThoai, @diaChi)`
          );
          resolvedMaKh = insKhRes.recordset[0].ma_kh;
        }
      }
    }

    // -------------------------------------------------------
    // 2. Validate & chuẩn bị từng dòng hàng
    // -------------------------------------------------------
    const preparedLines = [];
    let tongTien = 0;

    for (let i = 0; i < chi_tiet.length; i++) {
      const line = chi_tiet[i];
      const rowLabel = `Dòng ${i + 1}`;
      const soLuong = Number(line.so_luong);
      let donGia = Number(line.don_gia || 0);

      if (!soLuong || soLuong <= 0) {
        throw createAppError(`${rowLabel}: Số lượng phải lớn hơn 0.`, 400);
      }

      // Kiểm tra hàng hóa
      const hhReq = new sql.Request(transaction);
      hhReq.input('maHh', line.ma_hh);
      const hhRes = await hhReq.query(
        `SELECT hh.ma_hh, hh.ten_hh, hh.so_luong_ton, hh.ma_khu_vuc, hh.gia_nhap
         FROM hang_hoa hh
         WHERE hh.ma_hh = @maHh`
      );
      const product = hhRes.recordset[0];
      if (!product) {
        throw createAppError(`${rowLabel}: Hàng hóa (ma_hh=${line.ma_hh}) không tồn tại.`, 404);
      }

      // Kiểm tra đơn vị tính
      const dvReq = new sql.Request(transaction);
      dvReq.input('maDv', line.ma_dv);
      dvReq.input('maHh', line.ma_hh);
      const dvRes = await dvReq.query(
        `SELECT ma_dv, ten_dv, he_so_quy_doi, gia_ban
         FROM don_vi_tinh
         WHERE ma_dv = @maDv AND ma_hh = @maHh`
      );
      const unit = dvRes.recordset[0];
      if (!unit) {
        throw createAppError(
          `${rowLabel} (${product.ten_hh}): Đơn vị tính không hợp lệ.`,
          400
        );
      }

      const heSoQuyDoi = Number(unit.he_so_quy_doi || 1);
      const soLuongCoSo = soLuong * heSoQuyDoi;

      // Với XUAT_HUY_HET_HAN, nếu không truyền don_gia thì tự lấy giá nhập * hệ số quy đổi để ghi nhận thiệt hại
      if (loai_xuat === 'XUAT_HUY_HET_HAN') {
        const hasExplicitPrice =
          line.don_gia !== undefined && line.don_gia !== null && line.don_gia !== '';
        donGia = hasExplicitPrice
          ? Number(line.don_gia)
          : Math.round(Number(product.gia_nhap || 0) * heSoQuyDoi);
      }

      // Kiểm tra tồn kho tổng trước
      const tonKho = Number(product.so_luong_ton || 0);
      if (tonKho < soLuongCoSo) {
        throw createAppError(
          `Hàng hóa "${product.ten_hh}" không đủ tồn kho. ` +
          `Tồn hiện tại: ${tonKho} (đơn vị cơ sở), cần xuất: ${soLuongCoSo}.`,
          400
        );
      }

      const thanhTien = soLuong * donGia;
      tongTien += thanhTien;

      preparedLines.push({
        ma_hh: line.ma_hh,
        ten_hh: product.ten_hh,
        ma_dv: line.ma_dv,
        so_luong: soLuong,
        don_gia: donGia,
        thanh_tien: thanhTien,
        he_so_quy_doi: heSoQuyDoi,
        so_luong_co_so: soLuongCoSo,
        ma_ctpn_chi_dinh: line.ma_ctpn || null,
        ma_khu_vuc: product.ma_khu_vuc,
      });
    }

    // -------------------------------------------------------
    // 3. Kiểm tra tiền khách trả & ghi nợ (BAN_SI)
    // -------------------------------------------------------
    const tienKhachTraVal = loai_xuat === 'XUAT_SI' ? Number(tien_khach_tra || 0) : tongTien;
    const tienNo = tongTien - tienKhachTraVal;

    if (loai_xuat === 'XUAT_SI' && tienNo > 0 && !resolvedMaKh) {
      throw createAppError(
        'Khách hàng nợ tiền — vui lòng chọn hoặc nhập thông tin khách hàng để ghi nợ.',
        400
      );
    }
    if (loai_xuat === 'XUAT_SI' && tienNo > 0 && resolvedMaKh) {
      // Kiểm tra khách hàng nợ phải có SĐT hoặc địa chỉ
      const khInfoReq = new sql.Request(transaction);
      khInfoReq.input('maKh', resolvedMaKh);
      const khInfoRes = await khInfoReq.query(
        'SELECT so_dien_thoai, dia_chi FROM khach_hang WHERE ma_kh = @maKh'
      );
      const khInfo = khInfoRes.recordset[0] || {};
      const hasSdt = String(khInfo.so_dien_thoai || '').trim();
      const hasDiaChi = String(khInfo.dia_chi || '').trim();
      if (!hasSdt && !hasDiaChi) {
        throw createAppError(
          'Khách hàng còn nợ — vui lòng bổ sung SĐT hoặc địa chỉ để lưu hồ sơ ghi nợ.',
          400
        );
      }
    }

    // -------------------------------------------------------
    // 4. Tạo phiếu xuất
    // -------------------------------------------------------
    const ngayXuatStr = normalizeSqlDateTimeString(ngay_xuat);
    const insPxReq = new sql.Request(transaction);
    if (ngayXuatStr) {
      insPxReq.input('ngayXuat', sql.VarChar(25), ngayXuatStr);
    }
    insPxReq.input('loaiXuat', loai_xuat);
    insPxReq.input('tongTien', tongTien);
    insPxReq.input('ghiChu', ghi_chu ? String(ghi_chu).trim() : null);
    insPxReq.input('maNd', ma_nd);
    insPxReq.input('maKh', resolvedMaKh || null);

    const ngayXuatExpr = ngayXuatStr ? 'CONVERT(DATETIME, @ngayXuat, 120)' : 'GETDATE()';
    const pxResult = await insPxReq.query(
      `INSERT INTO phieu_xuat (ngay_xuat, loai_xuat, tong_tien, ghi_chu, ma_nd, ma_kh)
       OUTPUT INSERTED.ma_px
       VALUES (${ngayXuatExpr}, @loaiXuat, @tongTien, @ghiChu, @maNd, @maKh)`
    );
    const maPx = pxResult.recordset[0].ma_px;

    // -------------------------------------------------------
    // 5. Trừ tồn kho FEFO/FIFO + lưu chi tiết phiếu xuất
    // -------------------------------------------------------
    for (const item of preparedLines) {
      // Trừ từng lô theo FEFO → FIFO
      const deducted = await deductStockFEFO(
        transaction,
        item.ma_hh,
        item.so_luong_co_so,
        item.ten_hh,
        item.ma_ctpn_chi_dinh
      );

      // Lưu chi tiết phiếu xuất — mỗi lô trừ = 1 dòng hoặc gộp vào 1 dòng
      // Để đơn giản và hiển thị rõ: 1 dòng sản phẩm trong phiếu (chứa ma_ctpn của lô trừ đầu tiên)
      const maCtpnSaved = deducted.length > 0 ? deducted[0].ma_ctpn : null;

      const insCtReq = new sql.Request(transaction);
      insCtReq.input('soLuong', item.so_luong);
      insCtReq.input('donGia', item.don_gia);
      insCtReq.input('thanhTien', item.thanh_tien);
      insCtReq.input('maPx', maPx);
      insCtReq.input('maHh', item.ma_hh);
      insCtReq.input('maDv', item.ma_dv);
      insCtReq.input('maCtpn', maCtpnSaved);

      await insCtReq.query(
        `INSERT INTO chi_tiet_phieu_xuat (so_luong, don_gia, thanh_tien, ma_px, ma_hh, ma_dv, ma_ctpn)
         VALUES (@soLuong, @donGia, @thanhTien, @maPx, @maHh, @maDv, @maCtpn)`
      );

      // Giảm tồn kho tổng
      const updHhReq = new sql.Request(transaction);
      updHhReq.input('soLuongCoSo', item.so_luong_co_so);
      updHhReq.input('maHh', item.ma_hh);
      await updHhReq.query(
        `UPDATE hang_hoa
         SET so_luong_ton = so_luong_ton - @soLuongCoSo
         WHERE ma_hh = @maHh`
      );
    }

    // -------------------------------------------------------
    // 6. Ghi nợ vào bảng cong_no (nếu XUAT_SI có nợ)
    // -------------------------------------------------------
    if (loai_xuat === 'XUAT_SI' && tienNo > 0 && resolvedMaKh) {
      const insCnReq = new sql.Request(transaction);
      insCnReq.input('loai', 'NO');
      insCnReq.input('soTien', tienNo);
      insCnReq.input('ngayGhi', sql.DateTime, new Date());
      insCnReq.input('ghiChu', `Nợ từ phiếu xuất bán sỉ #${maPx}`);
      insCnReq.input('maKh', resolvedMaKh);
      insCnReq.input('maHd', maPx);
      await insCnReq.query(
        `INSERT INTO cong_no (loai, so_tien, ngay_ghi, ghi_chu, ma_kh, ma_hd)
         VALUES (@loai, @soTien, @ngayGhi, @ghiChu, @maKh, @maHd)`
      );
    }

    await transaction.commit();
    const detail = await getById(maPx);
    return {
      ...detail,
      tien_khach_tra: tienKhachTraVal,
      tien_thua: Math.max(0, tienKhachTraVal - tongTien),
      tien_no: Math.max(0, tienNo),
    };
  } catch (error) {
    await transaction.rollback().catch(() => {});
    throw error;
  }
}

module.exports = {
  getAll,
  getById,
  getReferenceData,
  create,
};
