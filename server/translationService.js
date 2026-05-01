import { Ollama } from 'ollama';

const ollama = new Ollama({ host: 'http://127.0.0.1:11434' });

export async function translateDescription(text, modelName) {
	if (!text || text === "Описание отсутствует") return text;

	try {
		const response = await ollama.chat({
			model: modelName,
			messages: [
				{
					role: 'system',
					content: 'Ты — профессиональный переводчик технических документов. Переведи описание изображения с английского на русский язык. Сохраняй терминологию и официально-деловой стиль. Выдавай ТОЛЬКО перевод без лишних фраз.'
				},
				{
					role: 'user',
					content: `Переведи на русский: ${text}`
				}
			],
			stream: false
		});

		return response.message.content.trim();
	} catch (error) {
		console.error("Ошибка перевода:", error);
		return text;
	}
}