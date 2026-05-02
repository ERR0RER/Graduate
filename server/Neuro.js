import dotenv from 'dotenv';
import { OpenAI } from "openai";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import express from 'express';
import multer from 'multer';
import cors from 'cors';
import pdf from "pdf-parse-new";
import mammoth from 'mammoth';

import { validateUpload } from './Middleware/middleware.js';
import { processMedia } from './imageExtractionService.js';
import { generateExport } from './exportService.js';
import { processDocx, processImage, processPDF } from './utils.js';

import { DOCUMENT_PROMPTS } from './prompts.js'

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const PORT = process.env.PORT || 3000;
const uploadDir = path.resolve(__dirname, '../uploads');
const extractedDir = path.resolve(__dirname, '../uploads/extracted');

if (!fs.existsSync(uploadDir)) {
	fs.mkdirSync(uploadDir, { recursive: true });
}

if (fs.existsSync(extractedDir)) {
	fs.rmSync(extractedDir, { recursive: true, force: true });
}
fs.mkdirSync(extractedDir, { recursive: true });

const MODEL_CONFIG = {
	VISION_MODEL: 'moondream',
	TEXT_MODEL: 'gemma',
	ANALYZE_INTERFACE: '/api/v1/analyze',
	EXPORT_INTERFACE: '/api/v1/export'
}

const localAI = new OpenAI({
	baseURL: "http://127.0.0.1:11434/v1",
	apiKey: "ollama",
});

const app = express();
const storage = multer.diskStorage({
	destination: (req, file, cb) => cb(null, uploadDir),
	filename: (req, file, cb) => cb(null, Date.now() + path.extname(file.originalname))
});
const upload = multer({ storage });

app.use(cors());
app.use(express.json());
app.use(express.static(path.resolve(__dirname, '../client')));
app.use('/uploads', express.static(uploadDir));

app.get('/', (req, res) => {
	res.sendFile(path.resolve(__dirname, '../client/mainPage.html'));
});

app.post(MODEL_CONFIG.ANALYZE_INTERFACE,
	upload.single('file'),
	validateUpload,
	async (req, res)=> {
	const startTime = Date.now();
	console.log(`>>> [SERVER]: Получен запрос на анализ. Файл: ${req?.file?.originalname}`);

	let analysisResult;
	let mediaResults = [];
	let formattedMedia = [];

	try {
		const { customPrompt } = req.body;

		const activePrompt = (customPrompt && customPrompt.trim().length > 2)
			? customPrompt.trim()
			: DOCUMENT_PROMPTS.DEFAULT_ANALYST;

		const ext = path.extname(req.file.originalname).toLowerCase();

		console.log(`[Шаг 1]: Запуск текстового анализа (${ext})...`);
		if (ext === '.pdf') {
			analysisResult = await processPDF(
				req.file.path,
				activePrompt,
				MODEL_CONFIG.TEXT_MODEL,
				MODEL_CONFIG.VISION_MODEL,
				localAI,
			);
		} else if (ext === '.docx') {
			analysisResult = await processDocx(
				req.file.path,
				activePrompt,
				MODEL_CONFIG.TEXT_MODEL,
				localAI,
			);
		} else if (['.jpg', '.jpeg', '.png'].includes(ext)) {
			analysisResult = await processImage(
				req.file.path,
				activePrompt,
				MODEL_CONFIG.VISION_MODEL,
				localAI,
			);
		}
		console.log("[Шаг 1 завершен]");

		await new Promise(resolve => setTimeout(resolve, 1500));

		console.log("[Шаг 2]: Поиск и описание изображений...");
		mediaResults = await processMedia(req.file.path, localAI, MODEL_CONFIG.VISION_MODEL);

		if (mediaResults && Array.isArray(mediaResults)) {
			formattedMedia = mediaResults
				.filter(img => img && (img.path || img.url))
				.map(img => {
					const imgPath = img.path || img.url;
					const relativePath = path.relative(path.resolve(__dirname, '..'), imgPath);
					console.log(`width: ${img.width || 0}\nheight: ${img.height || 0}`)
					return {
						url: `/${relativePath.replace(/\\/g, '/')}`,
						description: img.description || "Описание отсутствует",
						width: img.width || 0,
						height: img.height || 0
					};
				});
		}

		console.log(`[Шаг 2 завершен]. Найдено картинок: ${formattedMedia.length}`);

		res.status(201).json({
			status: 'success',
			data: {
				fileName: req.file.originalname,
				analysis: analysisResult,
				images: formattedMedia,
				timestamp: new Date().toISOString(),
				promptUsed: customPrompt || DOCUMENT_PROMPTS.DEFAULT_ANALYST
			},
			error: null,
			meta: {
				duration: ((Date.now() - startTime) / 1000).toFixed(2) + "s",
				model: MODEL_CONFIG.TEXT_MODEL
			}
		});

	} catch (error) {
		console.error("[!] КРИТИЧЕСКАЯ ОШИБКА АНАЛИЗА:", error);
		res.status(500).json({
			error: 'Ошибка анализа',
			details: error.message
		});
	} finally {
		if (req.file && fs.existsSync(req.file.path)) {
			try {
				fs.unlinkSync(req.file.path);
				console.log("Временный файл документа удален.");
			} catch (e) {
				console.error('Ошибка при удалении:' + e)
			}
		}
	}
});

app.post(MODEL_CONFIG.EXPORT_INTERFACE, async (req, res) => {
	try {
		const { format, data } = req.body;
		if (!format || !data || !data.analysis) {
			return res.status(400).json({ error: 'Недостаточно данных для экспорта' });
		}

		const { outputPath, outputFileName } = await generateExport(format, data);

		res.download(outputPath, outputFileName, (err) => {
			if (!err && fs.existsSync(outputPath)) {
				fs.unlinkSync(outputPath);
			}
		});
	} catch (error) {
		res.status(500).json({ error: 'Export failed', details: error.message });
	}
});

app.listen(PORT, () => {
	console.log(`\nGraduate AI запущен!`);
	console.log(`Интерфейс: http://localhost:${PORT}`);
	console.log(`VISION MODEL: ${MODEL_CONFIG.VISION_MODEL}`);
	console.log(`TEXT MODEL: ${MODEL_CONFIG.TEXT_MODEL}`);
});