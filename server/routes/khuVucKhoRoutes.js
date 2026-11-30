const express = require('express');
const khuVucKhoController = require('../controllers/khuVucKhoController');
const { requireAuth } = require('../middlewares/xacThucMiddleware');

const router = express.Router();

router.use(requireAuth);

router.get('/', khuVucKhoController.getList);
router.get('/:id', khuVucKhoController.getDetail);
router.post('/', khuVucKhoController.create);
router.put('/:id', khuVucKhoController.update);
router.delete('/:id', khuVucKhoController.remove);

module.exports = router;
