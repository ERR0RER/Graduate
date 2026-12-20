import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function processScannerPDF(filePath, aiInstance, model, prompt) {
	return new Promise((resolve, reject) => {
		const scriptPath = path.resolve(__dirname, '../Scripts/converter.py');
		const pythonProcess = spawn('python', [scriptPath, filePath]);

		let buffer = "";
		let pageCounter = 0;
		let activePromises = [];

		pythonProcess.stdout.on('data', (data) => {
			buffer += data.toString();

			let startIndex;
			while ((startIndex = buffer.indexOf("---PAGE_START---")) !== -1) {
				let endIndex = buffer.indexOf("---PAGE_END---");

				if (endIndex === -1) break;

				const base64Image = buffer.substring(startIndex + "---PAGE_START---".length, endIndex).trim();
				buffer = buffer.substring(endIndex + "---PAGE_END---".length);

				pageCounter++;
				const currentPage = pageCounter;

				const analysisTask = (async (pageNum, imgData) => {
					try {
						const response = await aiInstance.chat.completions.create({
							model: model,
							messages: [{
								role: 'user',
								content: [
									{ type: "text", text: `Это страница №${pageNum}. ${prompt}` },
								{ type: "image_url", image_url: { url: `data:image/jpeg;base64,${imgData}` } }
								]
							}]
						});
						const content = response?.choices?.[0]?.message?.content;
						if (typeof content !== 'string' || !content.trim()) throw new Error('Пустой ответ');
						return `--- СТРАНИЦА №${pageNum} ---\n${content.trim()}\n\n`;
					} catch (err) {
						return `--- СТРАНИЦА №${pageNum} ---\n[Ошибка анализа]\n\n`;
					}
				})(currentPage, base64Image);

				activePromises.push(analysisTask);
			}
		});

		pythonProcess.stderr.on('data', (data) => {
			console.error(data.toString());
		});

		pythonProcess.on('close', async (code) => {
			if (code !== 0) {
				return reject(new Error(`Exit code ${code}`));
			}

			try {
				const results = await Promise.all(activePromises);
				resolve(results.join("").trim());
			} catch (error) {
				reject(error);
			}
		});
		pythonProcess.on('error', reject);
	});
}
