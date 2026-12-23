export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, code: string) { super(code); this.status = status; }
}

/** Without a PC, what a page asks is answered here; undefined leaves it to the phone. */
let stand: ((method: string, path: string) => unknown) | null = null;
export const answerWith = (f: typeof stand): void => { stand = f; };

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const made = stand?.(method, path);
  if (made !== undefined) return structuredClone(made) as T;
  const r = await fetch(path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, data.error ?? 'error');
  return data;
}
