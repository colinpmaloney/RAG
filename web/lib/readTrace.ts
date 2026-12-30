import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Trace } from "./types";

/** Read a recorded trace at build time. For server components only. */
export const readTrace = (id: number) =>
  JSON.parse(readFileSync(join(process.cwd(), `public/traces/${id}.json`), "utf8")) as Trace;
