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

/** One search's own result: chunk, score, article, section, rank once fused. */
export type SearchResult = [number, number, string, string, number];

export type Trace = {
  id: number;
  reference: string;
  faithful: boolean | null;
  note: string;
  /** The top 10 of each search, before the two are combined. */
  searches: { semantic: SearchResult[]; keyword: SearchResult[] };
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

/** "Llama (language model)" is just "Llama" where space is tight. */
export const shortTitle = (title: string) => title.split(" (")[0];

/** Chunks sent to the model (K in src/constants.py). */
export const K = 5;
