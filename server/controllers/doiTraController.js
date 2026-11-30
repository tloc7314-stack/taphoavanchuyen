const doiTraModel = require('../models/doiTraModel');

function createAppError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

/**
 * GET /api/doi-tra/danh-muc
 * Lấy danh mục sản phẩm đang bán & ĐVT phục vụ chọn hàng đổi mới.
 */
async function getReferenceData(req, res, next) {
  try {
    const data = await doiTraModel.getReferenceData();
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/doi-tra/tra-cuu-hoa-don
 * Tra cứu hóa đơn gốc theo mã hóa đơn (#id hoặc id), tên khách hàng hoặc SĐT.
 */
async function traCuuHoaDon(req, res, next) {
  try {
    const search = req.query.search ?? req.query.q ?? '';
    const data = await doiTraModel.traCuuHoaDon(search);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/doi-tra
 * Danh sách & lịch sử phiếu Đổi / Trả hàng hóa.
 */
async function getList(req, res, next) {
  try {
    const { search, loai, loai_doi_tra, tu_ngay, den_ngay } = req.query;
    const data = await doiTraModel.getAll({
      search,
      loai,
      loai_doi_tra,
      tu_ngay,
      den_ngay,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/doi-tra/:id
 * Xem chi tiết 1 phiếu Đổi / Trả hàng hóa.
 */
async function getDetail(req, res, next) {
  try {
    const maDt = Number(req.params.id);
    if (!Number.isInteger(maDt) || maDt <= 0) {
      return next(createAppError('Mã phiếu đổi trả không hợp lệ.', 400));
    }

    const data = await doiTraModel.getById(maDt);
    if (!data) {
      return next(createAppError('Không tìm thấy phiếu đổi trả.', 404));
    }

    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/doi-tra
 * Lập phiếu Đổi / Trả hàng hóa (dùng chung req.user.ma_nd cho toàn tiệm).
 */
async function create(req, res, next) {
  try {
    const ma_nd = req.user.ma_nd;
    const data = await doiTraModel.create({
      ...(req.body || {}),
      ma_nd,
    });

    let message = `Đã lập phiếu đổi trả #${data.ma_dt} thành công.`;
    if (data.tien_khach_tra_them > 0) {
      message = `Đã lập phiếu đổi hàng #${data.ma_dt} — Khách trả thêm ${Number(
        data.tien_khach_tra_them
      ).toLocaleString('vi-VN')} đ.`;
    } else if (data.tien_hoan_lai > 0) {
      message =
        data.so_tien_tru_no > 0
          ? `Đã lập phiếu đổi trả #${data.ma_dt} — Trừ nợ ${Number(
              data.so_tien_tru_no
            ).toLocaleString('vi-VN')} đ${
              data.tien_hoan_tien_mat > 0
                ? ` & hoàn tiền mặt ${Number(data.tien_hoan_tien_mat).toLocaleString('vi-VN')} đ`
                : ''
            }.`
          : `Đã lập phiếu đổi trả #${data.ma_dt} — Hoàn lại khách ${Number(
              data.tien_hoan_lai
            ).toLocaleString('vi-VN')} đ.`;
    }

    res.status(201).json({
      success: true,
      message,
      data,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getReferenceData,
  traCuuHoaDon,
  getList,
  getDetail,
  create,
};
