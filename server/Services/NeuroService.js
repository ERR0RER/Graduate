import { decorate, injectable } from "inversify";
import "reflect-metadata";
import fs from 'fs';
import path from 'path';

function responseText(response, source) {
	const text = response?.choices?.[0]?.message?.content;
	if (typeof text !== 'string' || !text.trim()) throw new Error(`${source} вернул пустой ответ`);
	return text.trim();
}

export class NeuroService {
	async describeImage(imagePath, aiInstance, modelName) {
		try {
			const base64Image = fs.readFileSync(imagePath).toString('base64');
			const response = await aiInstance.chat.completions.create({
				model: modelName,
				messages: [{
					role: 'user',
					content: [
						{
							type: "text",
							text: "Это скриншот из официального документа. Внимательно проанализируй текст и структуру. Что это: таблица, чек, печать или график? Перечисли ключевые слова (даты, суммы, названия организаций)."
						},
						{
							type: "image_url",
							image_url: { url: `data:${path.extname(imagePath).toLowerCase() === '.png' ? 'image/png' : 'image/jpeg'};base64,${base64Image}` }
						}
					]
				}],
				options: {
					num_gpu: 35,
					num_ctx: 2048,
					temperature: 0.1,
					top_p: 0.1
				}
			});
			return responseText(response, 'Модель описания изображения');
		} catch (error) {
			throw error;
		}
	}

	async analyzeText(content, systemPrompt, aiInstance, modelName) {
		try {
			const response = await aiInstance.chat.completions.create({
				model: modelName,
				messages: [
					{ role: 'system', content: systemPrompt },
					{ role: 'user', content: content }
				]
			});
			return responseText(response, 'Модель анализа текста');
		} catch (error) {
			throw error;
		}
	}
}

decorate(injectable(), NeuroService);
