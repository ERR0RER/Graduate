import { Document, Packer, Paragraph, TextRun, ImageRun } from "docx";
import { jsPDF } from "jspdf";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const cleanText = (text) => {
	if (!text) return "";
	return text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F]/g, "");
};

export async function generateExport(format, data) {
	const { analysis, fileName, timestamp, images } = data;

	const exportDir = path.resolve(process.cwd(), 'exports');
	if (!fs.existsSync(exportDir)) {
		fs.mkdirSync(exportDir, { recursive: true });
	}

	const fileExt = format === 'txt' ? 'txt' : (format === 'word' ? 'docx' : format);
	const outputFileName = `Report_${Date.now()}.${fileExt}`;
	const outputPath = path.join(exportDir, outputFileName);

	switch (format) {
		case 'txt':
			let textContent = `ОТЧЕТ АНАЛИЗА\nДокумент: ${cleanText(fileName)}\nДата: ${timestamp}\n\n${cleanText(analysis)}`;
			if (images && images.length > 0) {
				textContent += `\n\nИЗВЛЕЧЕННЫЕ ИЗОБРАЖЕНИЯ:\n`;
				// Шаг i += 2 пропускает "фон" (четные индексы 0, 2... берем, нечетные 1, 3... игнорим)
				for (let i = 0; i < images.length; i += 2) {
					const img = images[i];
					textContent += `${Math.floor(i / 2) + 1}. Описание: ${cleanText(img.description)}\n`;
				}
			}
			fs.writeFileSync(outputPath, textContent);
			break;

		case 'word':
			const docChildren = [
				new Paragraph({
					children: [
						new TextRun({ text: "Graduate AI: Отчет анализа", bold: true, size: 32 }),
					],
				}),
				new Paragraph({ text: `Исходный файл: ${cleanText(fileName)}` }),
				new Paragraph({ text: `Дата: ${timestamp}` }),
				new Paragraph({ text: "" }),
				...cleanText(analysis).split('\n').map(line => new Paragraph({
					children: [new TextRun({ text: line, size: 24 })]
				}))
			];

			if (images && images.length > 0) {
				docChildren.push(new Paragraph({ text: "" }));
				docChildren.push(new Paragraph({
					children: [new TextRun({ text: "ИЗВЛЕЧЕННЫЕ ИЗОБРАЖЕНИЯ:", bold: true, size: 28 })]
				}));

				for (let i = 0; i < images.length; i ++) {
					try {
						const img = images[i];
						const relativePath = img.url.startsWith('/') ? img.url.substring(1) : img.url;
						const pathOptions = [
							path.join(process.cwd(), relativePath),
							path.join(process.cwd(), '..', relativePath)
						];

						let fullPath = null;
						for (const opt of pathOptions) {
							if (fs.existsSync(opt)) {
								fullPath = opt;
								break;
							}
						}

						if (fullPath) {
							const imgBuffer = fs.readFileSync(fullPath);
							const extension = path.extname(fullPath).toLowerCase().replace('.', '');
							const imageType = extension === 'png' ? 'png' : 'jpg';

							docChildren.push(new Paragraph({
								children: [
									new ImageRun({
										data: imgBuffer,
										transformation: { width: 500, height: 350 },
										type: imageType
									})
								]
							}));
							docChildren.push(new Paragraph({
								children: [new TextRun({ text: `Описание: ${cleanText(img.description)}`, italic: true, size: 20 })]
							}));
							docChildren.push(new Paragraph({ text: "" }));
						}
					} catch (err) {
						console.error("Ошибка обработки изображения:", err);
					}
				}
			}

			const doc = new Document({
				sections: [{ children: docChildren }],
			});

			const buffer = await Packer.toBuffer(doc);
			fs.writeFileSync(outputPath, buffer);
			break;

		case 'pdf':
			const pdfDoc = new jsPDF();
			const fontPath = path.join(process.cwd(), 'server', 'services', 'FONTS', 'Roboto-Regular.ttf');

			if (fs.existsSync(fontPath)) {
				const fontBase64 = fs.readFileSync(fontPath).toString('base64');
				pdfDoc.addFileToVFS("MyFont.ttf", fontBase64);
				pdfDoc.addFont("MyFont.ttf", "MyFont", "normal");
				pdfDoc.setFont("MyFont");
			}

			const headerText = `Graduate AI Report\nFile: ${cleanText(fileName)}\nDate: ${timestamp}\n\n`;
			let fullContent = headerText + cleanText(analysis);

			const splitLines = pdfDoc.splitTextToSize(fullContent, 180);
			pdfDoc.text(splitLines, 10, 20);

			const pdfBuffer = Buffer.from(pdfDoc.output('arraybuffer'));
			fs.writeFileSync(outputPath, pdfBuffer);
			break;

		default:
			throw new Error('Unsupported format');
	}

	return { outputPath, outputFileName };
}