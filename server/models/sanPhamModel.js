const { sql, getPool, query } = require('../config/db');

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

function mapProductRow(row, units = []) {
  const baseUnit = units.find((u) => u.la_don_vi_co_so) || units[0] || null;
  const conversionUnits = units.filter((u) => !u.la_don_vi_co_so);
  const coHanSuDung = Boolean(row.co_han_su_dung);

  return {
    ma_hh: row.ma_hh,
    ma_vach: row.ma_vach || '',
    ten_hh: row.ten_hh,
    so_luong_ton: Number(row.so_luong_ton || 0),
    ton_toi_thieu: Number(row.ton_toi_thieu || 0),
    muc_ton_toi_thieu: Number(row.ton_toi_thieu || 0),
    trang_thai: row.trang_thai,
    ma_loai: row.ma_loai,
    ten_loai: row.ten_loai,
    co_han_su_dung: coHanSuDung,
    loai_san_pham: coHanSuDung ? 'CO_HAN_SU_DUNG' : 'LAU_DAI',
    ma_khu_vuc: row.ma_khu_vuc,
    ten_khu_vuc: row.ten_khu_vuc,
    hinh_anh: row.hinh_anh || null,
    gia_nhap: Number(row.gia_nhap || 0),
    don_vi_co_so: baseUnit ? baseUnit.ten_dv : '',
    ma_dv_co_so: baseUnit ? baseUnit.ma_dv : null,
    don_gia: baseUnit ? baseUnit.gia_ban : 0,
    don_vi_quy_doi: conversionUnits,
    tat_ca_don_vi: units,
  };
}

/**
 * Lấy danh sách sản phẩm kèm tồn kho, loại hàng, khu vực kho và đơn vị quy đổi.
 */
async function getAll({ search = '', ma_loai = null, ma_khu_vuc = null, trang_thai = '' } = {}) {
  const conditions = [];
  const params = {};

  const keyword = String(search || '').trim();
  if (keyword) {
    conditions.push('(hh.ten_hh LIKE @keyword OR hh.ma_vach LIKE @keyword)');
    params.keyword = `%${keyword}%`;
  }

  if (ma_loai !== null && ma_loai !== undefined && ma_loai !== '') {
    conditions.push('hh.ma_loai = @maLoai');
    params.maLoai = Number(ma_loai);
  }

  if (ma_khu_vuc !== null && ma_khu_vuc !== undefined && ma_khu_vuc !== '') {
    conditions.push('hh.ma_khu_vuc = @maKhuVuc');
    params.maKhuVuc = Number(ma_khu_vuc);
  }

  const normalizedStatus = String(trang_thai || '').trim().toUpperCase();
  if (normalizedStatus === 'DANG_BAN' || normalizedStatus === 'NGUNG_BAN') {
    conditions.push('hh.trang_thai = @trangThai');
    params.trangThai = normalizedStatus;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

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
       hh.gia_nhap
     FROM hang_hoa hh
     INNER JOIN loai_hang lh ON lh.ma_loai = hh.ma_loai
     INNER JOIN khu_vuc_kho kv ON kv.ma_khu_vuc = hh.ma_khu_vuc
     ${whereClause}
     ORDER BY hh.ma_hh DESC`,
    params
  );

  const products = productResult.recordset;
  if (products.length === 0) {
    return [];
  }

  const unitsResult = await query(
    `SELECT ma_dv, ten_dv, he_so_quy_doi, gia_ban, la_don_vi_co_so, ma_hh
     FROM don_vi_tinh
     ORDER BY la_don_vi_co_so DESC, he_so_quy_doi ASC, ma_dv ASC`
  );

  const unitsByProduct = new Map();
  for (const row of unitsResult.recordset) {
    const mapped = mapUnitRow(row);
    if (!unitsByProduct.has(mapped.ma_hh)) {
      unitsByProduct.set(mapped.ma_hh, []);
    }
    unitsByProduct.get(mapped.ma_hh).push(mapped);
  }

  return products.map((row) => mapProductRow(row, unitsByProduct.get(row.ma_hh) || []));
}

/**
 * Lấy chi tiết 1 sản phẩm theo ma_hh.
 */
async function getById(maHh) {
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
       hh.gia_nhap
     FROM hang_hoa hh
     INNER JOIN loai_hang lh ON lh.ma_loai = hh.ma_loai
     INNER JOIN khu_vuc_kho kv ON kv.ma_khu_vuc = hh.ma_khu_vuc
     WHERE hh.ma_hh = @maHh`,
    { maHh }
  );

  const row = productResult.recordset[0];
  if (!row) return null;

  const unitsResult = await query(
    `SELECT ma_dv, ten_dv, he_so_quy_doi, gia_ban, la_don_vi_co_so, ma_hh
     FROM don_vi_tinh
     WHERE ma_hh = @maHh
     ORDER BY la_don_vi_co_so DESC, he_so_quy_doi ASC, ma_dv ASC`,
    { maHh }
  );

  const units = unitsResult.recordset.map(mapUnitRow);
  return mapProductRow(row, units);
}

