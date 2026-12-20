import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from "url";
import analyzeRoutes from './Routes/analyzeRoutes.js';
import multer from 'multer';

import { MODEL_CONFIG } from './Config/aiConfig.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:3000' }));
app.use(express.json({ limit: '256kb' }));
app.use(express.urlencoded({ extended: false, limit: '256kb' }));
app.use(express.static(path.resolve(__dirname, '../client')));

app.use('/api/v1', analyzeRoutes);

app.use((err, req, res, next) => {
	if (err instanceof multer.MulterError) {
		const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
		return res.status(status).json({ success: false, error: status === 413 ? 'Файл слишком большой. Максимальный размер: 10 МБ.' : 'Некорректная загрузка файла.' });
	}
	if (err) {
		console.error('[API_ERROR]', err);
		return res.status(500).json({ success: false, error: 'Внутренняя ошибка сервера.' });
	}
	next();
});

app.get('/', (req, res) => {
	res.sendFile(path.resolve(__dirname, '../client/index.html'));
});

app.listen(PORT, () => {
	console.log(`\nGraduate AI запущен на http://localhost:${PORT}
Text model: ${MODEL_CONFIG.TEXT_MODEL}
Vision model: ${MODEL_CONFIG.VISION_MODEL}
`);
});
