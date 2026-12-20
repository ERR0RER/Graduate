import { Ollama } from 'ollama';
import { DOCUMENT_PROMPTS } from '../Config/prompts.js'

const ollama = new Ollama({ host: 'http://127.0.0.1:11434' });

export async function translateDescription(text, modelName) {
	if (!text || text === "Описание отсутствует") return text;

	try {
		const response = await ollama.chat({
			model: modelName,
			messages: [
				{
					role: 'system',
					content: DOCUMENT_PROMPTS.PROFESSIONAL_TRANSLATOR
				},
				{
					role: 'user',
					content: `Переведи на русский: ${text}`
				}
			],
			stream: false
		});

		const content = response?.message?.content;
		if (typeof content !== 'string' || !content.trim()) throw new Error('Модель перевода вернула пустой ответ');
		return content.trim();
	} catch (error) {
		console.error("Ошибка перевода:", error);
		return text;
	}
}
