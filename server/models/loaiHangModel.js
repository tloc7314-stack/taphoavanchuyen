const { query } = require('../config/db');

/**
 * Lấy danh sách loại hàng (kèm số lượng sản phẩm thuộc loại), hỗ trợ tìm kiếm theo tên hoặc mô tả.
 */
async function getAll(search = '') {
  const keyword = String(search || '').trim();
  const params = {};
  let whereClause = '';

  if (keyword) {
    whereClause = 'WHERE lh.ten_loai LIKE @keyword OR lh.mo_ta LIKE @keyword';
    params.keyword = `%${keyword}%`;
  }

  const result = await query(
    `SELECT
       lh.ma_loai,
       lh.ten_loai,
       lh.co_han_su_dung,
       lh.mo_ta,
       COUNT(hh.ma_hh) AS so_san_pham
     FROM loai_hang lh
     LEFT JOIN hang_hoa hh ON hh.ma_loai = lh.ma_loai
     ${whereClause}
     GROUP BY lh.ma_loai, lh.ten_loai, lh.co_han_su_dung, lh.mo_ta
     ORDER BY lh.ma_loai DESC`,
    params
  );

  return result.recordset.map((row) => ({
    ...row,
    co_han_su_dung: Boolean(row.co_han_su_dung),
    so_san_pham: Number(row.so_san_pham || 0),
  }));
}

/**
 * Lấy chi tiết 1 loại hàng theo ma_loai.
 */
async function getById(maLoai) {
  const result = await query(
    `SELECT
       lh.ma_loai,
       lh.ten_loai,
       lh.co_han_su_dung,
       lh.mo_ta,
       COUNT(hh.ma_hh) AS so_san_pham
     FROM loai_hang lh
     LEFT JOIN hang_hoa hh ON hh.ma_loai = lh.ma_loai
     WHERE lh.ma_loai = @maLoai
     GROUP BY lh.ma_loai, lh.ten_loai, lh.co_han_su_dung, lh.mo_ta`,
    { maLoai }
  );

  const row = result.recordset[0];
  if (!row) return null;
  return {
    ...row,
    co_han_su_dung: Boolean(row.co_han_su_dung),
    so_san_pham: Number(row.so_san_pham || 0),
  };
}

/**
 * Kiểm tra trùng tên loại hàng.
 */
async function findByName(tenLoai, excludeId = null) {
  const params = { tenLoai: String(tenLoai || '').trim() };
  let excludeClause = '';
  if (excludeId !== null && excludeId !== undefined) {
    excludeClause = 'AND ma_loai <> @excludeId';
    params.excludeId = excludeId;
  }

  const result = await query(
    `SELECT TOP 1 ma_loai, ten_loai
     FROM loai_hang
     WHERE LOWER(LTRIM(RTRIM(ten_loai))) = LOWER(@tenLoai) ${excludeClause}`,
    params
  );
  return result.recordset[0] || null;
}

/**
 * Thêm mới loại hàng.
 */
async function create({ ten_loai, co_han_su_dung, mo_ta }) {
  const result = await query(
    `INSERT INTO loai_hang (ten_loai, co_han_su_dung, mo_ta)
     OUTPUT INSERTED.ma_loai, INSERTED.ten_loai, INSERTED.co_han_su_dung, INSERTED.mo_ta
     VALUES (@tenLoai, @coHanSuDung, @moTa)`,
    {
      tenLoai: ten_loai,
      coHanSuDung: co_han_su_dung ? 1 : 0,
      moTa: mo_ta || null,
    }
  );
  const created = result.recordset[0];
  return {
    ...created,
    co_han_su_dung: Boolean(created.co_han_su_dung),
    so_san_pham: 0,
  };
}

/**
 * Cập nhật thông tin loại hàng.
 */
async function update(maLoai, { ten_loai, co_han_su_dung, mo_ta }) {
  const result = await query(
    `UPDATE loai_hang
     SET ten_loai = @tenLoai,
         co_han_su_dung = @coHanSuDung,
         mo_ta = @moTa
     OUTPUT INSERTED.ma_loai, INSERTED.ten_loai, INSERTED.co_han_su_dung, INSERTED.mo_ta
     WHERE ma_loai = @maLoai`,
    {
      maLoai,
      tenLoai: ten_loai,
      coHanSuDung: co_han_su_dung ? 1 : 0,
      moTa: mo_ta || null,
    }
  );
  const updated = result.recordset[0];
  if (!updated) return null;
  return {
    ...updated,
    co_han_su_dung: Boolean(updated.co_han_su_dung),
  };
}

/**
 * Đếm số sản phẩm thuộc loại hàng để kiểm tra ràng buộc trước khi xóa.
 */
async function countRelatedProducts(maLoai) {
  const result = await query(
    `SELECT COUNT(*) AS total
     FROM hang_hoa
     WHERE ma_loai = @maLoai`,
    { maLoai }
  );
  return Number(result.recordset[0]?.total || 0);
}

/**
 * Xóa loại hàng theo ma_loai.
 */
async function remove(maLoai) {
  const result = await query(
    `DELETE FROM loai_hang
     WHERE ma_loai = @maLoai`,
    { maLoai }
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
