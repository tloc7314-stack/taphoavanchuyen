const fs = require('fs');
const path = require('path');
const sanPhamModel = require('../models/sanPhamModel');
const { buildProductImagePath, PRODUCT_UPLOAD_DIR } = require('../middlewares/uploadMiddleware');

function parseId(rawId) {
  const id = Number(rawId);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function parseNonNegativeNumber(raw, defaultValue = 0) {
  if (raw === undefined || raw === null || raw === '') return defaultValue;
  const num = Number(raw);
  return Number.isFinite(num) ? num : NaN;
}

function parseConversionUnits(raw) {
  if (raw === undefined || raw === null || raw === '') return [];
  let list = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(list)) return null;

  const normalized = [];
  const seenNames = new Set();

  for (const item of list) {
    const tenDv = String(item?.ten_dv || '').trim();
    const heSo = Number(item?.he_so_quy_doi);
    const giaBan = Number(item?.gia_ban);

    if (!tenDv) {
      return { error: 'Tên đơn vị quy đổi không được để trống.' };
    }
    if (tenDv.length > 30) {
      return { error: `Tên đơn vị "${tenDv}" không được vượt quá 30 ký tự.` };
    }
    if (!Number.isFinite(heSo) || heSo <= 1) {
      return { error: `Hệ số quy đổi của "${tenDv}" phải lớn hơn 1.` };
    }
    if (!Number.isFinite(giaBan) || giaBan < 0) {
      return { error: `Giá bán của đơn vị "${tenDv}" không hợp lệ.` };
    }

    const key = tenDv.toLowerCase();
    if (seenNames.has(key)) {
      return { error: `Đơn vị quy đổi "${tenDv}" bị trùng lặp.` };
    }
    seenNames.add(key);

    normalized.push({
      ma_dv: item?.ma_dv ? Number(item.ma_dv) : undefined,
      ten_dv: tenDv,
      he_so_quy_doi: heSo,
      gia_ban: giaBan,
    });
  }

  return { units: normalized };
}

function validateProductPayload(body, file, existingProduct = null) {
  const tenHh = String(body?.ten_hh || '').trim();
  const maVach = String(body?.ma_vach || '').trim();
  const donViCoSo = String(body?.don_vi_co_so || '').trim();
  const maLoai = parseId(body?.ma_loai);
  const maKhuVuc = parseId(body?.ma_khu_vuc);
  const giaNhap = parseNonNegativeNumber(body?.gia_nhap, 0);
  const donGia = parseNonNegativeNumber(body?.don_gia ?? body?.gia_ban, NaN);
  const tonToiThieu = parseNonNegativeNumber(
    body?.ton_toi_thieu ?? body?.muc_ton_toi_thieu,
    0
  );

  const rawStatus = String(body?.trang_thai || existingProduct?.trang_thai || 'DANG_BAN')
    .trim()
    .toUpperCase();
  const trangThai = rawStatus === 'NGUNG_BAN' ? 'NGUNG_BAN' : 'DANG_BAN';

  if (!tenHh) {
    return { error: 'Vui lòng nhập tên sản phẩm.' };
  }
  if (tenHh.length > 150) {
    return { error: 'Tên sản phẩm không được vượt quá 150 ký tự.' };
  }
  if (maVach.length > 50) {
    return { error: 'Mã vạch không được vượt quá 50 ký tự.' };
  }
  if (!maLoai) {
    return { error: 'Vui lòng chọn loại hàng.' };
  }
  if (!maKhuVuc) {
    return { error: 'Vui lòng chọn khu vực kho.' };
  }
  if (!donViCoSo) {
    return { error: 'Vui lòng nhập đơn vị tính cơ bản (VD: Chai, Lon, Gói...).' };
  }
  if (donViCoSo.length > 30) {
    return { error: 'Đơn vị tính cơ bản không được vượt quá 30 ký tự.' };
  }
  if (!Number.isFinite(giaNhap) || giaNhap < 0) {
    return { error: 'Giá nhập phải là số không âm.' };
  }
  if (!Number.isFinite(donGia) || donGia < 0) {
    return { error: 'Giá bán phải là số không âm.' };
  }
  if (!Number.isFinite(tonToiThieu) || tonToiThieu < 0) {
    return { error: 'Mức tồn tối thiểu phải là số không âm.' };
  }

  let parsedUnits = [];
  if (body?.don_vi_quy_doi !== undefined) {
    const unitCheck = parseConversionUnits(body.don_vi_quy_doi);
    if (unitCheck === null) {
      return { error: 'Danh sách đơn vị quy đổi không đúng định dạng.' };
    }
    if (unitCheck.error) {
      return { error: unitCheck.error };
    }
    const baseConflict = unitCheck.units.find(
      (u) => u.ten_dv.toLowerCase() === donViCoSo.toLowerCase()
    );
    if (baseConflict) {
      return { error: `Đơn vị quy đổi "${baseConflict.ten_dv}" trùng với đơn vị cơ bản.` };
    }
    parsedUnits = unitCheck.units;
  }

  let hinhAnh = existingProduct ? existingProduct.hinh_anh : null;
  if (file) {
    hinhAnh = buildProductImagePath(file.filename);
  } else if (body?.xoa_hinh_anh === 'true' || body?.xoa_hinh_anh === true) {
    hinhAnh = null;
  } else if (typeof body?.hinh_anh === 'string' && body.hinh_anh.trim()) {
    hinhAnh = body.hinh_anh.trim();
  }

  return {
    data: {
      ma_vach: maVach,
      ten_hh: tenHh,
      ton_toi_thieu: tonToiThieu,
      trang_thai: trangThai,
      ma_loai: maLoai,
      ma_khu_vuc: maKhuVuc,
      hinh_anh: hinhAnh,
      gia_nhap: giaNhap,
      don_vi_co_so: donViCoSo,
      don_gia: donGia,
      don_vi_quy_doi: body?.don_vi_quy_doi !== undefined ? parsedUnits : undefined,
    },
  };
}

