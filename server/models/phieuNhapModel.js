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

function generateInternalBarcode() {
  const ts = String(Date.now()).slice(-7);
  const rand = String(Math.floor(100 + Math.random() * 900));
  return `893${ts}${rand}`;
}

function roundToNearestThousand(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num) || num <= 0) return 0;
  if (num < 1000) return Math.round(num);
  return Math.round(num / 1000) * 1000;
}

/**
 * Lấy danh sách phiếu nhập kho (hỗ trợ tìm kiếm mã phiếu / ghi chú, lọc NCC, lọc khoảng ngày).
 */
async function getAll({ search = '', ma_ncc = null, tu_ngay = '', den_ngay = '' } = {}) {
  const conditions = [];
  const params = {};

  const keyword = String(search || '').trim();
  if (keyword) {
    conditions.push(
      '(CAST(pn.ma_pn AS VARCHAR(20)) LIKE @keyword OR pn.ghi_chu LIKE @keyword OR ncc.ten_ncc LIKE @keyword)'
    );
    params.keyword = `%${keyword}%`;
  }

  if (ma_ncc !== null && ma_ncc !== undefined && ma_ncc !== '') {
    conditions.push('pn.ma_ncc = @maNcc');
    params.maNcc = Number(ma_ncc);
  }

  if (tu_ngay) {
    conditions.push('CAST(pn.ngay_nhap AS DATE) >= @tuNgay');
    params.tuNgay = tu_ngay;
  }

  if (den_ngay) {
    conditions.push('CAST(pn.ngay_nhap AS DATE) <= @denNgay');
    params.denNgay = den_ngay;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const result = await query(
    `SELECT
       pn.ma_pn,
       pn.ngay_nhap,
       pn.tong_tien,
       pn.ghi_chu,
       pn.ma_ncc,
       ncc.ten_ncc,
       ncc.so_dien_thoai AS sdt_ncc,
       pn.ma_nd,
       nd.ho_ten AS nguoi_lap,
       COUNT(ct.ma_ctpn) AS so_mat_hang,
       ISNULL(SUM(ct.so_luong), 0) AS tong_so_luong_nhap,
       ISNULL(SUM(ct.so_luong_con_lai), 0) AS tong_con_lai_co_so
     FROM phieu_nhap pn
     INNER JOIN nha_cung_cap ncc ON ncc.ma_ncc = pn.ma_ncc
     LEFT JOIN nguoi_dung nd ON nd.ma_nd = pn.ma_nd
     LEFT JOIN chi_tiet_phieu_nhap ct ON ct.ma_pn = pn.ma_pn
     ${whereClause}
     GROUP BY
       pn.ma_pn,
       pn.ngay_nhap,
       pn.tong_tien,
       pn.ghi_chu,
       pn.ma_ncc,
       ncc.ten_ncc,
       ncc.so_dien_thoai,
       pn.ma_nd,
       nd.ho_ten
     ORDER BY pn.ngay_nhap DESC, pn.ma_pn DESC`,
    params
  );

  return result.recordset.map((row) => ({
    ma_pn: row.ma_pn,
    ngay_nhap: row.ngay_nhap,
    tong_tien: Number(row.tong_tien || 0),
    ghi_chu: row.ghi_chu || '',
    ma_ncc: row.ma_ncc,
    ten_ncc: row.ten_ncc,
    sdt_ncc: row.sdt_ncc || '',
    ma_nd: row.ma_nd,
    nguoi_lap: row.nguoi_lap || 'Chủ cửa hàng',
    so_mat_hang: Number(row.so_mat_hang || 0),
    tong_so_luong_nhap: Number(row.tong_so_luong_nhap || 0),
    tong_con_lai_co_so: Number(row.tong_con_lai_co_so || 0),
  }));
}

/**
 * Xem chi tiết 1 phiếu nhập kho kèm danh sách từng lô hàng đã nhập.
 */
async function getById(maPn) {
  const headerResult = await query(
    `SELECT
       pn.ma_pn,
       pn.ngay_nhap,
       pn.tong_tien,
       pn.ghi_chu,
       pn.ma_ncc,
       ncc.ten_ncc,
       ncc.so_dien_thoai AS sdt_ncc,
       ncc.dia_chi AS dia_chi_ncc,
       pn.ma_nd,
       nd.ho_ten AS nguoi_lap
     FROM phieu_nhap pn
     INNER JOIN nha_cung_cap ncc ON ncc.ma_ncc = pn.ma_ncc
     LEFT JOIN nguoi_dung nd ON nd.ma_nd = pn.ma_nd
     WHERE pn.ma_pn = @maPn`,
    { maPn }
  );

  const header = headerResult.recordset[0];
  if (!header) return null;

  const detailResult = await query(
    `SELECT
       ct.ma_ctpn,
       ct.ma_hh,
       hh.ten_hh,
       hh.ma_vach,
       ct.ma_dv,
       dv.ten_dv,
       dv.he_so_quy_doi,
       ct.so_luong,
       ct.gia_nhap,
       ct.han_su_dung,
       ct.so_luong_con_lai,
       hh.ma_khu_vuc,
       kv.ten_khu_vuc,
       lh.co_han_su_dung,
       base_dv.ten_dv AS don_vi_co_so
     FROM chi_tiet_phieu_nhap ct
     INNER JOIN hang_hoa hh ON hh.ma_hh = ct.ma_hh
     INNER JOIN don_vi_tinh dv ON dv.ma_dv = ct.ma_dv
     INNER JOIN khu_vuc_kho kv ON kv.ma_khu_vuc = hh.ma_khu_vuc
     INNER JOIN loai_hang lh ON lh.ma_loai = hh.ma_loai
     OUTER APPLY (
       SELECT TOP 1 ten_dv
       FROM don_vi_tinh
       WHERE ma_hh = hh.ma_hh AND la_don_vi_co_so = 1
     ) base_dv
     WHERE ct.ma_pn = @maPn
     ORDER BY ct.ma_ctpn ASC`,
    { maPn }
  );

  const chiTiet = detailResult.recordset.map((row) => {
    const soLuong = Number(row.so_luong || 0);
    const giaNhap = Number(row.gia_nhap || 0);
    return {
      ma_ctpn: row.ma_ctpn,
      ma_hh: row.ma_hh,
      ten_hh: row.ten_hh,
      ma_vach: row.ma_vach || '',
      ma_dv: row.ma_dv,
      ten_dv: row.ten_dv,
      he_so_quy_doi: Number(row.he_so_quy_doi || 1),
      so_luong: soLuong,
      gia_nhap: giaNhap,
      thanh_tien: soLuong * giaNhap,
      han_su_dung: row.han_su_dung,
      so_luong_con_lai: Number(row.so_luong_con_lai || 0),
      ma_khu_vuc: row.ma_khu_vuc,
      ten_khu_vuc: row.ten_khu_vuc,
      co_han_su_dung: Boolean(row.co_han_su_dung),
      don_vi_co_so: row.don_vi_co_so || row.ten_dv,
    };
  });

  return {
    ma_pn: header.ma_pn,
    ngay_nhap: header.ngay_nhap,
    tong_tien: Number(header.tong_tien || 0),
    ghi_chu: header.ghi_chu || '',
    ma_ncc: header.ma_ncc,
    ten_ncc: header.ten_ncc,
    sdt_ncc: header.sdt_ncc || '',
    dia_chi_ncc: header.dia_chi_ncc || '',
    ma_nd: header.ma_nd,
    nguoi_lap: header.nguoi_lap || 'Chủ cửa hàng',
    chi_tiet: chiTiet,
  };
}

/**
 * Lấy dữ liệu danh mục phục vụ đối chiếu khi đọc hóa đơn PDF.
 */
async function getReferenceDataForPdf() {
  const [nccRes, hhRes, dvRes] = await Promise.all([
    query(
      `SELECT ma_ncc, ten_ncc, so_dien_thoai, dia_chi, san_pham_thuong_hieu, nhom_hang
       FROM nha_cung_cap
       ORDER BY ma_ncc ASC`
    ),
    query(
      `SELECT hh.ma_hh, hh.ma_vach, hh.ten_hh, hh.ma_khu_vuc, hh.ma_loai, lh.co_han_su_dung, hh.gia_nhap, hh.trang_thai
       FROM hang_hoa hh
       INNER JOIN loai_hang lh ON lh.ma_loai = hh.ma_loai
       ORDER BY hh.ma_hh ASC`
    ),
    query(
      `SELECT ma_dv, ten_dv, he_so_quy_doi, gia_ban, la_don_vi_co_so, ma_hh
       FROM don_vi_tinh
       ORDER BY la_don_vi_co_so DESC, he_so_quy_doi ASC, ma_dv ASC`
    ),
  ]);

  return {
    suppliers: nccRes.recordset,
    products: hhRes.recordset,
    units: dvRes.recordset.map((u) => ({
      ma_dv: u.ma_dv,
      ten_dv: u.ten_dv,
      he_so_quy_doi: Number(u.he_so_quy_doi || 1),
      gia_ban: Number(u.gia_ban || 0),
      la_don_vi_co_so: Boolean(u.la_don_vi_co_so),
      ma_hh: u.ma_hh,
    })),
  };
}

/**
 * Tìm hoặc tạo mới nhà cung cấp trong SQL Transaction.
 */
async function resolveSupplierInTransaction(transaction, { ma_ncc, new_ncc }) {
  if (ma_ncc) {
    const nccReq = new sql.Request(transaction);
    nccReq.input('maNcc', ma_ncc);
    const nccRes = await nccReq.query('SELECT ma_ncc FROM nha_cung_cap WHERE ma_ncc = @maNcc');
    if (nccRes.recordset.length === 0) {
      throw createAppError('Nhà cung cấp không tồn tại.', 404);
    }
    return { maNcc: nccRes.recordset[0].ma_ncc, createdNewSupplier: false };
  }

  if (!new_ncc || !new_ncc.ten_ncc) {
    throw createAppError('Vui lòng chọn nhà cung cấp hoặc nhập thông tin nhà cung cấp mới.', 400);
  }

  // Nếu tên NCC đã tồn tại (không phân biệt hoa thường), tái sử dụng để tránh trùng lặp
  const findReq = new sql.Request(transaction);
  findReq.input('tenNcc', new_ncc.ten_ncc);
  const existingRes = await findReq.query(
    `SELECT TOP 1 ma_ncc FROM nha_cung_cap WHERE LOWER(LTRIM(RTRIM(ten_ncc))) = LOWER(LTRIM(RTRIM(@tenNcc)))`
  );
  if (existingRes.recordset.length > 0) {
    return { maNcc: existingRes.recordset[0].ma_ncc, createdNewSupplier: false };
  }

  const insertNccReq = new sql.Request(transaction);
  insertNccReq.input('tenNcc', new_ncc.ten_ncc);
  insertNccReq.input('soDienThoai', new_ncc.so_dien_thoai || null);
  insertNccReq.input('diaChi', new_ncc.dia_chi || null);
  insertNccReq.input('sanPhamThuongHieu', new_ncc.san_pham_thuong_hieu || null);
  insertNccReq.input('nhomHang', new_ncc.nhom_hang || 'Khác');

  const inserted = await insertNccReq.query(
    `INSERT INTO nha_cung_cap (ten_ncc, so_dien_thoai, dia_chi, san_pham_thuong_hieu, nhom_hang)
     OUTPUT INSERTED.ma_ncc
     VALUES (@tenNcc, @soDienThoai, @diaChi, @sanPhamThuongHieu, @nhomHang)`
  );

  return { maNcc: inserted.recordset[0].ma_ncc, createdNewSupplier: true };
}

/**
 * Tạo mới sản phẩm + đơn vị tính ngay trong SQL Transaction khi nhập kho dòng hàng mới từ PDF.
 */
async function createProductInTransaction(transaction, line, rowLabel) {
  const np = line.new_product;

  // Kiểm tra loại hàng
  const loaiReq = new sql.Request(transaction);
  loaiReq.input('maLoai', np.ma_loai);
  const loaiRes = await loaiReq.query(
    'SELECT ma_loai, co_han_su_dung FROM loai_hang WHERE ma_loai = @maLoai'
  );
  const loai = loaiRes.recordset[0];
  if (!loai) {
    throw createAppError(`${rowLabel}: Loại hàng không tồn tại.`, 404);
  }

  // Kiểm tra khu vực kho
  const targetKhuVuc = line.ma_khu_vuc || np.ma_khu_vuc;
  const areaReq = new sql.Request(transaction);
  areaReq.input('maKhuVuc', targetKhuVuc);
  const areaRes = await areaReq.query(
    'SELECT ma_khu_vuc FROM khu_vuc_kho WHERE ma_khu_vuc = @maKhuVuc'
  );
  if (areaRes.recordset.length === 0) {
    throw createAppError(`${rowLabel}: Khu vực kho không tồn tại.`, 404);
  }

  const coHsd = Boolean(loai.co_han_su_dung);
  let hanSuDungValue = null;
  if (coHsd) {
    if (!line.han_su_dung) {
      throw createAppError(
        `${rowLabel} (${np.ten_hh}): Sản phẩm thuộc nhóm có hạn sử dụng, vui lòng nhập hạn sử dụng.`,
        400
      );
    }
    hanSuDungValue = line.han_su_dung;
  }

  // Mã vạch: kiểm tra trùng nếu người dùng tự nhập, ngược lại tự sinh mã duy nhất
  let finalBarcode = np.ma_vach ? String(np.ma_vach).trim() : '';
  if (finalBarcode) {
    const dupReq = new sql.Request(transaction);
    dupReq.input('maVach', finalBarcode);
    const dupRes = await dupReq.query(
      'SELECT TOP 1 ma_hh FROM hang_hoa WHERE LOWER(LTRIM(RTRIM(ma_vach))) = LOWER(@maVach)'
    );
    if (dupRes.recordset.length > 0) {
      throw createAppError(`${rowLabel} (${np.ten_hh}): Mã vạch "${finalBarcode}" đã tồn tại.`, 409);
    }
  } else {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const candidate = generateInternalBarcode();
      const chkReq = new sql.Request(transaction);
      chkReq.input('maVach', candidate);
      const chkRes = await chkReq.query('SELECT TOP 1 ma_hh FROM hang_hoa WHERE ma_vach = @maVach');
      if (chkRes.recordset.length === 0) {
        finalBarcode = candidate;
        break;
      }
    }
  }

  // INSERT hang_hoa với so_luong_ton = 0 (sẽ được cộng dồn ở bước lưu lô để đồng nhất)
  const insHhReq = new sql.Request(transaction);
  insHhReq.input('maVach', finalBarcode || null);
  insHhReq.input('tenHh', np.ten_hh);
  insHhReq.input('tonToiThieu', Number(np.ton_toi_thieu || 0));
  insHhReq.input('maLoai', np.ma_loai);
  insHhReq.input('maKhuVuc', targetKhuVuc);
  insHhReq.input('giaNhap', Number(line.gia_nhap));

  const hhRes = await insHhReq.query(
    `INSERT INTO hang_hoa (ma_vach, ten_hh, so_luong_ton, ton_toi_thieu, trang_thai, ma_loai, ma_khu_vuc, hinh_anh, gia_nhap)
     OUTPUT INSERTED.ma_hh
     VALUES (@maVach, @tenHh, 0, @tonToiThieu, 'DANG_BAN', @maLoai, @maKhuVuc, NULL, @giaNhap)`
  );
  const maHh = hhRes.recordset[0].ma_hh;

  const heSo = Number(np.he_so_quy_doi || 1);
  const giaBanNhap = Number(np.gia_ban);
  let maDvForImport = null;

  if (heSo <= 1) {
    const dvReq = new sql.Request(transaction);
    dvReq.input('tenDv', np.don_vi_nhap);
    dvReq.input('giaBan', giaBanNhap);
    dvReq.input('maHh', maHh);
    const dvRes = await dvReq.query(
      `INSERT INTO don_vi_tinh (ten_dv, he_so_quy_doi, gia_ban, la_don_vi_co_so, ma_hh)
       OUTPUT INSERTED.ma_dv
       VALUES (@tenDv, 1, @giaBan, 1, @maHh)`
    );
    maDvForImport = dvRes.recordset[0].ma_dv;
  } else {
    let baseUnitName = String(np.don_vi_co_so || 'Cái').trim() || 'Cái';
    if (baseUnitName.toLowerCase() === np.don_vi_nhap.toLowerCase()) {
      baseUnitName = `${baseUnitName} (Lẻ)`.slice(0, 30);
    }
    const baseSellPrice =
      np.gia_ban_co_so !== undefined && np.gia_ban_co_so !== null && Number.isFinite(Number(np.gia_ban_co_so))
        ? Number(np.gia_ban_co_so)
        : roundToNearestThousand(giaBanNhap / heSo);

    const baseDvReq = new sql.Request(transaction);
    baseDvReq.input('tenDv', baseUnitName);
    baseDvReq.input('giaBan', baseSellPrice);
    baseDvReq.input('maHh', maHh);
    await baseDvReq.query(
      `INSERT INTO don_vi_tinh (ten_dv, he_so_quy_doi, gia_ban, la_don_vi_co_so, ma_hh)
       VALUES (@tenDv, 1, @giaBan, 1, @maHh)`
    );

    const importDvReq = new sql.Request(transaction);
    importDvReq.input('tenDv', np.don_vi_nhap);
    importDvReq.input('heSo', heSo);
    importDvReq.input('giaBan', giaBanNhap);
    importDvReq.input('maHh', maHh);
    const importDvRes = await importDvReq.query(
      `INSERT INTO don_vi_tinh (ten_dv, he_so_quy_doi, gia_ban, la_don_vi_co_so, ma_hh)
       OUTPUT INSERTED.ma_dv
       VALUES (@tenDv, @heSo, @giaBan, 0, @maHh)`
    );
    maDvForImport = importDvRes.recordset[0].ma_dv;
  }

  return {
    ma_hh: maHh,
    ma_dv: maDvForImport,
    he_so_quy_doi: heSo,
    han_su_dung: hanSuDungValue,
    ma_khu_vuc: targetKhuVuc,
  };
}

