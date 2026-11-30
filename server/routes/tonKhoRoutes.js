const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middlewares/xacThucMiddleware');
const tonKhoController = require('../controllers/tonKhoController');

// Tất cả route đều yêu cầu xác thực JWT
router.use(requireAuth);

// GET   /api/ton-kho/thong-ke                       — Thống kê tổng quan tồn kho & cảnh báo
router.get('/thong-ke', tonKhoController.getThongKe);

// GET   /api/ton-kho/san-pham                       — Danh sách tồn kho theo sản phẩm
router.get('/san-pham', tonKhoController.getSanPhamTonKho);

// GET   /api/ton-kho/lo-hang                        — Danh sách chi tiết lô hàng & cảnh báo HSD (FEFO)
router.get('/lo-hang', tonKhoController.getLoHang);

// PATCH /api/ton-kho/san-pham/:id/ton-toi-thieu     — Cập nhật nhanh mức tồn tối thiểu
router.patch('/san-pham/:id/ton-toi-thieu', tonKhoController.updateTonToiThieu);

module.exports = router;
