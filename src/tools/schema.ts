// Small helpers shared by the tool modules: JSON Schema shorthands, and safe
// building of paths and query strings from tool arguments.

type Json = Record<string, unknown>;

export const str = (description: string, extra: Json = {}): Json => ({ type: "string", description, ...extra });
export const num = (description: string, extra: Json = {}): Json => ({ type: "number", description, ...extra });
export const bool = (description: string, extra: Json = {}): Json => ({ type: "boolean", description, ...extra });
export const obj = (description: string, extra: Json = {}): Json => ({ type: "object", description, ...extra });
export const arr = (description: string, items: Json = {}, extra: Json = {}): Json => ({
  type: "array",
  description,
  items,
  ...extra,
});

export function input(
  properties: Record<string, object>,
  required: string[] = []
): { type: "object"; properties: Record<string, object>; required?: string[] } {
  return required.length ? { type: "object", properties, required } : { type: "object", properties };
}

// The OData style paging and filtering most collection endpoints accept.
export const PAGING = {
  page: num("Page of results to retrieve, starting at 1"),
  pageSize: num("Number of results per page"),
};

// A value used as one path segment. Encoding keeps an argument such as
// "a/b" or "x?y=1" from changing which endpoint is called.
export function seg(value: unknown): string {
  return encodeURIComponent(String(value));
}

// Fail with the argument's name instead of sending "undefined" in a path.
export function need(args: Json, name: string): unknown {
  const value = args[name];
  if (value === undefined || value === null || value === "") {
    throw new Error(`Missing required argument: ${name}`);
  }
  return value;
}

// "<id>" or "key:<key>", for endpoints that address an object either way.
export function idOrKey(args: Json, idName: string, keyName: string): string {
  if (args[idName] !== undefined && args[idName] !== "") return seg(args[idName]);
  if (args[keyName] !== undefined && args[keyName] !== "") return `key:${seg(args[keyName])}`;
  throw new Error(`Provide either ${idName} or ${keyName}`);
}

// Copy the arguments that are set into query parameters, renaming on the way:
// query(args, { page: "$page" }) sends ?$page=2 when args.page is 2.
export function query(args: Json, map: Record<string, string>): Record<string, string | number | boolean> {
  const params: Record<string, string | number | boolean> = {};
  for (const [argName, paramName] of Object.entries(map)) {
    const value = args[argName];
    if (value === undefined || value === null || value === "") continue;
    params[paramName] = value as string | number | boolean;
  }
  return params;
}

// The request body: every argument except the ones that went into the path,
// the query string, or business unit selection.
export function bodyWithout(args: Json, ...names: string[]): Json {
  const skip = new Set(["business_unit", ...names]);
  return Object.fromEntries(Object.entries(args).filter(([name]) => !skip.has(name)));
}