/**
 * Tạo phiếu nhập kho mới trong SQL Transaction:
 * - Hỗ trợ tự động tạo mới nhà cung cấp (new_ncc) nếu chưa có
 * - Hỗ trợ tự động khởi tạo sản phẩm mới (hang_hoa + don_vi_tinh) cho các dòng chưa có trong danh mục
 * - Kiểm tra ràng buộc HSD theo loai_hang.co_han_su_dung
 * - Quy đổi số lượng sang đơn vị cơ sở: so_luong_co_so = so_luong * he_so_quy_doi
 * - Ghi lô vào chi_tiet_phieu_nhap (so_luong_con_lai = so_luong_co_so)
 * - Cộng dồn hang_hoa.so_luong_ton, cập nhật hang_hoa.gia_nhap (nếu > 0) và ma_khu_vuc
 */
async function create({ ma_ncc = null, new_ncc = null, ma_nd, ngay_nhap, ghi_chu, chi_tiet }) {
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();

  try {
    // 1. Tìm hoặc tạo mới nhà cung cấp
    const { maNcc, createdNewSupplier } = await resolveSupplierInTransaction(transaction, {
      ma_ncc,
      new_ncc,
    });

    // 2. Chuẩn bị & xác thực từng dòng (bao gồm tự tạo sản phẩm mới nếu có)
    const preparedLines = [];
    const createdProductIds = [];
    let tongTien = 0;

    for (let index = 0; index < chi_tiet.length; index += 1) {
      const line = chi_tiet[index];
      const rowLabel = `Dòng ${index + 1}`;
      const soLuong = Number(line.so_luong);
      const giaNhap = Number(line.gia_nhap);

      let resolvedLine;
      if (line.tao_moi && line.new_product) {
        resolvedLine = await createProductInTransaction(transaction, line, rowLabel);
        createdProductIds.push(resolvedLine.ma_hh);
      } else {
        const prodReq = new sql.Request(transaction);
        prodReq.input('maHh', line.ma_hh);
        const prodRes = await prodReq.query(
          `SELECT hh.ma_hh, hh.ten_hh, hh.ma_khu_vuc, lh.co_han_su_dung
           FROM hang_hoa hh
           INNER JOIN loai_hang lh ON lh.ma_loai = hh.ma_loai
           WHERE hh.ma_hh = @maHh`
        );
        const product = prodRes.recordset[0];
        if (!product) {
          throw createAppError(`${rowLabel}: Sản phẩm (ma_hh=${line.ma_hh}) không tồn tại.`, 404);
        }

        const unitReq = new sql.Request(transaction);
        unitReq.input('maDv', line.ma_dv);
        unitReq.input('maHh', line.ma_hh);
        const unitRes = await unitReq.query(
          `SELECT ma_dv, ten_dv, he_so_quy_doi
           FROM don_vi_tinh
           WHERE ma_dv = @maDv AND ma_hh = @maHh`
        );
        const unit = unitRes.recordset[0];
        if (!unit) {
          throw createAppError(
            `${rowLabel} (${product.ten_hh}): Đơn vị tính không hợp lệ cho sản phẩm này.`,
            400
          );
        }

        let targetKhuVuc = product.ma_khu_vuc;
        if (line.ma_khu_vuc) {
          const areaReq = new sql.Request(transaction);
          areaReq.input('maKhuVuc', line.ma_khu_vuc);
          const areaRes = await areaReq.query(
            'SELECT ma_khu_vuc FROM khu_vuc_kho WHERE ma_khu_vuc = @maKhuVuc'
          );
          if (areaRes.recordset.length === 0) {
            throw createAppError(`${rowLabel} (${product.ten_hh}): Khu vực kho không tồn tại.`, 404);
          }
          targetKhuVuc = line.ma_khu_vuc;
        }

        const coHsd = Boolean(product.co_han_su_dung);
        let hanSuDungValue = null;
        if (coHsd) {
          if (!line.han_su_dung) {
            throw createAppError(
              `${rowLabel} (${product.ten_hh}): Sản phẩm thuộc nhóm có hạn sử dụng, vui lòng nhập hạn sử dụng.`,
              400
            );
          }
          hanSuDungValue = line.han_su_dung;
        }

        resolvedLine = {
          ma_hh: line.ma_hh,
          ma_dv: line.ma_dv,
          he_so_quy_doi: Number(unit.he_so_quy_doi || 1),
          han_su_dung: hanSuDungValue,
          ma_khu_vuc: targetKhuVuc,
        };
      }

      const soLuongCoSo = soLuong * resolvedLine.he_so_quy_doi;
      const thanhTien = soLuong * giaNhap;
      tongTien += thanhTien;

      preparedLines.push({
        ma_hh: resolvedLine.ma_hh,
        ma_dv: resolvedLine.ma_dv,
        so_luong: soLuong,
        gia_nhap: giaNhap,
        han_su_dung: resolvedLine.han_su_dung,
        so_luong_co_so: soLuongCoSo,
        ma_khu_vuc: resolvedLine.ma_khu_vuc,
      });
    }

    // 3. Tạo phiếu nhập kho
    const ngayNhapStr = normalizeSqlDateTimeString(ngay_nhap);
    const insertPnReq = new sql.Request(transaction);
    if (ngayNhapStr) {
      insertPnReq.input('ngayNhap', sql.VarChar(25), ngayNhapStr);
    }
    insertPnReq.input('tongTien', tongTien);
    insertPnReq.input('ghiChu', ghi_chu || null);
    insertPnReq.input('maNcc', maNcc);
    insertPnReq.input('maNd', ma_nd);

    const ngayNhapExpr = ngayNhapStr ? 'CONVERT(DATETIME, @ngayNhap, 120)' : 'GETDATE()';
    const pnResult = await insertPnReq.query(
      `INSERT INTO phieu_nhap (ngay_nhap, tong_tien, ghi_chu, ma_ncc, ma_nd)
       OUTPUT INSERTED.ma_pn
       VALUES (${ngayNhapExpr}, @tongTien, @ghiChu, @maNcc, @maNd)`
    );
    const maPn = pnResult.recordset[0].ma_pn;

    // 4. Lưu từng lô chi tiết & cộng dồn tồn kho + cập nhật giá nhập + phân khu
    for (const item of preparedLines) {
      const insCtReq = new sql.Request(transaction);
      insCtReq.input('soLuong', item.so_luong);
      insCtReq.input('giaNhap', item.gia_nhap);
      insCtReq.input('hanSuDung', sql.Date, item.han_su_dung);
      insCtReq.input('soLuongConLai', item.so_luong_co_so);
      insCtReq.input('maPn', maPn);
      insCtReq.input('maHh', item.ma_hh);
      insCtReq.input('maDv', item.ma_dv);

      await insCtReq.query(
        `INSERT INTO chi_tiet_phieu_nhap (so_luong, gia_nhap, han_su_dung, so_luong_con_lai, ma_pn, ma_hh, ma_dv)
         VALUES (@soLuong, @giaNhap, @hanSuDung, @soLuongConLai, @maPn, @maHh, @maDv)`
      );

      const updHhReq = new sql.Request(transaction);
      updHhReq.input('soLuongCoSo', item.so_luong_co_so);
      updHhReq.input('giaNhap', item.gia_nhap);
      updHhReq.input('maKhuVuc', item.ma_khu_vuc);
      updHhReq.input('maHh', item.ma_hh);

      await updHhReq.query(
        `UPDATE hang_hoa
         SET so_luong_ton = ISNULL(so_luong_ton, 0) + @soLuongCoSo,
             gia_nhap = CASE WHEN @giaNhap > 0 THEN @giaNhap ELSE gia_nhap END,
             ma_khu_vuc = @maKhuVuc
         WHERE ma_hh = @maHh`
      );
    }

    await transaction.commit();
    const detail = await getById(maPn);
    return {
      ...detail,
      created_new_supplier: createdNewSupplier,
      created_product_ids: createdProductIds,
    };
  } catch (error) {
    await transaction.rollback().catch(() => {});
    throw error;
  }
}

module.exports = {
  getAll,
  getById,
  getReferenceDataForPdf,
  create,
};
