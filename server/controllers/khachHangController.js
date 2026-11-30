const khachHangModel = require('../models/khachHangModel');

function parseId(rawId) {
  const id = Number(rawId);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * GET /api/khach-hang
 * Danh sách khách hàng & tổng hợp công nợ toàn cửa hàng.
 * Query: search, trang_thai_no (TAT_CA | DANG_NO | KHONG_NO)
 */
async function getList(req, res, next) {
  try {
    const search = req.query?.search || '';
    const trang_thai_no = req.query?.trang_thai_no || 'TAT_CA';
    const result = await khachHangModel.getAll({ search, trang_thai_no });
    return res.json({
      success: true,
      data: result.items,
      summary: result.summary,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/khach-hang/:id
 * Chi tiết 1 khách hàng, lịch sử mua hàng (hóa đơn lẻ + phiếu xuất sỉ),
 * danh sách các khoản công nợ và lịch sử trả nợ.
 */
async function getDetail(req, res, next) {
  try {
    const maKh = parseId(req.params.id);
    if (!maKh) {
      return res.status(400).json({
        success: false,
        message: 'Mã khách hàng không hợp lệ.',
      });
    }

    const detail = await khachHangModel.getById(maKh);
    if (!detail) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy khách hàng.',
      });
    }

    return res.json({
      success: true,
      data: detail,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * PUT /api/khach-hang/:id
 * Cập nhật thông tin khách hàng (ten_kh, so_dien_thoai, dia_chi).
 */
async function update(req, res, next) {
  try {
    const maKh = parseId(req.params.id);
    if (!maKh) {
      return res.status(400).json({
        success: false,
        message: 'Mã khách hàng không hợp lệ.',
      });
    }

    const updated = await khachHangModel.update(maKh, req.body || {});
    return res.json({
      success: true,
      message: 'Cập nhật thông tin khách hàng thành công.',
      data: updated,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/khach-hang/:id/tra-no
 * Ghi nhận thanh toán / trả nợ (SQL Transaction).
 * Body: { ma_cn?, so_tien_tra, ngay_tra?, ghi_chu? }
 * Lưu ý: Hệ thống dùng chung 1 tài khoản req.user.ma_nd cho toàn tiệm.
 */
async function traNo(req, res, next) {
  try {
    const maKh = parseId(req.params.id);
    if (!maKh) {
      return res.status(400).json({
        success: false,
        message: 'Mã khách hàng không hợp lệ.',
      });
    }

    const ma_nd = req.user.ma_nd;
    const { ma_cn, so_tien_tra, ngay_tra, ghi_chu } = req.body || {};

    const result = await khachHangModel.traNo(maKh, {
      ma_cn,
      so_tien_tra,
      ngay_tra,
      ghi_chu,
      ma_nd,
    });

    const formattedAmount = Number(result.payment.so_tien_tra).toLocaleString('vi-VN');
    const formattedRemaining = Number(result.payment.tong_no_sau).toLocaleString('vi-VN');

    const message =
      result.payment.tong_no_sau === 0
        ? `Đã thu ${formattedAmount} đ — Khách hàng "${result.payment.ten_kh}" đã thanh toán hết công nợ!`
        : `Đã thu ${formattedAmount} đ — Dư nợ còn lại: ${formattedRemaining} đ.`;

    return res.status(201).json({
      success: true,
      message,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getList,
  getDetail,
  update,
  traNo,
};
