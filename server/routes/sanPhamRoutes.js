const express = require('express');
const sanPhamController = require('../controllers/sanPhamController');
const { requireAuth } = require('../middlewares/xacThucMiddleware');
const { uploadProductImage } = require('../middlewares/uploadMiddleware');

const router = express.Router();

router.use(requireAuth);

router.get('/', sanPhamController.getList);
router.get('/:id', sanPhamController.getDetail);
router.post('/', uploadProductImage.single('hinh_anh'), sanPhamController.create);
router.put('/:id', uploadProductImage.single('hinh_anh'), sanPhamController.update);
router.patch('/:id/trang-thai', sanPhamController.toggleStatus);
router.delete('/:id', sanPhamController.remove);

// Quản lý đơn vị quy đổi đi kèm sản phẩm
router.post('/:id/don-vi', sanPhamController.addUnit);
router.put('/:id/don-vi/:unitId', sanPhamController.updateUnit);
router.delete('/:id/don-vi/:unitId', sanPhamController.removeUnit);

module.exports = router;
