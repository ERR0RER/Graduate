import 'dotenv/config';
import Groq from "groq-sdk";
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

const uploadDir = path.join(__dirname, '..', 'uploads');

if (!fs.existsSync(uploadDir)) {
	fs.mkdirSync(uploadDir);
}

const VISION_MODEL = 'meta-llama/llama-4-scout-17b-16e-instruct';
const TEXT_MODEL = 'llama-3.3-70b-versatile';
const USER_ROLE = 'user';
const HTML_LAYOUT = '../client/mainPage.html';
const ANALYZE_INTERFACE = '/api/v1/analyze';
const PROMPT = `Действуй как профессиональный аналитик документов. Твоя задача — извлечь данные и представить их в строгом текстовом виде БЕЗ использования Markdown (никаких решеток, звездочек и жирного шрифта).
Используй следующую структуру:
ТИП ДОКУМЕНТА: (название)
ОСНОВНЫЕ РЕКВИЗИТЫ: (дата, номер, ИНН/БИК если есть)
СТОРОНЫ: (кто выдал, кому выдано)
СУТЬ: (краткое содержание в 3-4 предложениях)
ИТОГОВЫЕ ЗНАЧЕНИЯ: (суммы, сроки или ключевые показатели, различные цены)
Если данных нет, пиши 'Не обнаружено'.`

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
const app = express();

const storage = multer.diskStorage({
	destination: (req, file, cb) => cb(null, 'uploads/'),
	filename: (req, file, cb) => cb(null, Date.now() + path.extname(file.originalname))
});
const upload = multer({ storage });

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../client')));

async function processImage(filePath) {
	const base64Image = fs.readFileSync(filePath).toString('base64');

	const response = await groq.chat.completions.create({
		model: VISION_MODEL,
		messages: [{
			role: USER_ROLE,
			content: [
				{ type: "text", text: PROMPT },
				{ type: "image_url", image_url: { url: `data:image/png;base64,${base64Image}` } }
			]
		}]
	});
	return response.choices[0].message.content;
}

async function processPDF(filePath) {
	const dataBuffer = fs.readFileSync(filePath);
	const data = await pdf(dataBuffer);

	if (!data.text || data.text.trim().length < 10) {
		console.log("Текстовый слой пуст. Вызов Python-конвертера...");
		try {
			return await processScannerPDF(filePath, groq, VISION_MODEL, PROMPT);
		} catch (e) {
			console.error("Ошибка моста Python:", e);
			return "Ошибка при обработке скана через Python-модуль.";
		}
	}

	const response = await groq.chat.completions.create({
		model: TEXT_MODEL,
		messages: [{
			role: USER_ROLE,
			content: `${PROMPT}:\n${data.text}`
		}]
	});
	return response.choices[0].message.content;
}

app.post(ANALYZE_INTERFACE, upload.single('file'), async (req, res) => {
	try {
		if (!req.file) {
			return res.status(400).json({ error: 'Файл не предоставлен' });
		}

		const ext = path.extname(req.file.originalname).toLowerCase();

		if (!['.png', '.jpg', '.jpeg', '.pdf'].includes(ext)) {
			return res.status(415).json({ error: 'Неподдерживаемый формат файла' });
		}

		let analysisText = "";

		if (['.png', '.jpg', '.jpeg'].includes(ext)) {
			analysisText = await processImage(req.file.path);
		}
		if (ext === '.pdf') {
			analysisText = await processPDF(req.file.path);
		}

		res.status(201).json({
			status: 'success',
			data: {
				fileName: req.file.originalname,
				analysis: analysisText,
				timestamp: new Date().toISOString()
			}
		});

	} catch (error) {
		console.error("REST API Error:", error);
		res.status(500).json({
			error: 'Ошибка сервера при анализе файла',
			details: error.message
		});
	} finally {
		if (req.file && req.file.path && fs.existsSync(req.file.path)) {
			try {
				fs.unlinkSync(req.file.path);
				console.log(`Временный файл ${req.file.filename} удален`);
			} catch (unlinkError) {
				console.error("Не удалось удалить файл:", unlinkError);
			}
		}
	}
});

app.get('/', (req, res) => {
	res.sendFile(path.join(__dirname, HTML_LAYOUT));
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
	console.log(`\nСервер запущен!`);
	console.log(`Главная страница: http://localhost:${PORT}`);
	console.log(`API эндпоинт (POST): http://localhost:${PORT}${ANALYZE_INTERFACE}`);
	console.log(`Проверка статуса: http://localhost:${PORT}/api/v1/status\n`);
});