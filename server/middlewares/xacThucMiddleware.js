const jwt = require('jsonwebtoken');
const taiKhoanModel = require('../models/taiKhoanModel');

const JWT_SECRET = process.env.JWT_SECRET || 'taphoa_vanchuyen_jwt_secret_2026';

/**
 * Xác thực JWT Bearer Token và gắn thông tin người dùng hiện tại vào req.user.
 */
async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.',
      });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Thiếu token xác thực.',
      });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    const user = await taiKhoanModel.findById(decoded.ma_nd);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Tài khoản không tồn tại trong hệ thống.',
      });
    }

    req.user = {
      ma_nd: user.ma_nd,
      ten_dang_nhap: user.ten_dang_nhap,
      ho_ten: user.ho_ten,
    };
    return next();
  } catch (_error) {
    return res.status(401).json({
      success: false,
      message: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ.',
    });
  }
}

module.exports = {
  requireAuth,
  JWT_SECRET,
};
