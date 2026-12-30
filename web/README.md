# Pipeline explorer

A Next.js site that shows how the RAG app in this repository handles each of its 67 test questions: where every shortlisted chunk ranked at each stage, what four models replied, and which replies were wrong.

There are two views:

- `/` is a five-step tour for people new to RAG. It follows one question at a time, in plain language.
- `/explorer` is the detailed version, with every question, rank, model and score.

It replays recorded runs. The build is static files, so hosting it needs no server, API keys or model calls.

## Run it

```bash
npm install
```

```bash
npm run dev
```

`npm run build` writes the site to `out/`, which any static host can serve. On Vercel, set the project's root directory to `web`.

## Update the data

The files in `data/` and `public/traces/` come from the Python code in `src/` and the results in `eval/`. After changing either, run this from the repository root:

```bash
python web/scripts/export_traces.py
```

It needs the packages in `requirements.txt` but no AWS credentials. It prints the hit rate and MRR, which should match `eval/retrieval_eval.py`, and warns if the saved answers came from different chunks than the ones now retrieved.

Two things are typed in by hand: the past setups in `lib/history.ts` and the model costs in `scripts/export_traces.py`. Both come from the main readme.
