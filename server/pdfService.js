import { spawn } from 'child_process';

export async function processScannerPDF(filePath, groq, model, prompt) {
    return new Promise((resolve, reject) => {
        // Запускаем python
        const pythonProcess = spawn('python', ['server/converter.py', filePath]);

        let output = '';
        let errorOutput = '';

        pythonProcess.stdout.on('data', (data) => { output += data.toString(); });
        pythonProcess.stderr.on('data', (data) => { errorOutput += data.toString(); });

        pythonProcess.on('close', async (code) => {
            if (code !== 0) {
                console.error("Python Error Output:", errorOutput);
                return reject(new Error("Ошибка конвертации PDF в Python"));
            }

            const match = output.match(/---PAGE_START---([\s\S]*?)---PAGE_END---/);
            
            if (!match || !match[1]) {
                return reject(new Error("Страницы не найдены в выводе Python"));
            }

            const base64Image = match[1].trim();

            try {
                console.log("[Python Bridge] Страница извлечена. Отправка в Groq Vision...");
                const response = await groq.chat.completions.create({
                    model: model,
                    messages: [{
                        role: 'user',
                        content: [
                            { type: "text", text: prompt },
                            { type: "image_url", image_url: { url: `data:image/jpeg;base64,${base64Image}` } }
                        ]
                    }]
                });
                resolve(response.choices[0].message.content);
            } catch (groqError) {
                reject(groqError);
            }
        });
    });
}