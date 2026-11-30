const { query } = require('../config/db');

/**
 * Tìm người dùng theo ten_dang_nhap trong bảng nguoi_dung.
 */
async function findByUsername(tenDangNhap) {
  const result = await query(
    `SELECT ma_nd, ten_dang_nhap, mat_khau, ho_ten
     FROM nguoi_dung
     WHERE ten_dang_nhap = @tenDangNhap`,
    { tenDangNhap }
  );
  return result.recordset[0] || null;
}

/**
 * Tìm người dùng theo ma_nd trong bảng nguoi_dung.
 */
async function findById(maNd) {
  const result = await query(
    `SELECT ma_nd, ten_dang_nhap, mat_khau, ho_ten
     FROM nguoi_dung
     WHERE ma_nd = @maNd`,
    { maNd }
  );
  return result.recordset[0] || null;
}

/**
 * Cập nhật mật khẩu đã mã hóa vào bảng nguoi_dung.
 */
async function updatePassword(maNd, hashedPassword) {
  await query(
    `UPDATE nguoi_dung
     SET mat_khau = @matKhau
     WHERE ma_nd = @maNd`,
    { maNd, matKhau: hashedPassword }
  );
}

module.exports = {
  findByUsername,
  findById,
  updatePassword,
};
