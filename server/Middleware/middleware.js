// middleware/fileValidator.js
import path from 'path';

const allowedExtensions = new Set(['.pdf', '.docx', '.jpg', '.jpeg', '.png']);
const allowedMimeTypes = new Set(['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/octet-stream', 'image/jpeg', 'image/png']);

export const validateUpload = (req, res, next) => {
	if (!req.file) {
		return res.status(400).json({
			success: false,
			error: 'Файл не обнаружен. Убедитесь, что поле в форме называется "file".'
		});
	}

	const ext = path.extname(req.file.originalname).toLowerCase();

	if (!allowedExtensions.has(ext) || !allowedMimeTypes.has(req.file.mimetype)) {
		return res.status(415).json({
			success: false,
			error: 'Тип файла не поддерживается. Разрешены PDF, DOCX, JPG и PNG.'
		});
	}

	next();
};
