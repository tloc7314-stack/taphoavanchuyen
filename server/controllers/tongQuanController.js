const tongQuanModel = require('../models/tongQuanModel');
const { buildProductImagePath } = require('../middlewares/uploadMiddleware');

function getHealth(_req, res) {
  res.json({
    success: true,
    message: 'API Hệ thống Quản lý Kho & Bán hàng Tạp Hóa Vân Chuyển đang hoạt động.',
    timestamp: new Date().toISOString(),
  });
}

async function getDatabaseStatus(_req, res) {
  try {
    const data = await tongQuanModel.getDatabaseOverview();
    res.json({
      success: true,
      data,
    });
  } catch (error) {
    res.status(503).json({
      success: false,
      message: 'Không thể kết nối tới SQL Server database ql_taphoa.',
      error: error.message,
      data: {
        connected: false,
      },
    });
  }
}

async function getDashboardSummary(_req, res) {
  try {
    const data = await tongQuanModel.getDashboardSummary();
    res.json({
      success: true,
      data,
    });
  } catch (error) {
    res.status(503).json({
      success: false,
      message: 'Không thể tải dữ liệu thống kê từ SQL Server.',
      error: error.message,
    });
  }
}

function testUploadImage(req, res) {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: 'Vui lòng chọn một tệp hình ảnh (field: image).',
    });
  }

  return res.status(201).json({
    success: true,
    message: 'Tải lên hình ảnh thử nghiệm thành công.',
    data: {
      filename: req.file.filename,
      size: req.file.size,
      mimetype: req.file.mimetype,
      imagePath: buildProductImagePath(req.file.filename),
    },
  });
}

module.exports = {
  getHealth,
  getDatabaseStatus,
  getDashboardSummary,
  testUploadImage,
};
