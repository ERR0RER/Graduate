import { OpenAI } from "openai";

export const MODEL_CONFIG = {
	VISION_MODEL: 'moondream',
	TEXT_MODEL: 'gemma',
};

export const localAI = new OpenAI({
	baseURL: process.env.OLLAMA_HOST || 'http://localhost:11434',
	apiKey: "ollama",
});