const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middlewares/xacThucMiddleware');
const phieuXuatController = require('../controllers/phieuXuatController');

// Tất cả route yêu cầu JWT
router.use(requireAuth);

// GET  /api/phieu-xuat            — Danh sách phiếu xuất (hỗ trợ tìm kiếm, lọc loại, khoảng ngày)
router.get('/', phieuXuatController.getList);

// GET  /api/phieu-xuat/danh-muc   — Dữ liệu danh mục phục vụ lập phiếu xuất
router.get('/danh-muc', phieuXuatController.getReferenceData);

// GET  /api/phieu-xuat/:id        — Chi tiết 1 phiếu xuất kèm danh sách lô đã trừ
router.get('/:id', phieuXuatController.getDetail);

// POST /api/phieu-xuat            — Tạo mới phiếu xuất (BAN_SI hoặc XUAT_HUY)
router.post('/', phieuXuatController.create);

module.exports = router;
