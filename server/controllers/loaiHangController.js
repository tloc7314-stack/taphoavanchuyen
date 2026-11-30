const loaiHangModel = require('../models/loaiHangModel');

function parseId(rawId) {
  const id = Number(rawId);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function parseBoolean(value, defaultValue = true) {
  if (value === undefined || value === null || value === '') return defaultValue;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  const normalized = String(value).trim().toLowerCase();
  if (['false', '0', 'no', 'lau_dai'].includes(normalized)) return false;
  if (['true', '1', 'yes', 'co_han_su_dung'].includes(normalized)) return true;
  return defaultValue;
}

function validatePayload(body) {
  const tenLoai = String(body?.ten_loai || '').trim();
  const moTa = String(body?.mo_ta || '').trim();
  const coHanSuDung = parseBoolean(body?.co_han_su_dung, true);

  if (!tenLoai) {
    return { error: 'Vui lòng nhập tên loại hàng.' };
  }
  if (tenLoai.length > 100) {
    return { error: 'Tên loại hàng không được vượt quá 100 ký tự.' };
  }
  if (moTa.length > 255) {
    return { error: 'Mô tả loại hàng không được vượt quá 255 ký tự.' };
  }

  return {
    data: {
      ten_loai: tenLoai,
      co_han_su_dung: coHanSuDung,
      mo_ta: moTa,
    },
  };
}

async function getList(req, res, next) {
  try {
    const search = req.query?.search || '';
    const items = await loaiHangModel.getAll(search);
    return res.json({
      success: true,
      data: items,
    });
  } catch (error) {
    return next(error);
  }
}

async function getDetail(req, res, next) {
  try {
    const maLoai = parseId(req.params.id);
    if (!maLoai) {
      return res.status(400).json({
        success: false,
        message: 'Mã loại hàng không hợp lệ.',
      });
    }

    const item = await loaiHangModel.getById(maLoai);
    if (!item) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy loại hàng.',
      });
    }

    return res.json({
      success: true,
      data: item,
    });
  } catch (error) {
    return next(error);
  }
}

async function create(req, res, next) {
  try {
    const { error, data } = validatePayload(req.body);
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const duplicate = await loaiHangModel.findByName(data.ten_loai);
    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: `Loại hàng "${data.ten_loai}" đã tồn tại.`,
      });
    }

    const created = await loaiHangModel.create(data);
    return res.status(201).json({
      success: true,
      message: 'Thêm loại hàng thành công.',
      data: created,
    });
  } catch (error) {
    return next(error);
  }
}

async function update(req, res, next) {
  try {
    const maLoai = parseId(req.params.id);
    if (!maLoai) {
      return res.status(400).json({
        success: false,
        message: 'Mã loại hàng không hợp lệ.',
      });
    }

    const existing = await loaiHangModel.getById(maLoai);
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy loại hàng cần cập nhật.',
      });
    }

    const { error, data } = validatePayload(req.body);
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const duplicate = await loaiHangModel.findByName(data.ten_loai, maLoai);
    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: `Loại hàng "${data.ten_loai}" đã tồn tại.`,
      });
    }

    const updated = await loaiHangModel.update(maLoai, data);
    return res.json({
      success: true,
      message: 'Cập nhật loại hàng thành công.',
      data: { ...updated, so_san_pham: existing.so_san_pham },
    });
  } catch (error) {
    return next(error);
  }
}

async function remove(req, res, next) {
  try {
    const maLoai = parseId(req.params.id);
    if (!maLoai) {
      return res.status(400).json({
        success: false,
        message: 'Mã loại hàng không hợp lệ.',
      });
    }

    const existing = await loaiHangModel.getById(maLoai);
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy loại hàng cần xóa.',
      });
    }

    const relatedCount = await loaiHangModel.countRelatedProducts(maLoai);
    if (relatedCount > 0) {
      return res.status(409).json({
        success: false,
        message: `Không thể xóa loại hàng "${existing.ten_loai}" vì đang có ${relatedCount} sản phẩm thuộc loại này.`,
      });
    }

    await loaiHangModel.remove(maLoai);
    return res.json({
      success: true,
      message: `Đã xóa loại hàng "${existing.ten_loai}".`,
    });
  } catch (error) {
    if (error?.number === 547) {
      return res.status(409).json({
        success: false,
        message: 'Không thể xóa loại hàng vì đang có sản phẩm liên kết.',
      });
    }
    return next(error);
  }
}

module.exports = {
  getList,
  getDetail,
  create,
  update,
  remove,
};
