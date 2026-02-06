import { decode as cborDecode, encode as cborEncode } from "cbor-x";

function isBinWrapper(value: unknown): value is { $bin: string } {
  return (
    !!value &&
    typeof value === "object" &&
    Object.keys(value as Record<string, unknown>).length === 1 &&
    typeof (value as Record<string, unknown>).$bin === "string"
  );
}

function isBinaryLike(value: unknown): value is Uint8Array {
  return value instanceof Uint8Array || Buffer.isBuffer(value);
}

export function normalizeToBridge(value: unknown): unknown {
  if (isBinWrapper(value)) {
    return Uint8Array.from(Buffer.from(value.$bin, "base64"));
  }
  if (Array.isArray(value)) {
    return value.map(normalizeToBridge);
  }
  if (value && typeof value === "object") {
    const ret: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      ret[k] = normalizeToBridge(v);
    }
    return ret;
  }
  return value;
}

function decodeMaybeCbor(bytes: Uint8Array): unknown {
  try {
    return cborDecode(bytes);
  } catch {
    return { $bin: Buffer.from(bytes).toString("base64") };
  }
}

export function normalizeFromBridge(value: unknown): unknown {
  if (isBinaryLike(value)) {
    return normalizeFromBridge(decodeMaybeCbor(value));
  }
  if (Array.isArray(value)) {
    return value.map(normalizeFromBridge);
  }
  if (value && typeof value === "object") {
    const ret: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      ret[k] = normalizeFromBridge(v);
    }
    return ret;
  }
  return value;
}

export function wrapAsCbor(value: unknown): { $bin: string } {
  const encoded = cborEncode(value);
  return { $bin: Buffer.from(encoded).toString("base64") };
}
