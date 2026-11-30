const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const taiKhoanModel = require('../models/taiKhoanModel');
const { JWT_SECRET } = require('../middlewares/xacThucMiddleware');

const BCRYPT_PREFIX_REGEX = /^\$2[aby]\$\d{2}\$/;

/**
 * Kiểm tra mật khẩu hỗ trợ cả hash bcrypt và mật khẩu mẫu dạng plain-text trong CSDL.
 */
async function verifyPassword(plainPassword, storedPassword) {
  if (!storedPassword) return false;
  if (BCRYPT_PREFIX_REGEX.test(storedPassword)) {
    return bcrypt.compare(plainPassword, storedPassword);
  }
  return plainPassword === storedPassword;
}

function sanitizeUser(user) {
  return {
    ma_nd: user.ma_nd,
    ten_dang_nhap: user.ten_dang_nhap,
    ho_ten: user.ho_ten,
  };
}

async function login(req, res, next) {
  try {
    const tenDangNhap = String(req.body?.ten_dang_nhap || '').trim();
    const matKhau = String(req.body?.mat_khau || '');

    if (!tenDangNhap || !matKhau) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.',
      });
    }

    const user = await taiKhoanModel.findByUsername(tenDangNhap);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Tên đăng nhập hoặc mật khẩu không chính xác.',
      });
    }

    const isMatch = await verifyPassword(matKhau, user.mat_khau);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Tên đăng nhập hoặc mật khẩu không chính xác.',
      });
    }

    const payload = sanitizeUser(user);
    const token = jwt.sign(payload, JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    });

    return res.json({
      success: true,
      message: 'Đăng nhập thành công.',
      data: {
        token,
        user: payload,
      },
    });
  } catch (error) {
    return next(error);
  }
}

function getProfile(req, res) {
  return res.json({
    success: true,
    data: {
      user: req.user,
    },
  });
}

async function changePassword(req, res, next) {
  try {
    const matKhauCu = String(req.body?.mat_khau_cu || '');
    const matKhauMoi = String(req.body?.mat_khau_moi || '');
    const xacNhanMatKhau = String(req.body?.xac_nhan_mat_khau || '');

    if (!matKhauCu || !matKhauMoi || !xacNhanMatKhau) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập đầy đủ mật khẩu cũ, mật khẩu mới và xác nhận mật khẩu.',
      });
    }

    if (matKhauMoi.length < 4) {
      return res.status(400).json({
        success: false,
        message: 'Mật khẩu mới phải có ít nhất 4 ký tự.',
      });
    }

    if (matKhauMoi !== xacNhanMatKhau) {
      return res.status(400).json({
        success: false,
        message: 'Mật khẩu mới và xác nhận mật khẩu không khớp.',
      });
    }

    if (matKhauMoi === matKhauCu) {
      return res.status(400).json({
        success: false,
        message: 'Mật khẩu mới phải khác mật khẩu hiện tại.',
      });
    }

    const user = await taiKhoanModel.findById(req.user.ma_nd);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy tài khoản người dùng.',
      });
    }

    const isOldValid = await verifyPassword(matKhauCu, user.mat_khau);
    if (!isOldValid) {
      return res.status(400).json({
        success: false,
        message: 'Mật khẩu cũ không chính xác.',
      });
    }

    const hashedPassword = await bcrypt.hash(matKhauMoi, 10);
    await taiKhoanModel.updatePassword(user.ma_nd, hashedPassword);

    return res.json({
      success: true,
      message: 'Đổi mật khẩu thành công.',
    });
  } catch (error) {
    return next(error);
  }
}

function logout(_req, res) {
  return res.json({
    success: true,
    message: 'Đăng xuất thành công.',
  });
}

module.exports = {
  login,
  getProfile,
  changePassword,
  logout,
};
