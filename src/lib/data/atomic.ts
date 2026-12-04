import type { Db } from "./db-type";

/** Una consulta de Drizzle armada pero sin ejecutar (insert/update/delete/select). */
export type Query = PromiseLike<unknown>;

/**
 * Corre varias escrituras como una sola: o se guardan todas o ninguna.
 * - Neon (driver HTTP): `db.batch`, que Neon ejecuta en una transacción.
 * - Postgres común y PGlite (tests): `db.transaction`.
 * Las consultas se arman con el `q` que recibe `build` (en una transacción tiene que ser esa
 * conexión). Las lecturas que deciden qué escribir van antes, fuera de acá.
 * Devuelve el resultado de cada consulta, en orden.
 */
export async function atomic(db: Db, build: (q: Db) => Query[]): Promise<unknown[]> {
  const batch = (db as unknown as { batch?: (queries: Query[]) => Promise<unknown[]> }).batch;
  if (typeof batch === "function") {
    const queries = build(db);
    return queries.length ? batch.call(db, queries) : [];
  }
  return db.transaction(async (tx) => {
    const out: unknown[] = [];
    for (const q of build(tx as unknown as Db)) out.push(await q);
    return out;
  });
}
