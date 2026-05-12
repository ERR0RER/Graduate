import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from "url";
import analyzeRoutes from './Routes/analyzeRoutes.js';

import { MODEL_CONFIG } from './Config/aiConfig.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.resolve(__dirname, 'client')));
app.use('/uploads', express.static(path.resolve(__dirname, 'uploads')));

app.use('/api/v1', analyzeRoutes);

app.get('/', (req, res) => {
	res.sendFile(path.resolve(__dirname, 'client/mainPage.html'));
});

app.listen(PORT, () => {
	console.log(`\nGraduate AI запущен на http://localhost:${PORT}
Text model: ${MODEL_CONFIG.TEXT_MODEL}
Vision model: ${MODEL_CONFIG.VISION_MODEL}
`);
});