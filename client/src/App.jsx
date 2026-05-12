import { useState } from 'react';
import { DOCUMENT_PROMPTS } from './config/config'
import './App.css';

function App() {
	const [file, setFile] = useState(null);
	const [previewUrl, setPreviewUrl] = useState(null);
	const [isBasePrompt, setIsBasePrompt] = useState(true);
	const [customPrompt, setCustomPrompt] = useState('');
	const [loading, setLoading] = useState(false);
	const [result, setResult] = useState(null);
	const [showExport, setShowExport] = useState(false);

	const handleFileChange = (e) => {
		const selected = e.target.files[0];
		if (selected) {
			setFile(selected);
			setPreviewUrl(URL.createObjectURL(selected));
		}
	};

	const handleUpload = async () => {
		if (!file) return; 

		setLoading(true);
		setResult(null);

		const formData = new FormData();
		formData.append('file', file);
		if (!isBasePrompt && customPrompt) {
			formData.append('customPrompt', customPrompt);
		}

		try {
			const response = await fetch('http://localhost:3000/api/v1/analyze', {
				method: 'POST',
				body: formData,
			});
			const resData = await response.json();
			setResult(resData.data);
		} catch (error) {
			alert("Ошибка анализа: " + error.message);
		} finally {
			setLoading(false);
		}
	};

	const handleExport = async (format) => {
		if (!result) return;
		const analysisDiv = document.querySelector('.analysis-content');
		const currentAnalysis = analysisDiv ? analysisDiv.innerText : result.analysis;

		try {
			const response = await fetch('http://localhost:3000/api/v1/export', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					format: format,
					data: {
						analysis: currentAnalysis,
						fileName: result.fileName,
						timestamp: new Date().toLocaleString('ru-RU'),
						images: result.images
					}
				})
			});

			if (!response.ok) throw new Error('Ошибка экспорта');

			const blob = await response.blob();
			const url = window.URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = url;
			a.download = `Report_${Date.now()}.${format === 'word' ? 'docx' : format}`;
			document.body.appendChild(a);
			a.click();
			a.remove();
			window.URL.revokeObjectURL(url);
		} catch (err) {
			alert('Ошибка экспорта: ' + err.message);
		} finally {
			setShowExport(false);
		}
	};

	return (
		<div className="container">
			<header>
				<h1>Graduate <span>AI</span></h1>
				<p>Загрузите документ для интеллектуального анализа</p>

				<div className="prompt-settings">
					<label className="prompt-label-wrapper" title={DOCUMENT_PROMPTS.DEFAULT_ANALYST}>
						<span>Использовать базовый промпт?</span>
						<input
							type="checkbox"
							checked={isBasePrompt}
							onChange={() => setIsBasePrompt(!isBasePrompt)}
						/>
					</label>
					{!isBasePrompt && (
						<textarea
							className="prompt-area"
							value={customPrompt}
							onChange={(e) => setCustomPrompt(e.target.value)}
							placeholder="Введите ваш промпт здесь..."
						/>
					)}
				</div>
			</header>

			{!result && !loading && (
				<div className="upload-container">
					<div className="upload-section">
						<label className="drop-zone">
							<div className="icon">📁</div>
							<span>{file ? `Выбран: ${file.name}` : "Перетащите файл или кликните"}</span>
							<input type="file" onChange={handleFileChange} hidden />
						</label>
					</div>

					{previewUrl && (
						<div className="preview-container">
							<h3>Предпросмотр:</h3>
							{file.type.startsWith('image/') ? (
								<img src={previewUrl} alt="Preview" className="preview-media" />
							) : (
								<embed src={previewUrl} type="application/pdf" className="preview-media" />
							)}

							<button className="btn-action btn-main" onClick={handleUpload}>
								Начать анализ документа
							</button>
						</div>
					)}
				</div>
			)}

			{loading && (
				<div className="loading">
					<div className="spinner"></div>
					<p>Нейросеть изучает ваш файл...</p>
				</div>
			)}

			{result && (
				<div className="result-box">
					<h3>Результат анализа:</h3>
					<div
						className="analysis-content editable-mode"
						contentEditable
						suppressContentEditableWarning
					>
						{result.analysis}
					</div>

					<div className="images-container">
						{result.images?.map((img, idx) => (
							<div key={idx} className="image-item-result">
								<img src={img.url} alt={`Analysed ${idx}`} />
								<p contentEditable>{img.description}</p>
							</div>
						))}
					</div>

					<div className="actions-group">
						<div className="export-container">
							<button
								className="btn-action btn-main"
								onClick={() => setShowExport(!showExport)}
							>
								Экспортировать в файл ▼
							</button>

							{showExport && (
								<div className="export-menu">
									<div className="export-option" onClick={() => handleExport('pdf')}>PDF (.pdf)</div>
									<div className="export-option" onClick={() => handleExport('word')}>Word (.docx)</div>
									<div className="export-option" onClick={() => handleExport('txt')}>TXT (.txt)</div>
								</div>
							)}
						</div>

						<button
							className="btn-action btn-outline"
							onClick={() => window.location.reload()}
						>
							Загрузить другой файл
						</button>
					</div>
				</div>
			)}
		</div>
	);
}

export default App;