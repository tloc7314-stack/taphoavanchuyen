const hoaDonModel = require('../models/hoaDonModel');

function createAppError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

/**
 * GET /api/hoa-don/danh-muc
 * Lấy dữ liệu phục vụ quầy POS: sản phẩm đang bán, ĐVT, loại hàng, khách hàng.
 */
async function getReferenceData(req, res, next) {
  try {
    const data = await hoaDonModel.getPosReferenceData();
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/hoa-don
 * Danh sách & tra cứu hóa đơn (theo mã #id/id, tên khách, SĐT, tên sản phẩm, khoảng ngày, trạng thái nợ).
 */
async function getList(req, res, next) {
  try {
    const { search, tu_ngay, den_ngay, trang_thai_no } = req.query;
    const data = await hoaDonModel.getAll({
      search,
      tu_ngay,
      den_ngay,
      trang_thai_no,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/hoa-don/:id
 * Xem chi tiết 1 hóa đơn (bao gồm khách hàng, chi tiết mặt hàng, tiền khách đưa, tiền thừa / nợ).
 */
async function getDetail(req, res, next) {
  try {
    const maHd = Number(req.params.id);
    if (!Number.isInteger(maHd) || maHd <= 0) {
      return next(createAppError('Mã hóa đơn không hợp lệ.', 400));
    }

    const data = await hoaDonModel.getById(maHd);
    if (!data) {
      return next(createAppError('Không tìm thấy hóa đơn.', 404));
    }

    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/hoa-don
 * Tạo hóa đơn bán lẻ tại quầy (POS).
 * Dùng chung tài khoản req.user.ma_nd cho toàn tiệm.
 */
async function create(req, res, next) {
  try {
    const {
      ma_kh,
      ten_khach_hang,
      so_dien_thoai,
      dia_chi,
      tien_khach_dua,
      ghi_chu,
      ngay_lap,
      chi_tiet,
    } = req.body || {};

    const ma_nd = req.user.ma_nd;

    if (!Array.isArray(chi_tiet) || chi_tiet.length === 0) {
      return next(createAppError('Giỏ hàng trống — vui lòng thêm ít nhất 1 sản phẩm.', 400));
    }

    const parsedTienKhachDua =
      tien_khach_dua === '' || tien_khach_dua === null || tien_khach_dua === undefined
        ? 0
        : Number(tien_khach_dua);

    if (!Number.isFinite(parsedTienKhachDua) || parsedTienKhachDua < 0) {
      return next(createAppError('Số tiền khách đưa không hợp lệ.', 400));
    }

    const data = await hoaDonModel.create({
      ma_nd,
      ma_kh: ma_kh ? Number(ma_kh) : null,
      ten_khach_hang: ten_khach_hang || '',
      so_dien_thoai: so_dien_thoai || '',
      dia_chi: dia_chi || '',
      tien_khach_dua: parsedTienKhachDua,
      ghi_chu: ghi_chu || '',
      ngay_lap: ngay_lap || null,
      chi_tiet,
    });

    res.status(201).json({
      success: true,
      message:
        data.so_tien_no > 0
          ? `Đã lập hóa đơn #${data.ma_hd} và ghi nợ ${Number(data.so_tien_no).toLocaleString('vi-VN')} đ.`
          : `Đã thanh toán thành công hóa đơn #${data.ma_hd}.`,
      data,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getReferenceData,
  getList,
  getDetail,
  create,
};
