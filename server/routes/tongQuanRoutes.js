const express = require('express');
const tongQuanController = require('../controllers/tongQuanController');
const { uploadProductImage } = require('../middlewares/uploadMiddleware');

const router = express.Router();

router.get('/health', tongQuanController.getHealth);
router.get('/db-status', tongQuanController.getDatabaseStatus);
router.get('/dashboard', tongQuanController.getDashboardSummary);
router.post('/upload-test', uploadProductImage.single('image'), tongQuanController.testUploadImage);

module.exports = router;
