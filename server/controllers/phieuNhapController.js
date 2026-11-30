const phieuNhapModel = require('../models/phieuNhapModel');
const { parseInvoicePdfBuffer } = require('../utils/pdfInvoiceParser');

function parsePositiveInt(raw) {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function isValidDateOnly(str) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(str || '').trim())) return false;
  const date = new Date(`${str}T00:00:00`);
  return !Number.isNaN(date.getTime());
}

/**
 * GET /api/phieu-nhap
 */
async function getList(req, res, next) {
  try {
    const { search = '', ma_ncc = '', tu_ngay = '', den_ngay = '' } = req.query;

    if (tu_ngay && !isValidDateOnly(tu_ngay)) {
      return res.status(400).json({ success: false, message: 'Ngày bắt đầu (tu_ngay) không hợp lệ.' });
    }
    if (den_ngay && !isValidDateOnly(den_ngay)) {
      return res.status(400).json({ success: false, message: 'Ngày kết thúc (den_ngay) không hợp lệ.' });
    }

    const items = await phieuNhapModel.getAll({
      search,
      ma_ncc: ma_ncc ? parsePositiveInt(ma_ncc) : null,
      tu_ngay: tu_ngay || '',
      den_ngay: den_ngay || '',
    });

    return res.json({
      success: true,
      data: items,
      total: items.length,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/phieu-nhap/:id
 */
async function getDetail(req, res, next) {
  try {
    const maPn = parsePositiveInt(req.params.id);
    if (!maPn) {
      return res.status(400).json({ success: false, message: 'Mã phiếu nhập không hợp lệ.' });
    }

    const phieuNhap = await phieuNhapModel.getById(maPn);
    if (!phieuNhap) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy phiếu nhập kho.' });
    }

    return res.json({
      success: true,
      data: phieuNhap,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/phieu-nhap/parse-pdf
 */
async function parsePdf(req, res, next) {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng chọn tệp hóa đơn PDF để tải lên.',
      });
    }

    const referenceData = await phieuNhapModel.getReferenceDataForPdf();
    const parsed = await parseInvoicePdfBuffer(req.file.buffer, referenceData);

    // Đảm bảo giá nhập luôn là phần nguyên (cắt bỏ phần thập phân nếu có)
    if (Array.isArray(parsed.items)) {
      parsed.items = parsed.items.map((item) => {
        if (item.gia_nhap === '' || item.gia_nhap === null || item.gia_nhap === undefined) {
          return { ...item, gia_nhap: '' };
        }
        const intPrice = Math.trunc(Number(item.gia_nhap));
        return {
          ...item,
          gia_nhap: Number.isFinite(intPrice) && intPrice >= 0 ? intPrice : '',
        };
      });
    }

    return res.json({
      success: true,
      message:
        parsed.items.length > 0
          ? `Đã bóc tách ${parsed.items.length} dòng hàng từ hóa đơn (${parsed.ten_mau_hoa_don}).`
          : 'Không tìm thấy dòng hàng nào trong tệp PDF. Vui lòng kiểm tra lại định dạng hóa đơn hoặc thêm thủ công.',
      data: parsed,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/phieu-nhap
 */
async function create(req, res, next) {
  try {
    const maNcc = req.body?.ma_ncc ? parsePositiveInt(req.body.ma_ncc) : null;
    let newNcc = null;

    if (!maNcc) {
      const rawNewNcc = req.body?.new_ncc;
      if (!rawNewNcc || typeof rawNewNcc !== 'object') {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng chọn nhà cung cấp hoặc xác nhận thông tin nhà cung cấp mới.',
        });
      }

      const tenNcc = String(rawNewNcc.ten_ncc || '').trim();
      const soDienThoai = String(rawNewNcc.so_dien_thoai || '').trim();
      const diaChi = String(rawNewNcc.dia_chi || '').trim();
      const nhomHang = String(rawNewNcc.nhom_hang || '').trim() || 'Khác';
      const sanPhamThuongHieu = String(rawNewNcc.san_pham_thuong_hieu || '').trim();

      if (!tenNcc) {
        return res.status(400).json({
          success: false,
          message: 'Vui lòng nhập tên nhà cung cấp mới.',
        });
      }
      if (tenNcc.length > 150) {
        return res.status(400).json({
          success: false,
          message: 'Tên nhà cung cấp mới không được vượt quá 150 ký tự.',
        });
      }
      if (soDienThoai.length > 15) {
        return res.status(400).json({
          success: false,
          message: 'Số điện thoại nhà cung cấp không được vượt quá 15 ký tự.',
        });
      }
      if (diaChi.length > 255) {
        return res.status(400).json({
          success: false,
          message: 'Địa chỉ nhà cung cấp không được vượt quá 255 ký tự.',
        });
      }
      if (nhomHang.length > 100) {
        return res.status(400).json({
          success: false,
          message: 'Nhóm hàng không được vượt quá 100 ký tự.',
        });
      }

      newNcc = {
        ten_ncc: tenNcc,
        so_dien_thoai: soDienThoai,
        dia_chi: diaChi,
        nhom_hang: nhomHang,
        san_pham_thuong_hieu: sanPhamThuongHieu.slice(0, 150),
      };
    }

    let ngayNhap = null;
    if (req.body?.ngay_nhap) {
      const parsedDate = new Date(req.body.ngay_nhap);
      if (Number.isNaN(parsedDate.getTime())) {
        return res.status(400).json({ success: false, message: 'Ngày nhập kho không hợp lệ.' });
      }
      ngayNhap = String(req.body.ngay_nhap).trim();
    }

    const ghiChu = String(req.body?.ghi_chu || '').trim();
    if (ghiChu.length > 255) {
      return res.status(400).json({ success: false, message: 'Ghi chú không được vượt quá 255 ký tự.' });
    }

    const rawItems = req.body?.chi_tiet;
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Phiếu nhập phải có ít nhất 1 dòng hàng hóa.',
      });
    }

    const normalizedItems = [];
    for (let i = 0; i < rawItems.length; i += 1) {
      const row = rawItems[i];
      const rowLabel = `Dòng ${i + 1}`;
      const soLuong = Number(row?.so_luong);
      const giaNhap =
        row?.gia_nhap === '' || row?.gia_nhap === null || row?.gia_nhap === undefined
          ? NaN
          : Number(row.gia_nhap);
      const maKhuVuc = row?.ma_khu_vuc ? parsePositiveInt(row.ma_khu_vuc) : null;
      const hanSuDung = row?.han_su_dung ? String(row.han_su_dung).trim().slice(0, 10) : null;

      if (!Number.isFinite(soLuong) || soLuong <= 0) {
        return res.status(400).json({ success: false, message: `${rowLabel}: Số lượng nhập phải lớn hơn 0.` });
      }
      if (!Number.isFinite(giaNhap) || giaNhap < 0) {
        return res.status(400).json({
          success: false,
          message: `${rowLabel}: Giá nhập phải là số không âm (0đ nếu là hàng khuyến mãi).`,
        });
      }
      if (hanSuDung && !isValidDateOnly(hanSuDung)) {
        return res.status(400).json({
          success: false,
          message: `${rowLabel}: Hạn sử dụng không đúng định dạng YYYY-MM-DD.`,
        });
      }

      const taoMoi = Boolean(row?.tao_moi);
      if (taoMoi) {
        const np = row?.new_product || {};
        const tenHh = String(np.ten_hh || '').trim();
        const maVach = String(np.ma_vach || '').trim();
        const maLoai = parsePositiveInt(np.ma_loai);
        const prodKhuVuc = parsePositiveInt(maKhuVuc || np.ma_khu_vuc);
        const donViNhap = String(np.don_vi_nhap || '').trim();
        const heSoQuyDoi = Number(np.he_so_quy_doi || 1);
        const donViCoSo = String(np.don_vi_co_so || '').trim();
        const giaBan =
          np.gia_ban === '' || np.gia_ban === null || np.gia_ban === undefined
            ? NaN
            : Number(np.gia_ban);
        const giaBanCoSo =
          np.gia_ban_co_so === '' || np.gia_ban_co_so === null || np.gia_ban_co_so === undefined
            ? null
            : Number(np.gia_ban_co_so);

        if (!tenHh) {
          return res.status(400).json({ success: false, message: `${rowLabel}: Vui lòng nhập tên sản phẩm mới.` });
        }
        if (tenHh.length > 150) {
          return res.status(400).json({
            success: false,
            message: `${rowLabel}: Tên sản phẩm mới không được vượt quá 150 ký tự.`,
          });
        }
        if (maVach.length > 50) {
          return res.status(400).json({
            success: false,
            message: `${rowLabel}: Mã vạch không được vượt quá 50 ký tự.`,
          });
        }
        if (!maLoai) {
          return res.status(400).json({ success: false, message: `${rowLabel} (${tenHh}): Vui lòng chọn loại hàng.` });
        }
        if (!prodKhuVuc) {
          return res.status(400).json({ success: false, message: `${rowLabel} (${tenHh}): Vui lòng chọn khu vực kho.` });
        }
        if (!donViNhap || donViNhap.length > 30) {
          return res.status(400).json({
            success: false,
            message: `${rowLabel} (${tenHh}): Đơn vị nhập không hợp lệ (tối đa 30 ký tự).`,
          });
        }
        if (!Number.isFinite(heSoQuyDoi) || heSoQuyDoi < 1) {
          return res.status(400).json({
            success: false,
            message: `${rowLabel} (${tenHh}): Hệ số quy đổi phải >= 1.`,
          });
        }
        if (heSoQuyDoi > 1 && donViCoSo.length > 30) {
          return res.status(400).json({
            success: false,
            message: `${rowLabel} (${tenHh}): Tên đơn vị cơ sở không được vượt quá 30 ký tự.`,
          });
        }
        if (!Number.isFinite(giaBan) || giaBan < 0) {
          return res.status(400).json({
            success: false,
            message: `${rowLabel} (${tenHh}): Vui lòng nhập giá bán hợp lệ.`,
          });
        }
        if (giaBanCoSo !== null && (!Number.isFinite(giaBanCoSo) || giaBanCoSo < 0)) {
          return res.status(400).json({
            success: false,
            message: `${rowLabel} (${tenHh}): Giá bán đơn vị cơ sở không hợp lệ.`,
          });
        }

        normalizedItems.push({
          tao_moi: true,
          new_product: {
            ten_hh: tenHh,
            ma_vach: maVach,
            ma_loai: maLoai,
            ma_khu_vuc: prodKhuVuc,
            don_vi_nhap: donViNhap,
            he_so_quy_doi: heSoQuyDoi,
            don_vi_co_so: donViCoSo || 'Cái',
            gia_ban: giaBan,
            gia_ban_co_so: giaBanCoSo,
            ton_toi_thieu: Number(np.ton_toi_thieu || 0),
          },
          so_luong: soLuong,
          gia_nhap: giaNhap,
          han_su_dung: hanSuDung,
          ma_khu_vuc: prodKhuVuc,
        });
      } else {
        const maHh = parsePositiveInt(row?.ma_hh);
        const maDv = parsePositiveInt(row?.ma_dv);
        if (!maHh) {
          return res.status(400).json({ success: false, message: `${rowLabel}: Vui lòng chọn sản phẩm.` });
        }
        if (!maDv) {
          return res.status(400).json({ success: false, message: `${rowLabel}: Vui lòng chọn đơn vị nhập.` });
        }

        normalizedItems.push({
          tao_moi: false,
          ma_hh: maHh,
          ma_dv: maDv,
          so_luong: soLuong,
          gia_nhap: giaNhap,
          han_su_dung: hanSuDung,
          ma_khu_vuc: maKhuVuc,
        });
      }
    }

    const created = await phieuNhapModel.create({
      ma_ncc: maNcc,
      new_ncc: newNcc,
      ma_nd: req.user.ma_nd,
      ngay_nhap: ngayNhap,
      ghi_chu: ghiChu,
      chi_tiet: normalizedItems,
    });

    const extras = [];
    if (created.created_new_supplier) extras.push('đã tạo mới nhà cung cấp');
    if (created.created_product_ids?.length > 0) {
      extras.push(`đã tạo mới ${created.created_product_ids.length} sản phẩm`);
    }
    const extraText = extras.length > 0 ? ` (${extras.join(', ')})` : '';

    return res.status(201).json({
      success: true,
      message: `Đã lập phiếu nhập kho #${created.ma_pn}${extraText} và cập nhật tồn kho thành công.`,
      data: created,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getList,
  getDetail,
  parsePdf,
  create,
};
