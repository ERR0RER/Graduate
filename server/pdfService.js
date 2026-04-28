import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function processScannerPDF(filePath, aiInstance, model, prompt) {
	return new Promise((resolve, reject) => {
		const scriptPath = path.resolve(__dirname, 'converter.py');
		const pythonProcess = spawn('python', [scriptPath, filePath]);

		let output = '';
		let errorOutput = '';

		pythonProcess.stdout.on('data', (data) => { output += data.toString(); });
		pythonProcess.stderr.on('data', (data) => { errorOutput += data.toString(); });

		pythonProcess.on('close', async (code) => {
			if (code !== 0) {
				console.error("[Python Error]:", errorOutput);
				return reject(new Error("Ошибка конвертации PDF в Python"));
			}

			const pageRegex = /---PAGE_START---([\s\S]*?)---PAGE_END---/g;
			const matches = [...output.matchAll(pageRegex)];

			if (matches.length === 0) {
				return reject(new Error("Страницы не найдены в выводе Python"));
			}

			console.log(`[System] Найдено страниц в скане: ${matches.length}. Начинаю анализ...`);

			try {
				let fullAnalysis = "";

				for (let i = 0; i < matches.length; i++) {
					const base64Image = matches[i][1].trim();
					console.log(`[Ollama Vision] Анализ страницы №${i + 1}...`);

					const response = await aiInstance.chat.completions.create({
						model: model,
						messages: [{
							role: 'user',
							content: [
								{ type: "text", text: `Это страница №${i + 1} документа. ${prompt}` },
								{ type: "image_url", image_url: { url: `data:image/jpeg;base64,${base64Image}` } }
							]
						}]
					});

					fullAnalysis += `--- СТРАНИЦА №${i + 1} ---\n${response.choices[0].message.content}\n\n`;
				}

				resolve(fullAnalysis.trim());
			} catch (error) {
				reject(error);
			}
		});
	});
}