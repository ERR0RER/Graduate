// middleware/fileValidator.js
import path from 'path';

export const validateUpload = (req, res, next) => {
	if (!req.file) {
		return res.status(400).json({
			success: false,
			error: 'Файл не обнаружен. Убедитесь, что поле в форме называется "file".'
		});
	}

	const allowedExtensions = ['.pdf', '.docx', '.jpg', '.jpeg', '.png'];
	const ext = path.extname(req.file.originalname).toLowerCase();

	if (!allowedExtensions.includes(ext)) {
		return res.status(415).json({
			success: false,
			error: `Формат ${ext} не поддерживается. Разрешены: ${allowedExtensions.join(', ')}`
		});
	}

	const maxSize = 10 * 1024 * 1024; // 10MB
	if (req.file.size > maxSize) {
		return res.status(413).json({
			success: false,
			error: 'Файл слишком большой. Максимальный размер: 10 МБ.'
		});
	}

	console.log(`[VALIDATOR]: Файл ${req.file.originalname} прошел проверку.`);
	next();
};