function removeUploadedFileSafely(imagePath) {
  if (!imagePath || typeof imagePath !== 'string') return;
  if (!imagePath.startsWith('/uploads/products/')) return;
  const filename = path.basename(imagePath);
  const fullPath = path.join(PRODUCT_UPLOAD_DIR, filename);
  fs.unlink(fullPath, () => {});
}

async function getList(req, res, next) {
  try {
    const { search = '', ma_loai = '', ma_khu_vuc = '', trang_thai = '' } = req.query || {};
    const items = await sanPhamModel.getAll({
      search,
      ma_loai: ma_loai ? parseId(ma_loai) : null,
      ma_khu_vuc: ma_khu_vuc ? parseId(ma_khu_vuc) : null,
      trang_thai,
    });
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
    const maHh = parseId(req.params.id);
    if (!maHh) {
      return res.status(400).json({
        success: false,
        message: 'Mã sản phẩm không hợp lệ.',
      });
    }

    const item = await sanPhamModel.getById(maHh);
    if (!item) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy sản phẩm.',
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
    const { error, data } = validateProductPayload(req.body, req.file);
    if (error) {
      if (req.file) removeUploadedFileSafely(buildProductImagePath(req.file.filename));
      return res.status(400).json({ success: false, message: error });
    }

    if (data.ma_vach) {
      const duplicate = await sanPhamModel.findByBarcode(data.ma_vach);
      if (duplicate) {
        if (req.file) removeUploadedFileSafely(buildProductImagePath(req.file.filename));
        return res.status(409).json({
          success: false,
          message: `Mã vạch "${data.ma_vach}" đã được sử dụng cho sản phẩm "${duplicate.ten_hh}".`,
        });
      }
    }

    const refs = await sanPhamModel.checkForeignReferences(data.ma_loai, data.ma_khu_vuc);
    if (!refs.hasLoai) {
      if (req.file) removeUploadedFileSafely(buildProductImagePath(req.file.filename));
      return res.status(400).json({ success: false, message: 'Loại hàng không tồn tại.' });
    }
    if (!refs.hasKhuVuc) {
      if (req.file) removeUploadedFileSafely(buildProductImagePath(req.file.filename));
      return res.status(400).json({ success: false, message: 'Khu vực kho không tồn tại.' });
    }

    const created = await sanPhamModel.create({
      ...data,
      don_vi_quy_doi: data.don_vi_quy_doi || [],
    });

    return res.status(201).json({
      success: true,
      message: 'Thêm sản phẩm mới thành công.',
      data: created,
    });
  } catch (error) {
    if (req.file) removeUploadedFileSafely(buildProductImagePath(req.file.filename));
    return next(error);
  }
}

