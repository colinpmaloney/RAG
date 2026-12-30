// Copied from the "Progress" and "Retrieval by chunking and K" tables in
// readme.md. These are past runs, so they can't be recomputed from eval/.
export const history = [
  { setup: "Whole sections", detail: "159 chunks, top 5", hits: 51, mrr: 0.71 },
  { setup: "512-token chunks", detail: "331 chunks, top 5", hits: 49, mrr: 0.7 },
  { setup: "Missing headings added", detail: "350 chunks, top 5", hits: 49, mrr: 0.72 },
  { setup: "256-token chunks", detail: "650 chunks, top 5", hits: 48, mrr: 0.75 },
  { setup: "Reranker added", detail: "650 chunks, top 5 of 20", hits: 54, mrr: 0.88 },
  { setup: "Keyword search added", detail: "650 chunks, top 5 of 20", hits: 55, mrr: 0.87 },
];
