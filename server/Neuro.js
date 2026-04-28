import dotenv from 'dotenv';
import { OpenAI } from "openai";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import express from 'express';
import multer from 'multer';
import cors from 'cors';
import pdf from "pdf-parse-new";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const PORT = process.env.PORT || 3000;
const uploadDir = path.join(__dirname, '..', 'uploads');

if (!fs.existsSync(uploadDir)) {
	fs.mkdirSync(uploadDir, { recursive: true });
}

const VISION_MODEL = 'llava';
const TEXT_MODEL = 'llama3';
const ANALYZE_INTERFACE = '/api/v1/analyze';

const PROMPT = `Действуй как профессиональный аналитик документов. Твоя задача — извлечь данные и представить их в строгом текстовом виде БЕЗ использования Markdown.
Используй структуру:
ТИП ДОКУМЕНТА: (название)
ОСНОВНЫЕ РЕКВИЗИТЫ: (дата, номер, ИНН/БИК если есть)
СТОРОНЫ: (кто выдал, кому выдано)
СУТЬ: (краткое содержание в 3-4 предложениях)
ИТОГОВЫЕ ЗНАЧЕНИЯ: (суммы, сроки или ключевые показатели)
Если данных нет, пиши 'Не обнаружено'.`;

const localAI = new OpenAI({
	baseURL: "http://localhost:11434/v1",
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

app.use(express.static(path.join(__dirname, '../client')));

app.get('/', (req, res) => {
	res.sendFile(path.join(__dirname, '../client/mainPage.html'));
});

async function processImage(filePath) {
	try {
		const base64Image = fs.readFileSync(filePath).toString('base64');
		const response = await localAI.chat.completions.create({
			model: VISION_MODEL,
			messages: [{
				role: 'user',
				content: [
					{ type: "text", text: PROMPT },
					{
						type: "image_url",
						image_url: { url: `data:image/jpeg;base64,${base64Image}` }
					}
				]
			}]
		});
		return response.choices[0].message.content;
	} catch (error) {
		console.error("Ollama Error (Vision):", error.message);
		throw error;
	}
}

async function processPDF(filePath) {
	const dataBuffer = fs.readFileSync(filePath);
	const data = await pdf(dataBuffer);

	const response = await localAI.chat.completions.create({
		model: TEXT_MODEL,
		messages: [{
			role: 'user',
			content: `${PROMPT}:\n${data.text}`
		}]
	});
	return response.choices[0].message.content;
}

app.post(ANALYZE_INTERFACE, upload.single('file'), async (req, res) => {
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
		console.error("Analysis Error:", error.message);
		res.status(500).json({ error: 'Ошибка локальной нейросети', details: error.message });
	} finally {
		if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
	}
});

app.get('/api/v1/status', (req, res) => {
	res.status(200).json({ status: 'online', mode: 'local (Ollama)' });
});

app.listen(PORT, () => {
	console.log(`\nСервер диплома запущен!`);
	console.log(`Главная страница: http://localhost:${PORT}`);
	console.log(`API эндпоинт: http://localhost:${PORT}${ANALYZE_INTERFACE}`);
	console.log(`Модели: ${VISION_MODEL} (Vision), ${TEXT_MODEL} (Text)\n`);
});