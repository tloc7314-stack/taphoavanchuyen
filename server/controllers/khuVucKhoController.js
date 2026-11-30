const khuVucKhoModel = require('../models/khuVucKhoModel');

function parseId(rawId) {
  const id = Number(rawId);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function validatePayload(body) {
  const tenKhuVuc = String(body?.ten_khu_vuc || '').trim();
  const moTa = String(body?.mo_ta || '').trim();

  if (!tenKhuVuc) {
    return { error: 'Vui lòng nhập tên khu vực kho.' };
  }
  if (tenKhuVuc.length > 100) {
    return { error: 'Tên khu vực kho không được vượt quá 100 ký tự.' };
  }
  if (moTa.length > 255) {
    return { error: 'Mô tả khu vực kho không được vượt quá 255 ký tự.' };
  }

  return {
    data: {
      ten_khu_vuc: tenKhuVuc,
      mo_ta: moTa,
    },
  };
}

async function getList(req, res, next) {
  try {
    const search = req.query?.search || '';
    const items = await khuVucKhoModel.getAll(search);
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
    const maKhuVuc = parseId(req.params.id);
    if (!maKhuVuc) {
      return res.status(400).json({
        success: false,
        message: 'Mã khu vực kho không hợp lệ.',
      });
    }

    const item = await khuVucKhoModel.getById(maKhuVuc);
    if (!item) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy khu vực kho.',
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

    const duplicate = await khuVucKhoModel.findByName(data.ten_khu_vuc);
    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: `Khu vực kho "${data.ten_khu_vuc}" đã tồn tại.`,
      });
    }

    const created = await khuVucKhoModel.create(data);
    return res.status(201).json({
      success: true,
      message: 'Thêm khu vực kho thành công.',
      data: { ...created, so_hang_hoa: 0 },
    });
  } catch (error) {
    return next(error);
  }
}

async function update(req, res, next) {
  try {
    const maKhuVuc = parseId(req.params.id);
    if (!maKhuVuc) {
      return res.status(400).json({
        success: false,
        message: 'Mã khu vực kho không hợp lệ.',
      });
    }

    const existing = await khuVucKhoModel.getById(maKhuVuc);
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy khu vực kho cần cập nhật.',
      });
    }

    const { error, data } = validatePayload(req.body);
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const duplicate = await khuVucKhoModel.findByName(data.ten_khu_vuc, maKhuVuc);
    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: `Khu vực kho "${data.ten_khu_vuc}" đã tồn tại.`,
      });
    }

    const updated = await khuVucKhoModel.update(maKhuVuc, data);
    return res.json({
      success: true,
      message: 'Cập nhật khu vực kho thành công.',
      data: { ...updated, so_hang_hoa: existing.so_hang_hoa },
    });
  } catch (error) {
    return next(error);
  }
}

async function remove(req, res, next) {
  try {
    const maKhuVuc = parseId(req.params.id);
    if (!maKhuVuc) {
      return res.status(400).json({
        success: false,
        message: 'Mã khu vực kho không hợp lệ.',
      });
    }

    const existing = await khuVucKhoModel.getById(maKhuVuc);
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy khu vực kho cần xóa.',
      });
    }

    const relatedCount = await khuVucKhoModel.countRelatedProducts(maKhuVuc);
    if (relatedCount > 0) {
      return res.status(409).json({
        success: false,
        message: `Không thể xóa khu vực "${existing.ten_khu_vuc}" vì đang có ${relatedCount} mặt hàng được lưu trữ tại đây.`,
      });
    }

    await khuVucKhoModel.remove(maKhuVuc);
    return res.json({
      success: true,
      message: `Đã xóa khu vực kho "${existing.ten_khu_vuc}".`,
    });
  } catch (error) {
    if (error?.number === 547) {
      return res.status(409).json({
        success: false,
        message: 'Không thể xóa khu vực kho vì đang có dữ liệu hàng hóa hoặc lô hàng liên kết.',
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
