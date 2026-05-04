import { Document, Packer, Paragraph, TextRun, ImageRun, PageBreak } from "docx";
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

	const exportDir = path.resolve(__dirname, '../../exports');
	if (!fs.existsSync(exportDir)) {
		fs.mkdirSync(exportDir, { recursive: true });
	}

	const fileExt = format === 'txt' ? 'txt' : (format === 'word' ? 'docx' : format);
	const outputFileName = `Report_${Date.now()}.${fileExt}`;
	const outputPath = path.join(exportDir, outputFileName);

	switch (format) {
		case 'txt':
			let textContent = `ОТЧЕТ АНАЛИЗА\n`;
			textContent += `Документ: ${cleanText(fileName || 'Неизвестно')}\n`;
			textContent += `Дата: ${timestamp || ''}\n`;
			textContent += `------------------------------------------\n\n`;
			textContent += `${cleanText(analysis || 'Анализ отсутствует')}\n`;

			if (Array.isArray(images) && images.length > 0) {
				textContent += `\n\nСПИСОК ИЗОБРАЖЕНИЙ (Файлы доступны в папке exports):\n`;
				images.forEach((img, index) => {
					if (img && img.description) {
						textContent += `\n[Изображение ${index + 1}]\n`;
						textContent += `Описание: ${cleanText(img.description)}\n`;
						if (img.url) {
							textContent += `Файл: ${path.basename(img.url)}\n`;
						}
					}
				});
			}

			fs.writeFileSync(outputPath, textContent, 'utf8');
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
				docChildren.push(new Paragraph({ children: [new PageBreak()] }));
				docChildren.push(new Paragraph({
					children: [new TextRun({ text: "ИЗВЛЕЧЕННЫЕ ИЗОБРАЖЕНИЯ:", bold: true, size: 28 })]
				}));

				for (let i = 0; i < images.length; i++) {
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

							const originalWidth = img.width || 400;
							const originalHeight = img.height || 400;
							const ratio = originalWidth / originalHeight;

							const maxWidth = 600;
							let targetWidth = originalWidth;
							let targetHeight = originalHeight;

							if (targetWidth > maxWidth) {
								targetWidth = maxWidth;
								targetHeight = maxWidth / ratio;
							}

							docChildren.push(new Paragraph({
								children: [
									new ImageRun({
										data: imgBuffer,
										transformation: {
											width: targetWidth,
											height: targetHeight
										},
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
			const fontPath = path.join(process.cwd(), 'FONTS', 'Roboto-Regular.ttf');

			if (fs.existsSync(fontPath)) {
				const fontBase64 = fs.readFileSync(fontPath).toString('base64');
				pdfDoc.addFileToVFS("Roboto-Regular.ttf", fontBase64);
				pdfDoc.addFont("Roboto-Regular.ttf", "Roboto", "normal");
				pdfDoc.setFont("Roboto");
			}

			const margin = 10;
			const pageWidth = 190;
			let cursorY = 20;

			const renderText = (text, size = 12) => {
				if (!text) return;
				pdfDoc.setFont("Roboto");
				pdfDoc.setFontSize(size);
				const cleanStr = cleanText(text);
				const lines = pdfDoc.splitTextToSize(cleanStr, pageWidth);

				lines.forEach(line => {
					if (cursorY > 280) {
						pdfDoc.addPage();
						pdfDoc.setFont("Roboto");
						cursorY = 20;
					}
					pdfDoc.text(line, margin, cursorY);
					cursorY += (size * 0.5) + 3;
				});
			};

			renderText("Graduate AI Report", 16);
			cursorY += 5;

			if (fileName) renderText(`Файл: ${fileName}`, 10);
			if (timestamp) renderText(`Дата: ${timestamp}`, 10);
			cursorY += 10;

			if (analysis) {
				renderText(analysis, 12);
				cursorY += 10;
			} else {
				renderText("Анализ документа не сформирован.", 12);
				cursorY += 10;
			}

			if (Array.isArray(images) && images.length > 0) {
				pdfDoc.addPage();
				pdfDoc.setFont("Roboto");
				cursorY = 20;
				renderText(`ИЗВЛЕЧЕННЫЕ ИЗОБРАЖЕНИЯ:`);

				for (let i = 0; i < images.length; i++) {
					try {
						const img = images[i];
						if (!img || !img.url) continue;

						const relativePath = img.url.startsWith('/') ? img.url.substring(1) : img.url;
						const pathOptions = [
							path.join(process.cwd(), relativePath),
							path.join(process.cwd(), '..', relativePath)
						];

						let fullPath = null;
						for (const opt of pathOptions) {
							if (fs.existsSync(opt)) { fullPath = opt; break; }
						}

						if (fullPath) {
							const imgBuffer = fs.readFileSync(fullPath);
							const imgBase64 = imgBuffer.toString('base64');
							const extension = path.extname(fullPath).toLowerCase().replace('.', '').replace('jpg', 'jpeg');

							const originalWidth = img.width || 100;
							const originalHeight = img.height || 60;
							const ratio = originalWidth / originalHeight;

							const maxPdfWidth = 140;
							let displayWidth = originalWidth;
							let displayHeight = originalHeight;

							if (displayWidth > maxPdfWidth) {
								displayWidth = maxPdfWidth;
								displayHeight = maxPdfWidth / ratio;
							}

							if (cursorY + displayHeight > 270) {
								pdfDoc.addPage();
								pdfDoc.setFont("Roboto");
								cursorY = 20;
							}

							pdfDoc.addImage(imgBase64, extension.toUpperCase(), margin, cursorY, displayWidth, displayHeight);
							cursorY += displayHeight + 5;

							if (img.description) {
								renderText(`Описание: ${img.description}`, 10);
								cursorY += 5;
							}
						}
					} catch (err) {
						console.error(err);
					}
				}
			}

			const pdfBuffer = Buffer.from(pdfDoc.output('arraybuffer'));
			fs.writeFileSync(outputPath, pdfBuffer);
			break;

		default:
			throw new Error('Unsupported format');
	}

	return { outputPath, outputFileName };
}