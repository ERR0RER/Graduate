import { decorate, injectable, inject } from "inversify";
import "reflect-metadata";
import fs from 'fs';
import path from 'path';
import { TYPES } from '../Config/types.js';
import { processMedia } from '../Services/imageExtractionService.js';
import { generateExport } from '../Services/exportService.js';
import { processDocx, processImage, processPDF } from '../utils.js';
import { DOCUMENT_PROMPTS } from '../Config/prompts.js';
import { localAI, MODEL_CONFIG } from '../Config/aiConfig.js';
import { translateDescription } from '../Services/translationService.js';

export class AnalyzeController {
	constructor(neuroService) {
		this.neuroService = neuroService;
	}

	analyzeFile = async (req, res) => {
		const startTime = Date.now();
		const rootDir = process.cwd();

		let analysisResult;
		let clearedAnalysisResult;
		let mediaResults = [];
		let formattedMedia = [];

		try {
			if (!req.file) return res.status(400).json({ success: false, error: 'Файл не обнаружен.' });
			const { customPrompt } = req.body;
			const activePrompt = (customPrompt && customPrompt.trim().length > 2)
				? customPrompt.trim()
				: DOCUMENT_PROMPTS.DEFAULT_ANALYST;

			const ext = path.extname(req.file.originalname).toLowerCase();

			if (ext === '.pdf') {
				analysisResult = await processPDF(
					req.file.path, activePrompt, MODEL_CONFIG.TEXT_MODEL, MODEL_CONFIG.VISION_MODEL, localAI
				);
			} else if (ext === '.docx') {
				analysisResult = await processDocx(
					req.file.path, activePrompt, MODEL_CONFIG.TEXT_MODEL, localAI
				);
			} else if (['.jpg', '.jpeg', '.png'].includes(ext)) {
				analysisResult = await processImage(
					req.file.path, activePrompt, MODEL_CONFIG.VISION_MODEL, localAI
				);
			}

			if (typeof analysisResult !== 'string' || !analysisResult.trim()) return res.status(502).json({ success: false, error: 'Сервис анализа не вернул результат.' });
			clearedAnalysisResult = analysisResult.replace(/[*#]/g, '');

			await new Promise(resolve => setTimeout(resolve, 1500));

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

			res.status(201).json({
				status: 'success',
				data: {
					fileName: req.file.originalname,
					analysis: await translateDescription(clearedAnalysisResult, 'gemma'),
					images: formattedMedia,
					timestamp: new Date().toISOString(),
					promptUsed: activePrompt
				},
				meta: {
					duration: ((Date.now() - startTime) / 1000).toFixed(2) + "s",
					model: MODEL_CONFIG.TEXT_MODEL
				}
			});

		} catch (error) {
			console.error('[ANALYZE_ERROR]', error);
			if (!res.headersSent) res.status(500).json({ success: false, error: 'Ошибка при выполнении анализа.' });
		} finally {
			if (req.file && fs.existsSync(req.file.path)) {
				try { fs.unlinkSync(req.file.path); } catch (e) { }
			}
		}
	};

	exportFile = async (req, res) => {
		try {
			const { format, data } = req.body;
			if (!['pdf', 'docx', 'txt'].includes(format) || !data || typeof data !== 'object') return res.status(400).json({ success: false, error: 'Некорректные данные для экспорта.' });
			const { outputPath, outputFileName } = await generateExport(format, data);

			res.download(outputPath, outputFileName, (err) => {
				if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
			});
		} catch (error) {
			console.error('[EXPORT_ERROR]', error);
			if (!res.headersSent) res.status(500).json({ success: false, error: 'Ошибка генерации файла.' });
		}
	};
}

decorate(injectable(), AnalyzeController);
decorate(inject(TYPES.NeuroService), AnalyzeController, 0);
