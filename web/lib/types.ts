export type ModelKey = "haiku-4.5" | "nova-2-lite" | "nova-micro" | "granite-4.2-3b";
export type QuestionType = "single_fact" | "reworded" | "multi_chunk" | "unanswerable";

export type Question = {
  id: number;
  type: QuestionType;
  question: string;
  /** Did the top 5 hold every required fact? Null when unanswerable. */
  hit: boolean | null;
  correct: Record<ModelKey, boolean>;
};

export type Model = { key: ModelKey; name: string; cost: number };

/** One shortlisted chunk. Pairs are [rank, score], with rank 1 the best. */
export type Candidate = {
  chunk: number;
  semantic: [number, number];
  keyword: [number, number];
  fused: number;
  rerank: [number, number];
  article: string;
  section: string;
  text: string;
  /** Evidence from the test set found in this chunk. */
  quotes: string[];
};

export type Trace = {
  id: number;
  reference: string;
  faithful: boolean | null;
  note: string;
  candidates: Candidate[];
  replies: Record<ModelKey, string>;
};

export type Corpus = {
  articles: string[];
  /** x, y (0 to 1) and article index, in chunk order. */
  points: [number, number, number][];
};

export const TYPE_NAMES: Record<QuestionType, string> = {
  single_fact: "Single fact",
  reworded: "Reworded",
  multi_chunk: "Multi-chunk",
  unanswerable: "Unanswerable",
};

/** Chunks sent to the model (K in src/constants.py). */
export const K = 5;
