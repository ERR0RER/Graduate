import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from "url";
import { myContainer } from '../Config/container.js';
import { TYPES } from '../Config/types.js';
import { validateUpload } from '../Middleware/middleware.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();
const uploadDir = path.join(__dirname, '..', '..', 'uploads');

if (!fs.existsSync(uploadDir)) {
	fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
	destination: (req, file, cb) => {
		cb(null, uploadDir);
	},
	filename: (req, file, cb) => {
		cb(null, Date.now() + path.extname(file.originalname));
	}
});

const upload = multer({ storage });
const controller = myContainer.get(TYPES.AnalyzeController);

router.post('/analyze', upload.single('file'), validateUpload, controller.analyzeFile.bind(controller));
router.post('/export', controller.exportFile.bind(controller));

export default router;