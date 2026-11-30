const nhaCungCapModel = require('../models/nhaCungCapModel');

function parseId(rawId) {
  const id = Number(rawId);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function validatePayload(body) {
  const tenNcc = String(body?.ten_ncc || '').trim();
  const soDienThoai = String(body?.so_dien_thoai || '').trim();
  const diaChi = String(body?.dia_chi || '').trim();
  const sanPhamThuongHieu = String(body?.san_pham_thuong_hieu || '').trim();
  const nhomHang = String(body?.nhom_hang || '').trim();

  if (!tenNcc) {
    return { error: 'Vui lòng nhập tên nhà cung cấp.' };
  }
  if (tenNcc.length > 150) {
    return { error: 'Tên nhà cung cấp không được vượt quá 150 ký tự.' };
  }
  if (!nhomHang) {
    return { error: 'Vui lòng chọn hoặc nhập nhóm hàng cung cấp.' };
  }
  if (nhomHang.length > 100) {
    return { error: 'Nhóm hàng không được vượt quá 100 ký tự.' };
  }
  if (soDienThoai) {
    if (soDienThoai.length > 15) {
      return { error: 'Số điện thoại không được vượt quá 15 ký tự.' };
    }
    if (!/^[0-9+\-\s().]{7,15}$/.test(soDienThoai)) {
      return { error: 'Số điện thoại không đúng định dạng.' };
    }
  }
  if (diaChi.length > 255) {
    return { error: 'Địa chỉ không được vượt quá 255 ký tự.' };
  }
  if (sanPhamThuongHieu.length > 150) {
    return { error: 'Sản phẩm / thương hiệu không được vượt quá 150 ký tự.' };
  }

  return {
    data: {
      ten_ncc: tenNcc,
      so_dien_thoai: soDienThoai,
      dia_chi: diaChi,
      san_pham_thuong_hieu: sanPhamThuongHieu,
      nhom_hang: nhomHang,
    },
  };
}

async function getList(req, res, next) {
  try {
    const search = req.query?.search || '';
    const nhom_hang = req.query?.nhom_hang || '';
    const items = await nhaCungCapModel.getAll({ search, nhom_hang });
    return res.json({
      success: true,
      data: items,
    });
  } catch (error) {
    return next(error);
  }
}

async function getNhomHangList(_req, res, next) {
  try {
    const groups = await nhaCungCapModel.getNhomHangList();
    return res.json({
      success: true,
      data: groups,
    });
  } catch (error) {
    return next(error);
  }
}

async function getDetail(req, res, next) {
  try {
    const maNcc = parseId(req.params.id);
    if (!maNcc) {
      return res.status(400).json({
        success: false,
        message: 'Mã nhà cung cấp không hợp lệ.',
      });
    }

    const item = await nhaCungCapModel.getById(maNcc);
    if (!item) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy nhà cung cấp.',
      });
    }

    const phieuNhap = await nhaCungCapModel.getImportReceiptsBySupplier(maNcc);

    return res.json({
      success: true,
      data: {
        ...item,
        phieu_nhap: phieuNhap,
      },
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

    const created = await nhaCungCapModel.create(data);
    return res.status(201).json({
      success: true,
      message: 'Thêm nhà cung cấp thành công.',
      data: { ...created, so_phieu_nhap: 0 },
    });
  } catch (error) {
    return next(error);
  }
}

async function update(req, res, next) {
  try {
    const maNcc = parseId(req.params.id);
    if (!maNcc) {
      return res.status(400).json({
        success: false,
        message: 'Mã nhà cung cấp không hợp lệ.',
      });
    }

    const existing = await nhaCungCapModel.getById(maNcc);
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy nhà cung cấp cần cập nhật.',
      });
    }

    const { error, data } = validatePayload(req.body);
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const updated = await nhaCungCapModel.update(maNcc, data);
    return res.json({
      success: true,
      message: 'Cập nhật nhà cung cấp thành công.',
      data: { ...updated, so_phieu_nhap: existing.so_phieu_nhap },
    });
  } catch (error) {
    return next(error);
  }
}

async function remove(req, res, next) {
  try {
    const maNcc = parseId(req.params.id);
    if (!maNcc) {
      return res.status(400).json({
        success: false,
        message: 'Mã nhà cung cấp không hợp lệ.',
      });
    }

    const existing = await nhaCungCapModel.getById(maNcc);
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy nhà cung cấp cần xóa.',
      });
    }

    const relatedCount = await nhaCungCapModel.countRelatedImports(maNcc);
    if (relatedCount > 0) {
      return res.status(409).json({
        success: false,
        message: `Không thể xóa nhà cung cấp "${existing.ten_ncc}" vì đã có ${relatedCount} phiếu nhập kho từ đối tác này.`,
      });
    }

    await nhaCungCapModel.remove(maNcc);
    return res.json({
      success: true,
      message: `Đã xóa nhà cung cấp "${existing.ten_ncc}".`,
    });
  } catch (error) {
    if (error?.number === 547) {
      return res.status(409).json({
        success: false,
        message: 'Không thể xóa nhà cung cấp vì đã phát sinh phiếu nhập kho liên quan.',
      });
    }
    return next(error);
  }
}

module.exports = {
  getList,
  getNhomHangList,
  getDetail,
  create,
  update,
  remove,
};
