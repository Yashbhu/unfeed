import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Post } from "./content";
export const revision = "751bff37182d3f1213fa05d7196b954e230abad9";
export const modelId =
  "Xenova/all-MiniLM-L6-v2@" + revision + ":q8-mean-256:v1";
export const modelDir =
  process.env.UNFEED_MODEL_DIR || join(process.cwd(), ".models");
export const assets: Record<string, string> = {
  "model_quantized.onnx":
    "afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1",
  "tokenizer.json":
    "da0e79933b9ed51798a3ae27893d3c5fa4a201126cef75586296df9b4d2c62a0",
  "tokenizer_config.json":
    "9261e7d79b44c8195c1cada2b453e55b00aeb81e907a6664974b4d7776172ab3",
};
export function checked(file: string, bytes: Buffer) {
  if (createHash("sha256").update(bytes).digest("hex") !== assets[file])
    throw Error("Invalid model asset " + file);
  return bytes;
}
export function postText(p: Post) {
  return [p.title, p.body, p.community]
    .filter(Boolean)
    .join(". ")
    .replace(/https?:\/\/\S+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 2400);
}
async function load() {
  const [{ Tokenizer }, { InferenceSession, Tensor }] = await Promise.all([
    import("@huggingface/tokenizers"),
    import("onnxruntime-node"),
  ]);
  const bytes = (name: string) =>
    checked(name, readFileSync(join(modelDir, name)));
  const tokenizer = new Tokenizer(
    JSON.parse(bytes("tokenizer.json").toString()),
    JSON.parse(bytes("tokenizer_config.json").toString()),
  );
  const session = await InferenceSession.create(bytes("model_quantized.onnx"), {
    executionProviders: ["cpu"],
    intraOpNumThreads: 2,
    interOpNumThreads: 1,
  });
  return { tokenizer, session, Tensor };
}
let engine: ReturnType<typeof load> | undefined;
let outstanding = 0;
// One unpadded sequence at a time keeps dynamic quantization independent of batch neighbors.
export async function encode(text: string) {
  if (!text.trim() || outstanding >= 12)
    throw Error("Local encoder unavailable");
  outstanding++;
  try {
    const { tokenizer, session, Tensor } = await (engine ??= load());
    const ids = tokenizer.encode(
      text.normalize("NFKC").trim().slice(0, 2400),
    ).ids;
    if (ids.length > 256) ids.splice(255, ids.length - 256);
    const tensor = (v: number[]) =>
      new Tensor("int64", BigInt64Array.from(v, BigInt), [1, v.length]);
    const result = await session.run({
      input_ids: tensor(ids),
      attention_mask: tensor(ids.map(() => 1)),
      token_type_ids: tensor(ids.map(() => 0)),
    });
    const hidden = result.last_hidden_state.data as Float32Array;
    if (hidden.length !== 384 * ids.length)
      throw Error("Unexpected encoder output");
    const vector = Array<number>(384).fill(0);
    for (let i = 0; i < hidden.length; i++) vector[i % 384] += hidden[i];
    const norm = Math.hypot(...vector);
    if (!Number.isFinite(norm) || !norm) throw Error("Invalid embedding");
    return vector.map((x) => Math.fround(x / norm));
  } finally {
    outstanding--;
  }
}
