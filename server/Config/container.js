import { Container } from "inversify";
import { TYPES } from "./types.js";
import { NeuroService } from "../Services/NeuroService.js";
import { AnalyzeController } from "../Controllers/analyzeController.js";

const myContainer = new Container();

myContainer.bind(TYPES.NeuroService).to(NeuroService);
myContainer.bind(TYPES.AnalyzeController).to(AnalyzeController);

export { myContainer };