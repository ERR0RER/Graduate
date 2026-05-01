const fileInput = document.getElementById('selectFile');
const dropZone = document.getElementById('dropZone');
const resultBox = document.getElementById('resultBox');
const analysisText = document.getElementById('analysisText');
const loading = document.getElementById('loading');
const fileInfo = document.getElementById('fileInfo');
const promptCheckbox = document.getElementById('prompt');
const textArea = document.getElementById('prompt-area');
const exportBtn = document.getElementById('exportBtn');
const exportMenu = document.getElementById('exportMenu');
const imagesContainer = document.getElementById('imagesContainer');

let currentImages = [];

const updatePromptVisibility = () => {
	if (textArea) {
		textArea.style.display = promptCheckbox.checked ? 'none' : 'block';
	}
};

if (promptCheckbox) {
	updatePromptVisibility();
	promptCheckbox.addEventListener('change', updatePromptVisibility);
}

['dragover', 'dragleave', 'drop'].forEach(event => {
	dropZone.addEventListener(event, (e) => {
		e.preventDefault();
		dropZone.classList.toggle('drop-zone--over', event === 'dragover');
	});
});

fileInput.addEventListener('change', () => handleUpload(fileInput.files[0]));
dropZone.addEventListener('drop', (e) => handleUpload(e.dataTransfer.files[0]));

async function handleUpload(file) {
	if (!file) return;

	const userPrompt = !promptCheckbox.checked ? textArea.value : null;
	fileInfo.textContent = `Выбран файл: ${file.name}`;
	loading.classList.remove('hidden');
	resultBox.classList.add('hidden');

	if (imagesContainer) imagesContainer.innerHTML = '';

	const formData = new FormData();
	formData.append('file', file);
	if (userPrompt) formData.append('customPrompt', userPrompt);

	try {
		const response = await fetch('/api/v1/analyze', {
			method: 'POST',
			body: formData
		});

		if (!response.ok) throw new Error(`Ошибка сервера: ${response.status}`);

		const resData = await response.json();

		const analysis = resData.data && resData.data.analysis;
		const images = resData.data && resData.data.images;

		currentImages = images || [];

		loading.classList.add('hidden');
		resultBox.classList.remove('hidden');

		analysisText.innerText = analysis || "Текст не распознан";
		analysisText.contentEditable = "true";
		analysisText.classList.add('editable-mode');

		if (currentImages.length > 0 && imagesContainer) {
			const header = document.createElement('h4');
			header.textContent = "Обнаруженные изображения (без фона):";
			header.style.cssText = 'margin-top: 30px; margin-bottom: 15px; color: #1e293b; border-top: 1px solid #e2e8f0; padding-top: 20px;';
			imagesContainer.appendChild(header);

			currentImages.forEach((img, index) => {
				const imgDiv = document.createElement('div');
				imgDiv.className = 'image-item-result';
				imgDiv.style.cssText = 'margin-bottom: 25px; padding: 15px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff; box-shadow: 0 2px 4px rgba(0,0,0,0.05);';

				imgDiv.innerHTML = `
                    <div style="text-align: center; background: #f1f5f9; border-radius: 8px; padding: 10px; margin-bottom: 12px;">
                        <img src="${img.url}" style="max-width: 100%; max-height: 400px; height: auto; border-radius: 4px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);">
                    </div>
                    <p style="font-size: 0.95em; color: #334155; line-height: 1.5;">
                        <strong style="color: #6366f1;">Анализ изображения #${index + 1}:</strong> <br>
                        <span contenteditable="true" class="editable-img-desc" style="display: inline-block; margin-top: 5px; width: 100%; cursor: text; outline: none; border-bottom: 1px dashed #6366f1;">${img.description}</span>
                    </p>
                `;
				imagesContainer.appendChild(imgDiv);
			});
		}
	} catch (error) {
		loading.classList.add('hidden');
		console.error("Upload Error:", error);
		alert("Ошибка при анализе: " + error.message);
	}
}

document.addEventListener('click', async (e) => {
	if (!exportMenu || !exportBtn) return;

	if (exportBtn.contains(e.target)) {
		e.preventDefault();
		e.stopPropagation();
		exportMenu.classList.toggle('hidden');
		return;
	}

	const option = e.target.closest('.export-option');
	if (option) {
		const format = option.dataset.format;
		const originalBtnText = exportBtn.innerHTML;

		try {
			exportBtn.innerText = 'Загрузка...';

			const editableDescs = document.querySelectorAll('.editable-img-desc');
			const updatedImages = currentImages.map((img, i) => ({
				...img,
				description: editableDescs[i] ? editableDescs[i].innerText : img.description
			}));

			const response = await fetch('/api/v1/export', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					format: format,
					data: {
						analysis: analysisText.innerText,
						fileName: fileInfo.textContent.replace('Выбран файл: ', ''),
						timestamp: new Date().toLocaleString('ru-RU'),
						images: updatedImages
					}
				})
			});

			if (!response.ok) throw new Error('Ошибка экспорта на сервере');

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
			console.error("Export Error:", err);
			alert('Ошибка экспорта: ' + err.message);
		} finally {
			exportBtn.innerHTML = originalBtnText;
			exportMenu.classList.add('hidden');
		}
		return;
	}

	if (!exportMenu.contains(e.target)) {
		exportMenu.classList.add('hidden');
	}
});