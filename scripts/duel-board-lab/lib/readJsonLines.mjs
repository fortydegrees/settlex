import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";

export async function* readJsonLines(path) {
  const input = createReadStream(path, { encoding: "utf8" });
  const lines = createInterface({ input, crlfDelay: Infinity });
  try {
    for await (const line of lines) {
      if (line.trim()) yield JSON.parse(line);
    }
  } finally {
    // Inspection may return its match before the stream has reached EOF.
    lines.close();
    input.destroy();
  }
}
