import fs from 'fs';
import mammoth from 'mammoth';
import pdf from 'pdf-parse-new';
import { processScannerPDF } from './Services/pdfService.js'

/**
 * @param {string} filePath - Путь до файла
 * @param {string} activePrompt - Промпт для нейросети
 * @param {string} model - Текстовая версия модели (gemma)
 * @param {object} localAI - Инстанс OpenAI/Ollama
 */

export async function processDocx(
	filePath,
	activePrompt,
	model,
	localAI
) {
	const data = await mammoth.extractRawText({ path: filePath });
	const text = data.value;

	const response = await localAI.chat.completions.create({
		model: model,
		messages: [{
			role: 'user',
			content: `${activePrompt}:\n${text}`
		}],
		options: { num_ctx: 2048 }
	});
	return response.choices[0].message.content;
}

/**
 * @param {string} filePath - Путь до файла
 * @param {string} activePrompt - Промпт для нейросети
 * @param {string} modelText - Текстовая версия модели
 * @param {string} modelVision - Vision версия модели
 * @param {object} localAI - Инстанс OpenAI/Ollama
 * @returns {Promise<string>} - Ответ от нейросети
 */

export async function processImage(
	filePath,
	activePrompt,
	model,
	localAI
) {
	const base64Image = fs.readFileSync(filePath).toString('base64');

	const response = await localAI.chat.completions.create({
		model: model,
		messages: [{
			role: 'user',
			content: [
				{ type: "text", text: activePrompt },
				{ type: "image_url", image_url: { url: `data:image/jpeg;base64,${base64Image}` } }
			]
		}],
		options: {
			num_ctx: 2048,
			temperature: 0.1
		}
	});
	return response.choices[0].message.content;
}

/**
 * @param {string} filePath - Путь до файла
 * @param {string} activePrompt - Промпт для нейросети
 * @param {string} modelText - Текстовая версия модели
 * @param {string} modelVision - Vision версия модели
 * @param {object} localAI - Инстанс OpenAI/Ollama
 * @returns {Promise<string>} - Ответ от нейросети
 */

export async function processPDF(
	filePath,
	activePrompt,
	modelText,
	modelVision,
	localAI
) {
	const dataBuffer = fs.readFileSync(filePath);
	const data = await pdf(dataBuffer);

	if (data.text.trim().length < 50) {
		console.log("PDF определен как скан. Запуск OCR...");
		return await processScannerPDF(filePath, localAI, modelVision, activePrompt);
	}

	console.log("PDF текстовый. Прямая обработка...");
	const response = await localAI.chat.completions.create({
		model: modelText,
		messages: [{
			role: 'user',
			content: `${activePrompt}:\n${data.text}`
		}]
	});
	return response.choices[0].message.content;
}
