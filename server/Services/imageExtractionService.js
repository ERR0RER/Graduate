import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawn } from 'child_process';
import admZip from 'adm-zip';
import sizeOf from 'image-size';

import { translateDescription } from './translationService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function processMedia(filePath, aiInstance, modelName) {
	const ext = path.extname(filePath).toLowerCase();
	const extractedDir = path.resolve(__dirname, '../../uploads/extracted');

	if (!fs.existsSync(extractedDir)) {
		fs.mkdirSync(extractedDir, { recursive: true });
	}

	let imagePaths = [];

	if (ext === '.docx') {
		imagePaths = extractFromWord(filePath, extractedDir);
	} else if (ext === '.pdf') {
		imagePaths = await extractFromPDF(filePath, extractedDir);
	}

	const results = [];

	for (let i = 0; i < imagePaths.length; i ++ ) {
		const imgPath = imagePaths[i];

		console.log(`[Запрос ${i + 1}/${imagePaths.length}] Обработка файла: ${path.basename(imgPath)}`);

		try {
			await new Promise(resolve => setTimeout(resolve, 3000));

			let description = await describeImage(imgPath, aiInstance, modelName);

			await new Promise(resolve => setTimeout(resolve, 1500));

			description = await translateDescription(description, 'gemma');

			const imgBuffer = fs.readFileSync(imgPath);
			const dimensions = sizeOf(imgBuffer);

			const relativePath = imgPath.split('uploads').pop().replace(/\\/g, '/');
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

function extractFromPDF(filePath, extractedDir) {
	return new Promise((resolve, reject) => {
		const sessionDir = path.join(extractedDir, `pdf_${Date.now()}`);
		if (!fs.existsSync(sessionDir)) fs.mkdirSync(sessionDir, { recursive: true });

		const scriptPath = path.resolve(__dirname, '../Scripts/converter.py');
		const pythonProcess = spawn('python', [scriptPath, filePath, sessionDir]);

		pythonProcess.on('close', (code) => {
			if (code !== 0) return reject(new Error('PDF extraction failed'));

			const files = fs.readdirSync(sessionDir);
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
					image_url: { url: `data:image/jpeg;base64,${base64Image}` }
				}
			]
		}],
		options: {
			num_ctx: 2048,
			temperature: 0.1,
			top_p: 0.1
		}
	});
	return response.choices[0].message.content;
}