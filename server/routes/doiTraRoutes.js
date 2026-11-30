const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middlewares/xacThucMiddleware');
const doiTraController = require('../controllers/doiTraController');

// Tất cả route đều yêu cầu JWT hợp lệ
router.use(requireAuth);

// GET  /api/doi-tra/danh-muc        — Danh mục sản phẩm & ĐVT phục vụ đổi sang sản phẩm khác
router.get('/danh-muc', doiTraController.getReferenceData);

// GET  /api/doi-tra/tra-cuu-hoa-don — Tra cứu hóa đơn gốc theo mã #id/id, tên khách, SĐT
router.get('/tra-cuu-hoa-don', doiTraController.traCuuHoaDon);

// GET  /api/doi-tra                 — Danh sách & lịch sử phiếu đổi trả
router.get('/', doiTraController.getList);

// GET  /api/doi-tra/:id             — Chi tiết phiếu đổi trả
router.get('/:id', doiTraController.getDetail);

// POST /api/doi-tra                 — Lập phiếu đổi / trả hàng hóa
router.post('/', doiTraController.create);

module.exports = router;
