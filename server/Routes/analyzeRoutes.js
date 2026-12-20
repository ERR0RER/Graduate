import express from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from "url";
import { myContainer } from '../Config/container.js';
import { TYPES } from '../Config/types.js';
import { validateUpload } from '../Middleware/middleware.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();
const uploadDir = path.resolve(__dirname, '../../uploads');

const storage = multer.diskStorage({
	destination: (req, file, cb) => cb(null, uploadDir),
	filename: (req, file, cb) => cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${path.extname(file.originalname).toLowerCase()}`)
});
const allowedTypes = new Map([
	['.pdf', ['application/pdf']],
	['.docx', ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/octet-stream']],
	['.jpg', ['image/jpeg']], ['.jpeg', ['image/jpeg']], ['.png', ['image/png']]
]);
const upload = multer({
	storage,
	limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 10, fieldSize: 256 * 1024 },
	fileFilter: (req, file, cb) => {
		const ext = path.extname(file.originalname || '').toLowerCase();
		const mimeTypes = allowedTypes.get(ext);
		if (!mimeTypes || !mimeTypes.includes(file.mimetype)) return cb(new multer.MulterError('LIMIT_UNEXPECTED_FILE', 'file'));
		cb(null, true);
	}
});

const controller = myContainer.get(TYPES.AnalyzeController);

router.post('/analyze', upload.single('file'), validateUpload, controller.analyzeFile.bind(controller));
router.post('/export', controller.exportFile.bind(controller));

export default router;
