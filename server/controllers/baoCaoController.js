const baoCaoModel = require('../models/baoCaoModel');

/**
 * GET /api/bao-cao/doanh-thu
 * Báo cáo doanh thu tổng, lợi nhuận ước tính & chuỗi theo ngày/tháng.
 * Query: tu_ngay, den_ngay, kieu_xem (NGAY | THANG)
 */
async function getDoanhThu(req, res, next) {
  try {
    const tu_ngay = req.query?.tu_ngay || '';
    const den_ngay = req.query?.den_ngay || '';
    const kieu_xem = req.query?.kieu_xem || req.query?.group_by || req.query?.mode || 'NGAY';

    const data = await baoCaoModel.getDoanhThu({ tu_ngay, den_ngay, kieu_xem });
    return res.json({
      success: true,
      data,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/bao-cao/san-pham
 * Thống kê doanh thu & số lượng bán ra (quy đổi đơn vị cơ sở) theo từng mặt sản phẩm.
 * Query: tu_ngay, den_ngay, search, ma_loai
 */
async function getDoanhThuSanPham(req, res, next) {
  try {
    const tu_ngay = req.query?.tu_ngay || '';
    const den_ngay = req.query?.den_ngay || '';
    const search = req.query?.search || '';
    const ma_loai = req.query?.ma_loai || null;

    const data = await baoCaoModel.getDoanhThuSanPham({
      tu_ngay,
      den_ngay,
      search,
      ma_loai,
    });
    return res.json({
      success: true,
      data,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/bao-cao/ton-kho
 * Thống kê hàng tồn kho hiện tại, giá nhập, tổng giá trị vốn & trạng thái tồn.
 * Query: search, ma_khu_vuc, ma_loai, trang_thai_ton
 */
async function getTonKho(req, res, next) {
  try {
    const search = req.query?.search || '';
    const ma_khu_vuc = req.query?.ma_khu_vuc || null;
    const ma_loai = req.query?.ma_loai || null;
    const trang_thai_ton = req.query?.trang_thai_ton || 'TAT_CA';

    const data = await baoCaoModel.getTonKho({
      search,
      ma_khu_vuc,
      ma_loai,
      trang_thai_ton,
    });
    return res.json({
      success: true,
      data,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/bao-cao/cong-no
 * Thống kê tổng dư nợ phải thu và danh sách toàn bộ khách hàng đang có nợ (tong_no > 0).
 * Query: search
 */
async function getCongNo(req, res, next) {
  try {
    const search = req.query?.search || '';
    const data = await baoCaoModel.getCongNo({ search });
    return res.json({
      success: true,
      data,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/bao-cao/backups
 * Liệt kê danh sách các file sao lưu trong thư mục server/backups/.
 */
async function getBackups(req, res, next) {
  try {
    const files = await baoCaoModel.getBackupHistory();
    return res.json({
      success: true,
      data: files,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/bao-cao/backup
 * Sao lưu cơ sở dữ liệu ql_taphoa vào server/backups/ (SQL Server .bak hoặc fallback JSON).
 * Lưu ý: Hệ thống dùng chung 1 tài khoản req.user.ma_nd cho toàn tiệm.
 */
async function backupDatabase(req, res, next) {
  try {
    const ma_nd = req.user.ma_nd;
    const result = await baoCaoModel.backupDatabase(ma_nd);
    return res.status(201).json({
      success: true,
      message: `Sao lưu dữ liệu thành công: ${result.file_name} (${result.size_formatted}).`,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/bao-cao/backup/:fileName/download
 * Tải xuống một file sao lưu trong server/backups/.
 */
async function downloadBackup(req, res, next) {
  try {
    const { fileName, fullPath } = baoCaoModel.resolveBackupFilePath(req.params.fileName);
    return res.download(fullPath, fileName);
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getDoanhThu,
  getDoanhThuSanPham,
  getTonKho,
  getCongNo,
  getBackups,
  backupDatabase,
  downloadBackup,
};
