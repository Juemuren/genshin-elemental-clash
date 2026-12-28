import type { ValidateFunction } from "ajv";
import type { Generation, TextModel } from "./model";

export async function runProbe(
  generate: TextModel["generate"],
  prompt: string,
  schemaText: string,
  signal: AbortSignal,
) {
  const request: Generation = { prompt };
  let validate: ValidateFunction | undefined;
  if (schemaText.trim()) {
    const { default: Ajv } = await import("ajv");
    try {
      const schema: unknown = JSON.parse(schemaText);
      if (!schema || typeof schema !== "object" || Array.isArray(schema))
        return { kind: "schemaError" } as const;
      if ("$async" in schema) return { kind: "schemaError" } as const;
      validate = new Ajv({ strictTypes: false, strictTuples: false }).compile(
        schema,
      );
      request.schema = schema;
    } catch (error) {
      return { kind: "schemaError", detail: String(error) } as const;
    }
  }
  signal.throwIfAborted();
  const start = performance.now();
  const text = await generate(request, signal);
  const response = {
    text,
    ms: Math.round(performance.now() - start),
  };
  if (!validate) return { kind: "received", ...response } as const;
  try {
    if (validate(JSON.parse(text)))
      return { kind: "passed", ...response } as const;
    return {
      kind: "mismatch",
      detail: validate.errors
        ?.map((error) => [error.instancePath, error.message].join(" "))
        .join("\n"),
      ...response,
    } as const;
  } catch {
    return { kind: "notJson", ...response } as const;
  }
}
