const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middlewares/xacThucMiddleware');
const hoaDonController = require('../controllers/hoaDonController');

// Tất cả route đều yêu cầu JWT hợp lệ
router.use(requireAuth);

// GET  /api/hoa-don/danh-muc — Dữ liệu danh mục phục vụ POS
router.get('/danh-muc', hoaDonController.getReferenceData);

// GET  /api/hoa-don          — Danh sách & tra cứu hóa đơn
router.get('/', hoaDonController.getList);

// GET  /api/hoa-don/:id      — Chi tiết hóa đơn (xem & in lại K80)
router.get('/:id', hoaDonController.getDetail);

// POST /api/hoa-don          — Tạo hóa đơn bán lẻ tại quầy
router.post('/', hoaDonController.create);

module.exports = router;
