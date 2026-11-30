const { query } = require('../config/db');

/**
 * Lấy danh sách nhà cung cấp (kèm số lượng phiếu nhập), hỗ trợ lọc theo nhom_hang và tìm kiếm.
 */
async function getAll({ search = '', nhom_hang = '' } = {}) {
  const keyword = String(search || '').trim();
  const group = String(nhom_hang || '').trim();

  const conditions = [];
  const params = {};

  if (group && group.toLowerCase() !== 'all' && group.toLowerCase() !== 'tất cả') {
    conditions.push('ncc.nhom_hang = @nhomHang');
    params.nhomHang = group;
  }

  if (keyword) {
    conditions.push(
      `(ncc.ten_ncc LIKE @keyword
        OR ncc.so_dien_thoai LIKE @keyword
        OR ncc.san_pham_thuong_hieu LIKE @keyword
        OR ncc.dia_chi LIKE @keyword)`
    );
    params.keyword = `%${keyword}%`;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const result = await query(
    `SELECT
       ncc.ma_ncc,
       ncc.ten_ncc,
       ncc.so_dien_thoai,
       ncc.dia_chi,
       ncc.san_pham_thuong_hieu,
       ncc.nhom_hang,
       COUNT(pn.ma_pn) AS so_phieu_nhap
     FROM nha_cung_cap ncc
     LEFT JOIN phieu_nhap pn ON pn.ma_ncc = ncc.ma_ncc
     ${whereClause}
     GROUP BY
       ncc.ma_ncc,
       ncc.ten_ncc,
       ncc.so_dien_thoai,
       ncc.dia_chi,
       ncc.san_pham_thuong_hieu,
       ncc.nhom_hang
     ORDER BY ncc.ma_ncc DESC`,
    params
  );

  return result.recordset;
}

/**
 * Lấy danh sách nhóm hàng hiện có trong bảng nha_cung_cap.
 */
async function getNhomHangList() {
  const result = await query(`
    SELECT DISTINCT nhom_hang
    FROM nha_cung_cap
    WHERE nhom_hang IS NOT NULL AND LTRIM(RTRIM(nhom_hang)) <> ''
    ORDER BY nhom_hang ASC
  `);
  return result.recordset.map((row) => row.nhom_hang);
}

/**
 * Tìm nhà cung cấp theo ma_ncc.
 */
async function getById(maNcc) {
  const result = await query(
    `SELECT
       ncc.ma_ncc,
       ncc.ten_ncc,
       ncc.so_dien_thoai,
       ncc.dia_chi,
       ncc.san_pham_thuong_hieu,
       ncc.nhom_hang,
       COUNT(pn.ma_pn) AS so_phieu_nhap
     FROM nha_cung_cap ncc
     LEFT JOIN phieu_nhap pn ON pn.ma_ncc = ncc.ma_ncc
     WHERE ncc.ma_ncc = @maNcc
     GROUP BY
       ncc.ma_ncc,
       ncc.ten_ncc,
       ncc.so_dien_thoai,
       ncc.dia_chi,
       ncc.san_pham_thuong_hieu,
       ncc.nhom_hang`,
    { maNcc }
  );
  return result.recordset[0] || null;
}

/**
 * Lấy danh sách phiếu nhập kho đã phát sinh từ một nhà cung cấp.
 */
async function getImportReceiptsBySupplier(maNcc) {
  const result = await query(
    `SELECT
       ma_pn,
       ngay_nhap,
       tong_tien,
       ghi_chu
     FROM phieu_nhap
     WHERE ma_ncc = @maNcc
     ORDER BY ngay_nhap DESC, ma_pn DESC`,
    { maNcc }
  );
  return result.recordset;
}

/**
 * Thêm mới nhà cung cấp.
 */
async function create({ ten_ncc, so_dien_thoai, dia_chi, san_pham_thuong_hieu, nhom_hang }) {
  const result = await query(
    `INSERT INTO nha_cung_cap (ten_ncc, so_dien_thoai, dia_chi, san_pham_thuong_hieu, nhom_hang)
     OUTPUT
       INSERTED.ma_ncc,
       INSERTED.ten_ncc,
       INSERTED.so_dien_thoai,
       INSERTED.dia_chi,
       INSERTED.san_pham_thuong_hieu,
       INSERTED.nhom_hang
     VALUES (@tenNcc, @soDienThoai, @diaChi, @sanPhamThuongHieu, @nhomHang)`,
    {
      tenNcc: ten_ncc,
      soDienThoai: so_dien_thoai || null,
      diaChi: dia_chi || null,
      sanPhamThuongHieu: san_pham_thuong_hieu || null,
      nhomHang: nhom_hang,
    }
  );
  return result.recordset[0];
}

/**
 * Cập nhật thông tin nhà cung cấp.
 */
async function update(maNcc, { ten_ncc, so_dien_thoai, dia_chi, san_pham_thuong_hieu, nhom_hang }) {
  const result = await query(
    `UPDATE nha_cung_cap
     SET ten_ncc = @tenNcc,
         so_dien_thoai = @soDienThoai,
         dia_chi = @diaChi,
         san_pham_thuong_hieu = @sanPhamThuongHieu,
         nhom_hang = @nhomHang
     OUTPUT
       INSERTED.ma_ncc,
       INSERTED.ten_ncc,
       INSERTED.so_dien_thoai,
       INSERTED.dia_chi,
       INSERTED.san_pham_thuong_hieu,
       INSERTED.nhom_hang
     WHERE ma_ncc = @maNcc`,
    {
      maNcc,
      tenNcc: ten_ncc,
      soDienThoai: so_dien_thoai || null,
      diaChi: dia_chi || null,
      sanPhamThuongHieu: san_pham_thuong_hieu || null,
      nhomHang: nhom_hang,
    }
  );
  return result.recordset[0] || null;
}

/**
 * Lấy danh sách phiếu nhập kho đã phát sinh từ một nhà cung cấp.
 */
async function getImportReceiptsBySupplier(maNcc) {
  const result = await query(
    `SELECT
       ma_pn,
       ngay_nhap,
       tong_tien,
       ghi_chu
     FROM phieu_nhap
     WHERE ma_ncc = @maNcc
     ORDER BY ngay_nhap DESC, ma_pn DESC`,
    { maNcc }
  );
  return result.recordset;
}

/**
 * Đếm số phiếu nhập đã phát sinh từ nhà cung cấp để kiểm tra ràng buộc trước khi xóa.
 */
async function countRelatedImports(maNcc) {
  const result = await query(
    `SELECT COUNT(*) AS total
     FROM phieu_nhap
     WHERE ma_ncc = @maNcc`,
    { maNcc }
  );
  return Number(result.recordset[0]?.total || 0);
}

/**
 * Xóa nhà cung cấp theo ma_ncc.
 */
async function remove(maNcc) {
  const result = await query(
    `DELETE FROM nha_cung_cap
     WHERE ma_ncc = @maNcc`,
    { maNcc }
  );
  return (result.rowsAffected?.[0] || 0) > 0;
}

module.exports = {
  getAll,
  getNhomHangList,
  getById,
  getImportReceiptsBySupplier,
  create,
  update,
  countRelatedImports,
  remove,
};
