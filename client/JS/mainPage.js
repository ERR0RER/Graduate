const fileInput = document.getElementById('selectFile');
const dropZone = document.getElementById('dropZone');
const resultBox = document.getElementById('resultBox');
const analysisText = document.getElementById('analysisText');
const loading = document.getElementById('loading');
const fileInfo = document.getElementById('fileInfo');

['dragover', 'dragleave', 'drop'].forEach(event => {
	dropZone.addEventListener(event, (e) => {
		e.preventDefault();
		dropZone.classList.toggle('drop-zone--over', event === 'dragover');
	});
});

fileInput.addEventListener('change', () => handleUpload(fileInput.files[0]));
dropZone.addEventListener('drop', (e) => {
	const file = e.dataTransfer.files[0];
	handleUpload(file);
});

async function handleUpload(file) {
	if (!file) {
		return
	}

	fileInfo.textContent = `Выбран файл: ${file.name}`;
	loading.classList.remove('hidden');
	resultBox.classList.add('hidden');

	const formData = new FormData();
	formData.append('file', file);

	try {
		const response = await fetch('/api/v1/analyze', {
			method: 'POST',
			body: formData
		});

		if (!response.ok) {
			throw new Error(`Ошибка: ${response.status}`)
		}

		const data = await response.json();
		const text = data.result || data.data.analysis;

		loading.classList.add('hidden');
		resultBox.classList.remove('hidden');
		analysisText.innerText = text;

	} catch (error) {
		loading.classList.add('hidden');
		alert("Ошибка при анализе: " + error.message);
	}
}

	let prompt = document.getElementById('prompt');
	let textArea = document.getElementById('prompt-area');
	let isChecked = 0;

	prompt.addEventListener('change', () => {
		isChecked = !isChecked;

		if (isChecked) {
			textArea.style.display = 'block';
		}
		else {
			textArea.style.display = 'none';
		}
	})