/**
 * Kiểm tra trùng mã vạch (bỏ qua nếu mã vạch rỗng).
 */
async function findByBarcode(maVach, excludeId = null) {
  const normalized = String(maVach || '').trim();
  if (!normalized) return null;

  const params = { maVach: normalized };
  let excludeClause = '';
  if (excludeId !== null && excludeId !== undefined) {
    excludeClause = 'AND ma_hh <> @excludeId';
    params.excludeId = excludeId;
  }

  const result = await query(
    `SELECT TOP 1 ma_hh, ten_hh, ma_vach
     FROM hang_hoa
     WHERE LOWER(LTRIM(RTRIM(ma_vach))) = LOWER(@maVach) ${excludeClause}`,
    params
  );
  return result.recordset[0] || null;
}

/**
 * Kiểm tra tồn tại loại hàng và khu vực kho.
 */
async function checkForeignReferences(maLoai, maKhuVuc) {
  const result = await query(
    `SELECT
       (SELECT COUNT(*) FROM loai_hang WHERE ma_loai = @maLoai) AS hasLoai,
       (SELECT COUNT(*) FROM khu_vuc_kho WHERE ma_khu_vuc = @maKhuVuc) AS hasKhuVuc`,
    { maLoai, maKhuVuc }
  );
  const row = result.recordset[0] || {};
  return {
    hasLoai: Number(row.hasLoai || 0) > 0,
    hasKhuVuc: Number(row.hasKhuVuc || 0) > 0,
  };
}

/**
 * Thêm mới sản phẩm cùng đơn vị cơ sở và danh sách đơn vị quy đổi (trong transaction).
 */
async function create(data) {
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();

  try {
    const insertReq = new sql.Request(transaction);
    insertReq.input('maVach', data.ma_vach || null);
    insertReq.input('tenHh', data.ten_hh);
    insertReq.input('tonToiThieu', data.ton_toi_thieu);
    insertReq.input('trangThai', data.trang_thai);
    insertReq.input('maLoai', data.ma_loai);
    insertReq.input('maKhuVuc', data.ma_khu_vuc);
    insertReq.input('hinhAnh', data.hinh_anh || null);
    insertReq.input('giaNhap', data.gia_nhap);

    const productRes = await insertReq.query(
      `INSERT INTO hang_hoa (ma_vach, ten_hh, so_luong_ton, ton_toi_thieu, trang_thai, ma_loai, ma_khu_vuc, hinh_anh, gia_nhap)
       OUTPUT INSERTED.ma_hh
       VALUES (@maVach, @tenHh, 0, @tonToiThieu, @trangThai, @maLoai, @maKhuVuc, @hinhAnh, @giaNhap)`
    );
    const maHh = productRes.recordset[0].ma_hh;

    const baseUnitReq = new sql.Request(transaction);
    baseUnitReq.input('tenDv', data.don_vi_co_so);
    baseUnitReq.input('giaBan', data.don_gia);
    baseUnitReq.input('maHh', maHh);
    await baseUnitReq.query(
      `INSERT INTO don_vi_tinh (ten_dv, he_so_quy_doi, gia_ban, la_don_vi_co_so, ma_hh)
       VALUES (@tenDv, 1, @giaBan, 1, @maHh)`
    );

    for (const unit of data.don_vi_quy_doi || []) {
      const unitReq = new sql.Request(transaction);
      unitReq.input('tenDv', unit.ten_dv);
      unitReq.input('heSo', unit.he_so_quy_doi);
      unitReq.input('giaBan', unit.gia_ban);
      unitReq.input('maHh', maHh);
      await unitReq.query(
        `INSERT INTO don_vi_tinh (ten_dv, he_so_quy_doi, gia_ban, la_don_vi_co_so, ma_hh)
         VALUES (@tenDv, @heSo, @giaBan, 0, @maHh)`
      );
    }

    await transaction.commit();
    return getById(maHh);
  } catch (error) {
    await transaction.rollback().catch(() => {});
    throw error;
  }
}

/**
 * Cập nhật sản phẩm, đơn vị cơ sở và đồng bộ danh sách đơn vị quy đổi (trong transaction).
 */
