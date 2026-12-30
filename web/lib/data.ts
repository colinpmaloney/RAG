import corpusJson from "@/data/corpus.json";
import modelsJson from "@/data/models.json";
import questionsJson from "@/data/questions.json";
import type { Corpus, Model, Question } from "./types";

export const questions = questionsJson as Question[];
export const models = modelsJson as Model[];
export const corpus = corpusJson as unknown as Corpus;
