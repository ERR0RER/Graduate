import { useState } from 'react';
import { DOCUMENT_PROMPTS } from './config/config';
import './App.css';

const API_URL = 'http://localhost:3000/api/v1';
const ACCEPTED_TYPES = '.pdf,.docx,.jpg,.jpeg,.png';
const ACCEPTED_EXTENSIONS = ['pdf', 'docx', 'jpg', 'jpeg', 'png'];

async function responseError(response, fallback) {
	try {
		const payload = await response.json();
		return new Error(payload?.error || payload?.message || fallback);
	} catch {
		return new Error(fallback);
	}
}

function App() {
	const [file, setFile] = useState(null);
	const [isBasePrompt, setIsBasePrompt] = useState(true);
	const [customPrompt, setCustomPrompt] = useState('');
	const [loading, setLoading] = useState(false);
	const [result, setResult] = useState(null);
	const [analysis, setAnalysis] = useState('');
	const [images, setImages] = useState([]);
	const [showExport, setShowExport] = useState(false);
	const [isDragging, setIsDragging] = useState(false);
	const [error, setError] = useState('');

	const handleUpload = async (targetFile) => {
		setFile(targetFile); setError(''); setLoading(true); setResult(null); setAnalysis(''); setImages([]);
		const formData = new FormData();
		formData.append('file', targetFile);
		if (!isBasePrompt && customPrompt.trim()) formData.append('customPrompt', customPrompt.trim());
		try {
			const response = await fetch(`${API_URL}/analyze`, { method: 'POST', body: formData });
			if (!response.ok) throw await responseError(response, 'Не удалось проанализировать файл');
			const payload = await response.json();
			if (!payload?.data) throw new Error('Сервер вернул неполный результат анализа');
			setResult(payload.data); setAnalysis(payload.data.analysis || ''); setImages((payload.data.images || []).map((image) => ({ ...image })));
		} catch (uploadError) { setError(uploadError instanceof Error ? uploadError.message : 'Ошибка анализа файла'); }
		finally { setLoading(false); }
	};

	const handleFile = (selectedFile) => {
		if (!selectedFile) return;
		const extension = selectedFile.name.toLowerCase().split('.').pop();
		if (!ACCEPTED_EXTENSIONS.includes(extension)) { setError('Поддерживаются только PDF, DOCX, JPG и PNG файлы.'); return; }
		handleUpload(selectedFile);
	};

	const reset = () => { setFile(null); setResult(null); setAnalysis(''); setImages([]); setError(''); setShowExport(false); };

	const handleExport = async (format) => {
		if (!result) return;
		try {
			const response = await fetch(`${API_URL}/export`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ format, data: { analysis, fileName: result.fileName, timestamp: new Date().toLocaleString('ru-RU'), images } }) });
			if (!response.ok) throw await responseError(response, 'Не удалось экспортировать результат');
			const url = window.URL.createObjectURL(await response.blob());
			const link = document.createElement('a'); link.href = url; link.download = `Report_${Date.now()}.${format === 'word' ? 'docx' : format}`; document.body.appendChild(link); link.click(); link.remove(); window.URL.revokeObjectURL(url); setShowExport(false);
		} catch (exportError) { setError(exportError instanceof Error ? exportError.message : 'Ошибка экспорта'); }
	};

	return <div className="container">
		<header><h1>Graduate <span>AI</span></h1><p>Загрузите документ для интеллектуального анализа</p>
			<div className="prompt-settings"><label className="prompt-label-wrapper" title={DOCUMENT_PROMPTS.DEFAULT_ANALYST}><span>Использовать базовый промпт?</span><input type="checkbox" checked={isBasePrompt} onChange={() => setIsBasePrompt(!isBasePrompt)} /></label>{!isBasePrompt && <textarea className="prompt-area" value={customPrompt} onChange={(event) => setCustomPrompt(event.target.value)} placeholder="Введите ваш промпт здесь..." />}</div>
		</header>
		{error && <div className="error-message" role="alert">{error}</div>}
		{!result && !loading && <div className="upload-section"><label className={`drop-zone${isDragging ? ' drop-zone--over' : ''}`} onDragOver={(event) => { event.preventDefault(); setIsDragging(true); }} onDragLeave={() => setIsDragging(false)} onDrop={(event) => { event.preventDefault(); setIsDragging(false); handleFile(event.dataTransfer.files?.[0]); }}><div className="icon">📁</div><span>{file ? file.name : 'Перетащите файл или кликните'}</span><input type="file" accept={ACCEPTED_TYPES} onChange={(event) => handleFile(event.target.files?.[0])} hidden /></label></div>}
		{loading && <div className="loading"><div className="spinner"></div><p>Нейросеть изучает ваш файл...</p></div>}
		{result && <div className="result-box"><h3>Результат анализа:</h3><textarea className="analysis-content editable-mode" value={analysis} onChange={(event) => setAnalysis(event.target.value)} aria-label="Результат анализа" />
			<div className="images-container">{images.map((image, index) => <div key={image.url || index} className="image-item-result"><img src={image.url} alt={`Analysed ${index + 1}`} /><textarea value={image.description || ''} onChange={(event) => setImages((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, description: event.target.value } : item))} aria-label={`Описание изображения ${index + 1}`} /></div>)}</div>
			<div className="actions-group"><div className="export-container"><button className="btn-action btn-main" onClick={() => setShowExport(!showExport)}>Экспортировать в файл ▼</button>{showExport && <div className="export-menu"><div className="export-option" onClick={() => handleExport('pdf')}>PDF (.pdf)</div><div className="export-option" onClick={() => handleExport('word')}>Word (.docx)</div><div className="export-option" onClick={() => handleExport('txt')}>TXT (.txt)</div></div>}</div><button className="btn-action btn-outline" onClick={reset}>Загрузить другой файл</button></div>
		</div>}
	</div>;
}

export default App;
