const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middlewares/xacThucMiddleware');
const khachHangController = require('../controllers/khachHangController');

// Tất cả API khách hàng & công nợ yêu cầu JWT hợp lệ
router.use(requireAuth);

// GET  /api/khach-hang            — Danh sách khách hàng & tổng hợp công nợ
router.get('/', khachHangController.getList);

// GET  /api/khach-hang/:id        — Chi tiết khách hàng, lịch sử mua hàng & công nợ
router.get('/:id', khachHangController.getDetail);

// PUT  /api/khach-hang/:id        — Cập nhật thông tin khách hàng
router.put('/:id', khachHangController.update);

// POST /api/khach-hang/:id/tra-no — Ghi nhận thanh toán / trả nợ (SQL Transaction)
router.post('/:id/tra-no', khachHangController.traNo);

module.exports = router;
