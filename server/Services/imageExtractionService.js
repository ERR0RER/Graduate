import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawn } from 'child_process';
import admZip from 'adm-zip';
import sizeOf from 'image-size';

import { translateDescription } from './translationService.js';

const MAX_EXTRACTED_IMAGES = 100;
const SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function processMedia(filePath, aiInstance, modelName) {
	const ext = path.extname(filePath).toLowerCase();
	const extractedDir = path.resolve(__dirname, '../../uploads/extracted');

	if (!fs.existsSync(extractedDir)) {
		fs.mkdirSync(extractedDir, { recursive: true });
	}
	cleanupOldSessions(extractedDir);

	let imagePaths = [];

	if (ext === '.docx') {
		imagePaths = extractFromWord(filePath, extractedDir);
	} else if (ext === '.pdf') {
		imagePaths = await extractFromPDF(filePath, extractedDir);
	}

	const results = [];

	for (let i = 0; i < Math.min(imagePaths.length, MAX_EXTRACTED_IMAGES); i ++ ) {
		const imgPath = imagePaths[i];

		console.log(`[Запрос ${i + 1}/${imagePaths.length}] Обработка файла: ${path.basename(imgPath)}`);

		try {
			let description = await describeImage(imgPath, aiInstance, modelName);

			description = await translateDescription(description, 'gemma');

			const imgBuffer = fs.readFileSync(imgPath);
			const dimensions = sizeOf(imgBuffer);

			const relativePath = path.relative(path.resolve(__dirname, '../../uploads'), imgPath).replace(/\\/g, '/');
			const imageUrl = `/uploads${relativePath}`;

			results.push({
				path: imgPath,
				url: imageUrl,
				description: description,
				width: dimensions.width,
				height: dimensions.height
			});
		} catch (err) {
			console.error(`Ошибка: ${err.message}`);
		}
	}

	return results;
}

function cleanupOldSessions(rootDir) {
	for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
		if (!entry.isDirectory()) continue;
		const fullPath = path.join(rootDir, entry.name);
		try {
			if (Date.now() - fs.statSync(fullPath).mtimeMs > SESSION_MAX_AGE_MS) fs.rmSync(fullPath, { recursive: true, force: true });
		} catch (error) { console.warn(`Не удалось очистить ${fullPath}: ${error.message}`); }
	}
}

function extractFromPDF(filePath, extractedDir) {
	return new Promise((resolve, reject) => {
		const sessionDir = path.join(extractedDir, `pdf_${Date.now()}`);
		if (!fs.existsSync(sessionDir)) fs.mkdirSync(sessionDir, { recursive: true });

		const scriptPath = path.resolve(__dirname, '../Scripts/converter.py');
		const pythonProcess = spawn(process.platform === 'win32' ? 'python' : 'python3', [scriptPath, filePath, sessionDir]);

		pythonProcess.on('close', (code) => {
			if (code !== 0) return reject(new Error('PDF extraction failed'));

			const files = fs.readdirSync(sessionDir).slice(0, MAX_EXTRACTED_IMAGES);
			const absolutePaths = files
				.filter(file => /\.(jpg|jpeg|png)$/i.test(file))
				.map(file => path.join(sessionDir, file));

			resolve(absolutePaths);
		});

		pythonProcess.on('error', (err) => reject(err));
	});
}

function extractFromWord(filePath, targetDir) {
	try {
		const zip = new admZip(filePath);
		const zipEntries = zip.getEntries();
		const paths = [];

		zipEntries.forEach(entry => {
			if (entry.entryName.startsWith('word/media/')) {
				const fileName = `${Date.now()}_${entry.name}`;
				const fullPath = path.join(targetDir, fileName);
				fs.writeFileSync(fullPath, entry.getData());
				paths.push(fullPath);
			}
		});
		return paths;
	} catch (err) {
		return [];
	}
}

async function describeImage(imagePath, aiInstance, modelName) {
	const base64Image = fs.readFileSync(imagePath).toString('base64');
	const response = await aiInstance.chat.completions.create({
		model: modelName,
		messages: [{
			role: 'user',
			content: [
				{
					type: "text",
					text: "Это скриншот из официального документа. Внимательно проанализируй текст и структуру. Что это: таблица, чек, печать или график? Перечисли ключевые слова, которые видишь (даты, суммы, названия организаций)."
				},
				{
					type: "image_url",
							image_url: { url: `data:${path.extname(imagePath).toLowerCase() === '.png' ? 'image/png' : 'image/jpeg'};base64,${base64Image}` }
				}
			]
		}],
		options: {
			num_ctx: 2048,
			temperature: 0.1,
			top_p: 0.1
		}
	});
	const content = response?.choices?.[0]?.message?.content;
	if (typeof content !== 'string' || !content.trim()) throw new Error('Модель описания изображения вернула пустой ответ');
	return content.trim();
}
