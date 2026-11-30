const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middlewares/xacThucMiddleware');
const baoCaoController = require('../controllers/baoCaoController');

// Tất cả API Báo cáo thống kê & Sao lưu đều yêu cầu JWT hợp lệ
router.use(requireAuth);

// GET  /api/bao-cao/doanh-thu                  — Báo cáo doanh thu tổng & lợi nhuận ước tính
router.get('/doanh-thu', baoCaoController.getDoanhThu);

// GET  /api/bao-cao/san-pham                   — Thống kê doanh thu theo từng sản phẩm
router.get('/san-pham', baoCaoController.getDoanhThuSanPham);

// GET  /api/bao-cao/ton-kho                    — Thống kê hàng tồn kho & giá trị vốn
router.get('/ton-kho', baoCaoController.getTonKho);

// GET  /api/bao-cao/cong-no                    — Thống kê công nợ khách hàng
router.get('/cong-no', baoCaoController.getCongNo);

// GET  /api/bao-cao/backups                    — Lịch sử các bản sao lưu trong server/backups/
router.get('/backups', baoCaoController.getBackups);

// POST /api/bao-cao/backup                     — Thực thi sao lưu CSDL ql_taphoa
router.post('/backup', baoCaoController.backupDatabase);

// GET  /api/bao-cao/backup/:fileName/download  — Tải xuống tệp sao lưu
router.get('/backup/:fileName/download', baoCaoController.downloadBackup);

module.exports = router;
