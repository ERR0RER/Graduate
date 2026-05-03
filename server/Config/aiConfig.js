import { OpenAI } from "openai";

export const MODEL_CONFIG = {
	VISION_MODEL: 'moondream',
	TEXT_MODEL: 'gemma',
};

export const localAI = new OpenAI({
	baseURL: "http://127.0.0.1:11434/v1",
	apiKey: "ollama",
});