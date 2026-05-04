import fs from 'fs';
import path from 'path';
import { processMedia } from '../Services/imageExtractionService.js';
import { generateExport } from '../Services/exportService.js';
import { processDocx, processImage, processPDF } from '../utils.js';
import { DOCUMENT_PROMPTS } from '../Config/prompts.js';
import { localAI, MODEL_CONFIG } from '../Config/aiConfig.js';
import { translateDescription } from '../Services/translationService.js';

export const analyzeFile = async (req, res) => {
	const startTime = Date.now();

	const rootDir = process.cwd();

	console.log(`>>> [SERVER]: Получен запрос на анализ. Файл: ${req?.file?.originalname}`);

	let analysisResult;
	let clearedАnalysisResult;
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
				localAI
			);
		} else if (ext === '.docx') {
			analysisResult = await processDocx(
				req.file.path,
				activePrompt,
				MODEL_CONFIG.TEXT_MODEL,
				localAI
			);
		} else if (['.jpg', '.jpeg', '.png'].includes(ext)) {
			analysisResult = await processImage(
				req.file.path,
				activePrompt,
				MODEL_CONFIG.VISION_MODEL,
				localAI
			);
		}

		clearedАnalysisResult = analysisResult.replace(/[*#]/g, '');

		console.log("[Шаг 1 завершен]");

		await new Promise(resolve => setTimeout(resolve, 1500));

		console.log("[Шаг 2]: Поиск и описание изображений внутри документа...");
		mediaResults = await processMedia(req.file.path, localAI, MODEL_CONFIG.VISION_MODEL);

		if (mediaResults && Array.isArray(mediaResults)) {
			formattedMedia = mediaResults
				.filter(img => img && (img.path || img.url))
				.map(img => {
					const imgPath = img.path || img.url;
					const relativePath = path.relative(rootDir, imgPath);

					return {
						url: `/${relativePath.replace(/\\/g, '/')}`,
						description: img.description || "Описание отсутствует",
						width: img.width || 0,
						height: img.height || 0
					};
				});
		}

		console.log(`[Шаг 2 завершен]. Найдено и обработано объектов: ${formattedMedia.length}`);

		res.status(201).json({
			status: 'success',
			data: {
				fileName: req.file.originalname,
				analysis: await translateDescription(clearedАnalysisResult, 'gemma'),
				images: formattedMedia,
				timestamp: new Date().toISOString(),
				promptUsed: activePrompt
			},
			error: null,
			meta: {
				duration: ((Date.now() - startTime) / 1000).toFixed(2) + "s",
				model: MODEL_CONFIG.TEXT_MODEL
			}
		});

	} catch (error) {
		console.error("[!] КРИТИЧЕСКАЯ ОШИБКА КОНТРОЛЛЕРА:", error);
		res.status(500).json({
			error: 'Ошибка при выполнении анализа',
			details: error.message
		});
	} finally {
		if (req.file && fs.existsSync(req.file.path)) {
			try {
				fs.unlinkSync(req.file.path);
				console.log("[System]: Временный файл успешно удален.");
			} catch (e) {
				console.error('[System]: Ошибка при удалении временного файла:', e);
			}
		}
	}
};

export const exportFile = async (req, res) => {
	try {
		const { format, data } = req.body;
		if (!format || !data || !data.analysis) {
			return res.status(400).json({ error: 'Недостаточно данных для формирования экспорта' });
		}

		console.log(`>>> [SERVER]: Запрос на экспорт в формате ${format}`);
		const { outputPath, outputFileName } = await generateExport(format, data);

		res.download(outputPath, outputFileName, (err) => {
			if (err) {
				console.error("[Export Error]:", err);
			}
			if (fs.existsSync(outputPath)) {
				fs.unlinkSync(outputPath);
			}
		});
	} catch (error) {
		console.error("[Export Controller Error]:", error);
		res.status(500).json({ error: 'Ошибка генерации файла', details: error.message });
	}
};