async function update(maHh, data) {
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();

  try {
    const updateReq = new sql.Request(transaction);
    updateReq.input('maHh', maHh);
    updateReq.input('maVach', data.ma_vach || null);
    updateReq.input('tenHh', data.ten_hh);
    updateReq.input('tonToiThieu', data.ton_toi_thieu);
    updateReq.input('trangThai', data.trang_thai);
    updateReq.input('maLoai', data.ma_loai);
    updateReq.input('maKhuVuc', data.ma_khu_vuc);
    updateReq.input('hinhAnh', data.hinh_anh || null);
    updateReq.input('giaNhap', data.gia_nhap);

    await updateReq.query(
      `UPDATE hang_hoa
       SET ma_vach = @maVach,
           ten_hh = @tenHh,
           ton_toi_thieu = @tonToiThieu,
           trang_thai = @trangThai,
           ma_loai = @maLoai,
           ma_khu_vuc = @maKhuVuc,
           hinh_anh = @hinhAnh,
           gia_nhap = @giaNhap
       WHERE ma_hh = @maHh`
    );

    // Cập nhật đơn vị cơ sở
    const checkBaseReq = new sql.Request(transaction);
    checkBaseReq.input('maHh', maHh);
    const baseRes = await checkBaseReq.query(
      `SELECT TOP 1 ma_dv FROM don_vi_tinh WHERE ma_hh = @maHh AND la_don_vi_co_so = 1`
    );

    if (baseRes.recordset.length > 0) {
      const updBaseReq = new sql.Request(transaction);
      updBaseReq.input('maDv', baseRes.recordset[0].ma_dv);
      updBaseReq.input('tenDv', data.don_vi_co_so);
      updBaseReq.input('giaBan', data.don_gia);
      await updBaseReq.query(
        `UPDATE don_vi_tinh
         SET ten_dv = @tenDv, gia_ban = @giaBan, he_so_quy_doi = 1
         WHERE ma_dv = @maDv`
      );
    } else {
      const insBaseReq = new sql.Request(transaction);
      insBaseReq.input('tenDv', data.don_vi_co_so);
      insBaseReq.input('giaBan', data.don_gia);
      insBaseReq.input('maHh', maHh);
      await insBaseReq.query(
        `INSERT INTO don_vi_tinh (ten_dv, he_so_quy_doi, gia_ban, la_don_vi_co_so, ma_hh)
         VALUES (@tenDv, 1, @giaBan, 1, @maHh)`
      );
    }

    // Đồng bộ đơn vị quy đổi phụ nếu được truyền lên
    if (Array.isArray(data.don_vi_quy_doi)) {
      const existingUnitsReq = new sql.Request(transaction);
      existingUnitsReq.input('maHh', maHh);
      const existingUnitsRes = await existingUnitsReq.query(
        `SELECT ma_dv FROM don_vi_tinh WHERE ma_hh = @maHh AND la_don_vi_co_so = 0`
      );
      const existingIds = new Set(existingUnitsRes.recordset.map((r) => r.ma_dv));
      const keepIds = new Set();

      for (const unit of data.don_vi_quy_doi) {
        const unitId = Number(unit.ma_dv);
        if (Number.isInteger(unitId) && existingIds.has(unitId)) {
          keepIds.add(unitId);
          const updUnitReq = new sql.Request(transaction);
          updUnitReq.input('maDv', unitId);
          updUnitReq.input('tenDv', unit.ten_dv);
          updUnitReq.input('heSo', unit.he_so_quy_doi);
          updUnitReq.input('giaBan', unit.gia_ban);
          await updUnitReq.query(
            `UPDATE don_vi_tinh
             SET ten_dv = @tenDv, he_so_quy_doi = @heSo, gia_ban = @giaBan
             WHERE ma_dv = @maDv`
          );
        } else {
          const insUnitReq = new sql.Request(transaction);
          insUnitReq.input('tenDv', unit.ten_dv);
          insUnitReq.input('heSo', unit.he_so_quy_doi);
          insUnitReq.input('giaBan', unit.gia_ban);
          insUnitReq.input('maHh', maHh);
          await insUnitReq.query(
            `INSERT INTO don_vi_tinh (ten_dv, he_so_quy_doi, gia_ban, la_don_vi_co_so, ma_hh)
             VALUES (@tenDv, @heSo, @giaBan, 0, @maHh)`
          );
        }
      }

      for (const oldId of existingIds) {
        if (!keepIds.has(oldId)) {
          const delUnitReq = new sql.Request(transaction);
          delUnitReq.input('maDv', oldId);
          await delUnitReq.query(`DELETE FROM don_vi_tinh WHERE ma_dv = @maDv`);
        }
      }
    }

    await transaction.commit();
    return getById(maHh);
  } catch (error) {
    await transaction.rollback().catch(() => {});
    throw error;
  }
}

/**
 * Chuyển trạng thái sản phẩm (DANG_BAN / NGUNG_BAN).
 */
async function updateStatus(maHh, trangThai) {
  await query(
    `UPDATE hang_hoa
     SET trang_thai = @trangThai
     WHERE ma_hh = @maHh`,
    { maHh, trangThai }
  );
  return getById(maHh);
}

