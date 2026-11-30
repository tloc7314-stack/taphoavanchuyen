const tonKhoModel = require('../models/tonKhoModel');

function createAppError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

/**
 * GET /api/ton-kho/thong-ke
 * Thống kê tổng quan tồn kho và cảnh báo nhanh.
 */
async function getThongKe(_req, res, next) {
  try {
    const data = await tonKhoModel.getThongKe();
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/ton-kho/san-pham
 * Danh sách tồn kho theo sản phẩm, hỗ trợ tìm kiếm & lọc theo kho, loại, trạng thái tồn.
 */
async function getSanPhamTonKho(req, res, next) {
  try {
    const { search, ma_khu_vuc, ma_loai, trang_thai_ton } = req.query;
    const data = await tonKhoModel.getSanPhamTonKho({
      search,
      ma_khu_vuc,
      ma_loai,
      trang_thai_ton,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/ton-kho/lo-hang
 * Danh sách chi tiết từng lô còn hàng & cảnh báo hạn sử dụng (FEFO).
 */
async function getLoHang(req, res, next) {
  try {
    const { search, ma_khu_vuc, ma_loai, tinh_trang_hsd } = req.query;
    const data = await tonKhoModel.getLoHang({
      search,
      ma_khu_vuc,
      ma_loai,
      tinh_trang_hsd,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/ton-kho/san-pham/:id/ton-toi-thieu
 * Cập nhật nhanh mức tồn tối thiểu của một sản phẩm.
 */
async function updateTonToiThieu(req, res, next) {
  try {
    const maHh = Number(req.params.id);
    if (!Number.isInteger(maHh) || maHh <= 0) {
      return next(createAppError('Mã hàng hóa không hợp lệ.', 400));
    }

    const { ton_toi_thieu } = req.body;
    if (ton_toi_thieu === undefined || ton_toi_thieu === null || ton_toi_thieu === '') {
      return next(createAppError('Vui lòng nhập mức tồn tối thiểu.', 400));
    }

    const data = await tonKhoModel.updateTonToiThieu(maHh, ton_toi_thieu);
    return res.json({
      success: true,
      message: `Đã cập nhật mức tồn tối thiểu cho "${data.ten_hh}".`,
      data,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getThongKe,
  getSanPhamTonKho,
  getLoHang,
  updateTonToiThieu,
};
