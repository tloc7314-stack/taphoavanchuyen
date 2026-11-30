const { query } = require('../config/db');

/**
 * Lấy danh sách khu vực kho (kèm số lượng mặt hàng đang gán), hỗ trợ tìm kiếm theo tên hoặc mô tả.
 */
async function getAll(search = '') {
  const keyword = String(search || '').trim();
  const params = {};
  let whereClause = '';

  if (keyword) {
    whereClause = 'WHERE kv.ten_khu_vuc LIKE @keyword OR kv.mo_ta LIKE @keyword';
    params.keyword = `%${keyword}%`;
  }

  const result = await query(
    `SELECT
       kv.ma_khu_vuc,
       kv.ten_khu_vuc,
       kv.mo_ta,
       COUNT(hh.ma_hh) AS so_hang_hoa
     FROM khu_vuc_kho kv
     LEFT JOIN hang_hoa hh ON hh.ma_khu_vuc = kv.ma_khu_vuc
     ${whereClause}
     GROUP BY kv.ma_khu_vuc, kv.ten_khu_vuc, kv.mo_ta
     ORDER BY kv.ma_khu_vuc DESC`,
    params
  );

  return result.recordset;
}

/**
 * Tìm khu vực kho theo ma_khu_vuc.
 */
async function getById(maKhuVuc) {
  const result = await query(
    `SELECT
       kv.ma_khu_vuc,
       kv.ten_khu_vuc,
       kv.mo_ta,
       COUNT(hh.ma_hh) AS so_hang_hoa
     FROM khu_vuc_kho kv
     LEFT JOIN hang_hoa hh ON hh.ma_khu_vuc = kv.ma_khu_vuc
     WHERE kv.ma_khu_vuc = @maKhuVuc
     GROUP BY kv.ma_khu_vuc, kv.ten_khu_vuc, kv.mo_ta`,
    { maKhuVuc }
  );
  return result.recordset[0] || null;
}

/**
 * Kiểm tra trùng tên khu vực kho.
 */
async function findByName(tenKhuVuc, excludeId = null) {
  const params = { tenKhuVuc: String(tenKhuVuc || '').trim() };
  let excludeClause = '';
  if (excludeId !== null && excludeId !== undefined) {
    excludeClause = 'AND ma_khu_vuc <> @excludeId';
    params.excludeId = excludeId;
  }

  const result = await query(
    `SELECT TOP 1 ma_khu_vuc, ten_khu_vuc
     FROM khu_vuc_kho
     WHERE LOWER(LTRIM(RTRIM(ten_khu_vuc))) = LOWER(@tenKhuVuc) ${excludeClause}`,
    params
  );
  return result.recordset[0] || null;
}

/**
 * Thêm mới khu vực kho.
 */
async function create({ ten_khu_vuc, mo_ta }) {
  const result = await query(
    `INSERT INTO khu_vuc_kho (ten_khu_vuc, mo_ta)
     OUTPUT INSERTED.ma_khu_vuc, INSERTED.ten_khu_vuc, INSERTED.mo_ta
     VALUES (@tenKhuVuc, @moTa)`,
    {
      tenKhuVuc: ten_khu_vuc,
      moTa: mo_ta || null,
    }
  );
  return result.recordset[0];
}

/**
 * Cập nhật thông tin khu vực kho.
 */
async function update(maKhuVuc, { ten_khu_vuc, mo_ta }) {
  const result = await query(
    `UPDATE khu_vuc_kho
     SET ten_khu_vuc = @tenKhuVuc,
         mo_ta = @moTa
     OUTPUT INSERTED.ma_khu_vuc, INSERTED.ten_khu_vuc, INSERTED.mo_ta
     WHERE ma_khu_vuc = @maKhuVuc`,
    {
      maKhuVuc,
      tenKhuVuc: ten_khu_vuc,
      moTa: mo_ta || null,
    }
  );
  return result.recordset[0] || null;
}

/**
 * Đếm số hàng hóa đang liên kết với khu vực kho để kiểm tra ràng buộc trước khi xóa.
 */
async function countRelatedProducts(maKhuVuc) {
  const result = await query(
    `SELECT COUNT(*) AS total
     FROM hang_hoa
     WHERE ma_khu_vuc = @maKhuVuc`,
    { maKhuVuc }
  );
  return Number(result.recordset[0]?.total || 0);
}

/**
 * Xóa khu vực kho theo ma_khu_vuc.
 */
async function remove(maKhuVuc) {
  const result = await query(
    `DELETE FROM khu_vuc_kho
     WHERE ma_khu_vuc = @maKhuVuc`,
    { maKhuVuc }
  );
  return (result.rowsAffected?.[0] || 0) > 0;
}

module.exports = {
  getAll,
  getById,
  findByName,
  create,
  update,
  countRelatedProducts,
  remove,
};