/**
 * Kiểm tra sản phẩm đã phát sinh giao dịch nhập/xuất/bán/đổi trả chưa.
 */
async function hasTransactions(maHh) {
  const result = await query(
    `SELECT
       (SELECT COUNT(*) FROM chi_tiet_phieu_nhap WHERE ma_hh = @maHh) +
       (SELECT COUNT(*) FROM chi_tiet_phieu_xuat WHERE ma_hh = @maHh) +
       (SELECT COUNT(*) FROM chi_tiet_hoa_don WHERE ma_hh = @maHh) +
       (SELECT COUNT(*) FROM phieu_doi_tra WHERE ma_hh_tra = @maHh OR ma_hh_doi = @maHh) AS total`,
    { maHh }
  );
  return Number(result.recordset[0]?.total || 0) > 0;
}

/**
 * Xóa sản phẩm: nếu đã phát sinh giao dịch thì soft-delete (NGUNG_BAN), ngược lại xóa cứng.
 */
async function remove(maHh) {
  const used = await hasTransactions(maHh);
  if (used) {
    const updated = await updateStatus(maHh, 'NGUNG_BAN');
    return { action: 'SOFT_DELETED', item: updated };
  }

  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    const delUnitsReq = new sql.Request(transaction);
    delUnitsReq.input('maHh', maHh);
    await delUnitsReq.query(`DELETE FROM don_vi_tinh WHERE ma_hh = @maHh`);

    const delProdReq = new sql.Request(transaction);
    delProdReq.input('maHh', maHh);
    await delProdReq.query(`DELETE FROM hang_hoa WHERE ma_hh = @maHh`);

    await transaction.commit();
    return { action: 'HARD_DELETED', item: null };
  } catch (error) {
    await transaction.rollback().catch(() => {});
    throw error;
  }
}

/**
 * Thêm 1 đơn vị quy đổi phụ cho sản phẩm.
 */
async function addUnit(maHh, { ten_dv, he_so_quy_doi, gia_ban }) {
  const result = await query(
    `INSERT INTO don_vi_tinh (ten_dv, he_so_quy_doi, gia_ban, la_don_vi_co_so, ma_hh)
     OUTPUT INSERTED.ma_dv, INSERTED.ten_dv, INSERTED.he_so_quy_doi, INSERTED.gia_ban, INSERTED.la_don_vi_co_so, INSERTED.ma_hh
     VALUES (@tenDv, @heSo, @giaBan, 0, @maHh)`,
    {
      tenDv: ten_dv,
      heSo: he_so_quy_doi,
      giaBan: gia_ban,
      maHh,
    }
  );
  return mapUnitRow(result.recordset[0]);
}

/**
 * Lấy thông tin 1 đơn vị tính theo ma_dv và ma_hh.
 */
async function getUnitById(maHh, maDv) {
  const result = await query(
    `SELECT ma_dv, ten_dv, he_so_quy_doi, gia_ban, la_don_vi_co_so, ma_hh
     FROM don_vi_tinh
     WHERE ma_hh = @maHh AND ma_dv = @maDv`,
    { maHh, maDv }
  );
  const row = result.recordset[0];
  return row ? mapUnitRow(row) : null;
}

/**
 * Cập nhật đơn vị quy đổi.
 */
async function updateUnit(maHh, maDv, { ten_dv, he_so_quy_doi, gia_ban }) {
  const result = await query(
    `UPDATE don_vi_tinh
     SET ten_dv = @tenDv,
         he_so_quy_doi = @heSo,
         gia_ban = @giaBan
     OUTPUT INSERTED.ma_dv, INSERTED.ten_dv, INSERTED.he_so_quy_doi, INSERTED.gia_ban, INSERTED.la_don_vi_co_so, INSERTED.ma_hh
     WHERE ma_hh = @maHh AND ma_dv = @maDv`,
    {
      maHh,
      maDv,
      tenDv: ten_dv,
      heSo: he_so_quy_doi,
      giaBan: gia_ban,
    }
  );
  const row = result.recordset[0];
  return row ? mapUnitRow(row) : null;
}

/**
 * Xóa đơn vị quy đổi phụ.
 */
async function removeUnit(maHh, maDv) {
  const result = await query(
    `DELETE FROM don_vi_tinh
     WHERE ma_hh = @maHh AND ma_dv = @maDv AND la_don_vi_co_so = 0`,
    { maHh, maDv }
  );
  return (result.rowsAffected?.[0] || 0) > 0;
}

module.exports = {
  getAll,
  getById,
  findByBarcode,
  checkForeignReferences,
  create,
  update,
  updateStatus,
  hasTransactions,
  remove,
  addUnit,
  getUnitById,
  updateUnit,
  removeUnit,
};