async function update(req, res, next) {
  try {
    const maHh = parseId(req.params.id);
    if (!maHh) {
      if (req.file) removeUploadedFileSafely(buildProductImagePath(req.file.filename));
      return res.status(400).json({
        success: false,
        message: 'Mã sản phẩm không hợp lệ.',
      });
    }

    const existing = await sanPhamModel.getById(maHh);
    if (!existing) {
      if (req.file) removeUploadedFileSafely(buildProductImagePath(req.file.filename));
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy sản phẩm cần cập nhật.',
      });
    }

    const { error, data } = validateProductPayload(req.body, req.file, existing);
    if (error) {
      if (req.file) removeUploadedFileSafely(buildProductImagePath(req.file.filename));
      return res.status(400).json({ success: false, message: error });
    }

    if (data.ma_vach) {
      const duplicate = await sanPhamModel.findByBarcode(data.ma_vach, maHh);
      if (duplicate) {
        if (req.file) removeUploadedFileSafely(buildProductImagePath(req.file.filename));
        return res.status(409).json({
          success: false,
          message: `Mã vạch "${data.ma_vach}" đã được sử dụng cho sản phẩm "${duplicate.ten_hh}".`,
        });
      }
    }

    const refs = await sanPhamModel.checkForeignReferences(data.ma_loai, data.ma_khu_vuc);
    if (!refs.hasLoai) {
      if (req.file) removeUploadedFileSafely(buildProductImagePath(req.file.filename));
      return res.status(400).json({ success: false, message: 'Loại hàng không tồn tại.' });
    }
    if (!refs.hasKhuVuc) {
      if (req.file) removeUploadedFileSafely(buildProductImagePath(req.file.filename));
      return res.status(400).json({ success: false, message: 'Khu vực kho không tồn tại.' });
    }

    const updated = await sanPhamModel.update(maHh, data);
    if ((req.file || data.hinh_anh === null) && existing.hinh_anh && existing.hinh_anh !== data.hinh_anh) {
      removeUploadedFileSafely(existing.hinh_anh);
    }

    return res.json({
      success: true,
      message: 'Cập nhật sản phẩm thành công.',
      data: updated,
    });
  } catch (error) {
    if (req.file) removeUploadedFileSafely(buildProductImagePath(req.file.filename));
    if (error?.number === 547) {
      return res.status(409).json({
        success: false,
        message: 'Không thể xóa đơn vị quy đổi đã phát sinh giao dịch nhập/xuất/bán hàng.',
      });
    }
    return next(error);
  }
}

async function toggleStatus(req, res, next) {
  try {
    const maHh = parseId(req.params.id);
    if (!maHh) {
      return res.status(400).json({ success: false, message: 'Mã sản phẩm không hợp lệ.' });
    }

    const existing = await sanPhamModel.getById(maHh);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy sản phẩm.' });
    }

    const requested = String(req.body?.trang_thai || '').trim().toUpperCase();
    const nextStatus =
      requested === 'DANG_BAN' || requested === 'NGUNG_BAN'
        ? requested
        : existing.trang_thai === 'DANG_BAN'
          ? 'NGUNG_BAN'
          : 'DANG_BAN';

    const updated = await sanPhamModel.updateStatus(maHh, nextStatus);
    return res.json({
      success: true,
      message:
        nextStatus === 'DANG_BAN'
          ? `Đã mở bán lại sản phẩm "${existing.ten_hh}".`
          : `Đã chuyển sản phẩm "${existing.ten_hh}" sang trạng thái Ngừng bán.`,
      data: updated,
    });
  } catch (error) {
    return next(error);
  }
}

async function remove(req, res, next) {
  try {
    const maHh = parseId(req.params.id);
    if (!maHh) {
      return res.status(400).json({ success: false, message: 'Mã sản phẩm không hợp lệ.' });
    }

    const existing = await sanPhamModel.getById(maHh);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy sản phẩm.' });
    }

    const result = await sanPhamModel.remove(maHh);
    if (result.action === 'SOFT_DELETED') {
      return res.json({
        success: true,
        softDeleted: true,
        message: `Sản phẩm "${existing.ten_hh}" đã phát sinh giao dịch nên được chuyển sang trạng thái Ngừng bán.`,
        data: result.item,
      });
    }

    if (existing.hinh_anh) {
      removeUploadedFileSafely(existing.hinh_anh);
    }

    return res.json({
      success: true,
      softDeleted: false,
      message: `Đã xóa vĩnh viễn sản phẩm "${existing.ten_hh}".`,
    });
  } catch (error) {
    if (error?.number === 547) {
      const maHh = parseId(req.params.id);
      const updated = await sanPhamModel.updateStatus(maHh, 'NGUNG_BAN');
      return res.json({
        success: true,
        softDeleted: true,
        message: 'Sản phẩm đang có dữ liệu liên kết nên đã chuyển sang trạng thái Ngừng bán.',
        data: updated,
      });
    }
    return next(error);
  }
}

