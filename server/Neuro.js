import dotenv from 'dotenv';
import { OpenAI } from "openai";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import express from 'express';
import multer from 'multer';
import cors from 'cors';
import pdf from "pdf-parse-new";

import { processScannerPDF } from './pdfService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const PORT = process.env.PORT || 3000;
const uploadDir = path.resolve(__dirname, '../uploads');

if (!fs.existsSync(uploadDir)) {
	fs.mkdirSync(uploadDir, { recursive: true });
}

const MODEL_CONFIG = {
	VISION_MODEL: 'llava',
	TEXT_MODEL: 'llama3',
	ANALYZE_INTERFACE: '/api/v1/analyze'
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

const PROMPT = `Ты — экспертный аналитик документов. Твоя задача: провести объективный анализ предоставленного изображения. 

ИНСТРУКЦИИ:
1. Пиши СТРОГО на русском языке.
2. Если данных для какого-то пункта нет в тексте, пиши "Не указано", не придумывай информацию.
3. Соблюдай структуру ответа.

СТРУКТУРА АНАЛИЗА:
- ТИП ДОКУМЕНТА: (например, Постановление, Договор, Справка, Заявление).
- ПРЕДМЕТ: (кратко, о чем этот документ).
- ОСНОВНЫЕ РЕКВИЗИТЫ: (дата, номер, город/место издания).
- УЧАСТНИКИ: (организации, должностные лица или граждане, упомянутые в тексте).
- КЛЮЧЕВОЕ СОДЕРЖАНИЕ: (краткий пересказ сути документа в 3-5 предложениях).
- ЗНАЧИМЫЕ ПОКАЗАТЕЛИ: (суммы, сроки, коэффициенты или иные численные данные, если они есть).

ВНИМАНИЕ: Не используй Markdown-разметку (решетки, звездочки). Только текст.`;

app.get('/', (req, res) => {
	res.sendFile(path.resolve(__dirname, '../client/mainPage.html'));
});

async function processImage(filePath) {
	try {
		const base64Image = fs.readFileSync(filePath).toString('base64');
		const response = await localAI.chat.completions.create({
			model: MODEL_CONFIG.VISION_MODEL,
			messages: [{
				role: 'user',
				content: [
					{ type: "text", text: PROMPT },
					{ type: "image_url", image_url: { url: `data:image/jpeg;base64,${base64Image}` } }
				]
			}]
		});
		return response.choices[0].message.content;
	} catch (error) {
		throw error;
	}
}

async function processPDF(filePath) {
	const dataBuffer = fs.readFileSync(filePath);
	const data = await pdf(dataBuffer);

	if (data.text.trim().length < 50) {
		console.log("PDF определен как скан. Запуск Python OCR...");
		return await processScannerPDF(filePath, localAI, MODEL_CONFIG.VISION_MODEL, PROMPT);
	}

	console.log("PDF текстовый. Прямая обработка...");
	const response = await localAI.chat.completions.create({
		model: MODEL_CONFIG.TEXT_MODEL,
		messages: [{
			role: 'user',
			content: `${PROMPT}:\n${data.text}`
		}]
	});
	return response.choices[0].message.content;
}

app.post(MODEL_CONFIG.ANALYZE_INTERFACE, upload.single('file'), async (req, res) => {
	try {
		if (!req.file) return res.status(400).json({ error: 'Файл не предоставлен' });

		const ext = path.extname(req.file.originalname).toLowerCase();
		let analysisText = (ext === '.pdf')
			? await processPDF(req.file.path)
			: await processImage(req.file.path);

		res.status(201).json({
			status: 'success',
			data: {
				fileName: req.file.originalname,
				analysis: analysisText,
				timestamp: new Date().toISOString()
			}
		});
	} catch (error) {
		console.error("Analysis Error:", error);
		res.status(500).json({ error: 'Ошибка анализа', details: error.message });
	} finally {
		if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
	}
});

app.listen(PORT, () => {
	console.log(`\nGraduate AI запущен!`);
	console.log(`Интерфейс: http://localhost:${PORT}`);
	console.log('Режим: Локальный')
	console.log(`VISION MODEL: ${MODEL_CONFIG.VISION_MODEL}
TEXT MODEL: ${MODEL_CONFIG.TEXT_MODEL}`)
});