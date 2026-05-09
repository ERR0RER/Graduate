import { decorate, injectable } from "inversify";
import { ChromaClient } from "chromadb";

export class VectorService {
	constructor() {
		this.client = new ChromaClient({ path: "http://localhost:8000" });
		this.collection = null;
	}

	async init() {
		try {
			this.collection = await this.client.getOrCreateCollection({
				name: "document_vectors"
			});
		} catch (error) {
			console.error("Ошибка инициализации ChromaDB:", error);
		}
	}

	async getEmbedding(text) {
		const response = await fetch("http://localhost:11434/api/embeddings", {
			method: "POST",
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				model: "mxbai-embed-large",
				prompt: text
			})
		});
		const data = await response.json();
		return data.embedding;
	}

	async addText(text, fileName) {
		if (!this.collection) await this.init();
		const vector = await this.getEmbedding(text);

		await this.collection.add({
			ids: [Buffer.from(text + fileName + Date.now()).toString('base64').substring(0, 20)],
			embeddings: [vector],
			metadatas: [{ source: fileName }],
			documents: [text]
		});
	}

	async findRelevantContent(queryText, nResults = 3) {
		if (!this.collection) await this.init();

		const queryVector = await this.getEmbedding(queryText);

		const results = await this.collection.query({
			queryEmbeddings: [queryVector],
			nResults: nResults
		});


		if (results.documents && results.documents[0].length > 0) {
			return results.documents[0].join("\n\n---\n\n");
		}

		return "";
	}
}

decorate(injectable(), VectorService);