async function addUnit(req, res, next) {
  try {
    const maHh = parseId(req.params.id);
    if (!maHh) {
      return res.status(400).json({ success: false, message: 'Mã sản phẩm không hợp lệ.' });
    }

    const product = await sanPhamModel.getById(maHh);
    if (!product) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy sản phẩm.' });
    }

    const tenDv = String(req.body?.ten_dv || '').trim();
    const heSo = Number(req.body?.he_so_quy_doi);
    const giaBan = Number(req.body?.gia_ban);

    if (!tenDv || tenDv.length > 30) {
      return res.status(400).json({ success: false, message: 'Tên đơn vị phải từ 1 đến 30 ký tự.' });
    }
    if (!Number.isFinite(heSo) || heSo <= 1) {
      return res.status(400).json({ success: false, message: 'Hệ số quy đổi phải lớn hơn 1.' });
    }
    if (!Number.isFinite(giaBan) || giaBan < 0) {
      return res.status(400).json({ success: false, message: 'Giá bán không hợp lệ.' });
    }

    const duplicate = (product.tat_ca_don_vi || []).find(
      (u) => u.ten_dv.toLowerCase() === tenDv.toLowerCase()
    );
    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: `Đơn vị "${tenDv}" đã tồn tại ở sản phẩm này.`,
      });
    }

    const created = await sanPhamModel.addUnit(maHh, {
      ten_dv: tenDv,
      he_so_quy_doi: heSo,
      gia_ban: giaBan,
    });

    return res.status(201).json({
      success: true,
      message: 'Thêm đơn vị quy đổi thành công.',
      data: created,
    });
  } catch (error) {
    return next(error);
  }
}

async function updateUnit(req, res, next) {
  try {
    const maHh = parseId(req.params.id);
    const maDv = parseId(req.params.unitId);
    if (!maHh || !maDv) {
      return res.status(400).json({ success: false, message: 'Mã sản phẩm hoặc đơn vị không hợp lệ.' });
    }

    const existingUnit = await sanPhamModel.getUnitById(maHh, maDv);
    if (!existingUnit) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy đơn vị tính.' });
    }

    const tenDv = String(req.body?.ten_dv || '').trim();
    const heSo = existingUnit.la_don_vi_co_so ? 1 : Number(req.body?.he_so_quy_doi);
    const giaBan = Number(req.body?.gia_ban);

    if (!tenDv || tenDv.length > 30) {
      return res.status(400).json({ success: false, message: 'Tên đơn vị phải từ 1 đến 30 ký tự.' });
    }
    if (!existingUnit.la_don_vi_co_so && (!Number.isFinite(heSo) || heSo <= 1)) {
      return res.status(400).json({ success: false, message: 'Hệ số quy đổi phải lớn hơn 1.' });
    }
    if (!Number.isFinite(giaBan) || giaBan < 0) {
      return res.status(400).json({ success: false, message: 'Giá bán không hợp lệ.' });
    }

    const updated = await sanPhamModel.updateUnit(maHh, maDv, {
      ten_dv: tenDv,
      he_so_quy_doi: heSo,
      gia_ban: giaBan,
    });

    return res.json({
      success: true,
      message: 'Cập nhật đơn vị quy đổi thành công.',
      data: updated,
    });
  } catch (error) {
    return next(error);
  }
}

async function removeUnit(req, res, next) {
  try {
    const maHh = parseId(req.params.id);
    const maDv = parseId(req.params.unitId);
    if (!maHh || !maDv) {
      return res.status(400).json({ success: false, message: 'Mã sản phẩm hoặc đơn vị không hợp lệ.' });
    }

    const existingUnit = await sanPhamModel.getUnitById(maHh, maDv);
    if (!existingUnit) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy đơn vị tính.' });
    }
    if (existingUnit.la_don_vi_co_so) {
      return res.status(400).json({
        success: false,
        message: 'Không thể xóa đơn vị tính cơ bản của sản phẩm.',
      });
    }

    await sanPhamModel.removeUnit(maHh, maDv);
    return res.json({
      success: true,
      message: `Đã xóa đơn vị "${existingUnit.ten_dv}".`,
    });
  } catch (error) {
    if (error?.number === 547) {
      return res.status(409).json({
        success: false,
        message: 'Không thể xóa đơn vị tính vì đã phát sinh giao dịch.',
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
  toggleStatus,
  remove,
  addUnit,
  updateUnit,
  removeUnit,
};
