// Reads [{text, sender, strict}] JSON from argv[2], prints the parse results as JSON.
// Driven by tools/parity.py, which compares them with the Python implementation.
import { readFileSync } from "node:fs";

import { parse } from "../dist/index.js";

const inputs = JSON.parse(readFileSync(process.argv[2], "utf-8"));
const results = inputs.map(({ text, sender, strict }) => parse(text, { sender, strict }));
process.stdout.write(JSON.stringify(results));
