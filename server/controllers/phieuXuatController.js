const phieuXuatModel = require('../models/phieuXuatModel');

function createAppError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

/**
 * GET /api/phieu-xuat
 * Lấy danh sách phiếu xuất kho, hỗ trợ tìm kiếm và lọc.
 */
async function getList(req, res, next) {
  try {
    const { search, loai_xuat, tu_ngay, den_ngay } = req.query;
    const data = await phieuXuatModel.getAll({ search, loai_xuat, tu_ngay, den_ngay });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/phieu-xuat/danh-muc
 * Lấy dữ liệu danh mục (hàng hóa, đơn vị tính, kho, khách hàng) phục vụ lập phiếu xuất.
 */
async function getReferenceData(req, res, next) {
  try {
    const data = await phieuXuatModel.getReferenceData();
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/phieu-xuat/:id
 * Xem chi tiết 1 phiếu xuất kèm danh sách dòng hàng và lô đã trừ.
 */
async function getDetail(req, res, next) {
  try {
    const maPx = Number(req.params.id);
    if (!maPx || maPx <= 0) return next(createAppError('Mã phiếu xuất không hợp lệ.', 400));

    const data = await phieuXuatModel.getById(maPx);
    if (!data) return next(createAppError('Không tìm thấy phiếu xuất.', 404));

    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/phieu-xuat
 * Tạo mới phiếu xuất kho (BAN_SI hoặc XUAT_HUY).
 *
 * Body:
 *   loai_xuat        'BAN_SI' | 'XUAT_HUY'
 *   ngay_xuat        ISO date string
 *   ghi_chu          Ghi chú (bắt buộc với XUAT_HUY)
 *   chi_tiet[]       Danh sách dòng hàng
 *     .ma_hh, .ma_dv, .so_luong, .don_gia
 *     .ma_ctpn        (tùy chọn — chỉ định đích danh lô cho XUAT_HUY)
 *
 *   === Chỉ dùng khi BAN_SI ===
 *   ma_kh            ID khách hàng (nếu đã có)
 *   ten_kh_moi       Tên khách mới
 *   sdt_kh_moi       SĐT khách mới
 *   dia_chi_kh_moi   Địa chỉ khách mới
 *   tien_khach_tra   Số tiền khách trả
 */
async function create(req, res, next) {
  try {
    const {
      loai_xuat,
      ngay_xuat,
      ghi_chu,
      chi_tiet,
      ma_kh,
      ten_kh_moi,
      sdt_kh_moi,
      dia_chi_kh_moi,
      tien_khach_tra,
    } = req.body;

    // Dùng ma_nd từ JWT token (hệ thống 1 tài khoản chung toàn tiệm)
    const ma_nd = req.user.ma_nd;

    if (!loai_xuat) return next(createAppError('Vui lòng chọn loại xuất kho.', 400));
    if (!['XUAT_SI', 'XUAT_HUY_HET_HAN'].includes(loai_xuat)) {
      return next(createAppError('Loại xuất không hợp lệ.', 400));
    }
    if (!Array.isArray(chi_tiet) || chi_tiet.length === 0) {
      return next(createAppError('Danh sách hàng hóa không được để trống.', 400));
    }

    const result = await phieuXuatModel.create({
      loai_xuat,
      ma_nd,
      ngay_xuat,
      ghi_chu,
      chi_tiet,
      ma_kh: ma_kh || null,
      ten_kh_moi: ten_kh_moi || null,
      sdt_kh_moi: sdt_kh_moi || null,
      dia_chi_kh_moi: dia_chi_kh_moi || null,
      tien_khach_tra: tien_khach_tra !== undefined ? Number(tien_khach_tra) : null,
    });

    res.status(201).json({
      success: true,
      message:
        loai_xuat === 'XUAT_SI'
          ? 'Phiếu xuất bán sỉ đã được tạo thành công.'
          : 'Phiếu xuất hủy đã được tạo thành công.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { getList, getReferenceData, getDetail, create };
