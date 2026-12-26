import { assets, modelDir, revision, checked } from "../lib/encoder";
import { mkdir, writeFile, readFile, rename } from "node:fs/promises";
import { join } from "node:path";
async function install() {
  await mkdir(modelDir, { recursive: true });
  for (const file of Object.keys(assets)) {
    const path = join(modelDir, file);
    try {
      checked(file, await readFile(path));
      continue;
    } catch {}
    const url =
      "https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/" +
      revision +
      "/" +
      (file.endsWith(".onnx") ? "onnx/" : "") +
      file;
    const response = await fetch(url, { signal: AbortSignal.timeout(120000) });
    if (!response.ok) throw Error("Model download failed " + response.status);
    const tmp = path + "." + process.pid;
    await writeFile(
      tmp,
      checked(file, Buffer.from(await response.arrayBuffer())),
    );
    await rename(tmp, path);
  }
  console.log("MiniLM verified for offline inference");
}
install().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
