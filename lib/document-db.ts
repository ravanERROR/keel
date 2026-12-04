import "server-only";

import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

type Doc = Record<string, unknown>;
type Filter = Record<string, unknown>;
type Stored = { key: string; doc: Doc };

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
const filePath = path.join(process.cwd(), "data", "documents.json");

let pool: pg.Pool | undefined;

function fileLock() {
  const state = globalThis as unknown as { keelFileQueue?: Promise<void> };
  state.keelFileQueue ??= Promise.resolve();
  return state;
}

function asDoc(value: unknown): Doc {
  if (typeof value === "string") {
    const parsed = JSON.parse(value) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Doc;
    return {};
  }
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Doc;
  return {};
}

function matches(doc: Doc, filter: Filter | undefined): boolean {
  if (!filter) return true;
  for (const [key, value] of Object.entries(filter)) {
    if (key === "$or" && Array.isArray(value)) {
      if (!value.some((part) => matches(doc, part as Filter))) return false;
      continue;
    }
    if (key === "$and" && Array.isArray(value)) {
      if (!value.every((part) => matches(doc, part as Filter))) return false;
      continue;
    }
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const op = value as { $in?: unknown[]; $exists?: boolean };
      if (Array.isArray(op.$in)) {
        if (!op.$in.includes(doc[key])) return false;
        continue;
      }
      if (typeof op.$exists === "boolean") {
        const exists = doc[key] !== undefined && doc[key] !== null;
        if (op.$exists !== exists) return false;
        continue;
      }
    }
    if (doc[key] !== value) return false;
  }
  return true;
}

function docKey(doc: Doc) {
  if (typeof doc.id === "string" && doc.id) return doc.id;
  if (typeof doc.userId === "string" && doc.userId) return `user:${doc.userId}`;
  return randomUUID();
}

function applyUpdate(doc: Doc, update: Filter, inserting: boolean) {
  const next = { ...doc };
  if (inserting && update.$setOnInsert && typeof update.$setOnInsert === "object") {
    Object.assign(next, update.$setOnInsert);
  }
  if (update.$set && typeof update.$set === "object") Object.assign(next, update.$set);
  if (update.$inc && typeof update.$inc === "object") {
    for (const [key, amount] of Object.entries(update.$inc as Record<string, number>)) {
      const current = typeof next[key] === "number" ? next[key] : 0;
      next[key] = current + amount;
    }
  }
  return next;
}

async function withFile<T>(
  run: (data: Record<string, Record<string, Doc>>) => Promise<T> | T,
  persist: boolean,
) {
  const state = fileLock();
  const job = state.keelFileQueue!.then(async () => {
    await mkdir(path.dirname(filePath), { recursive: true });
    let data: Record<string, Record<string, Doc>> = {};
    try {
      data = JSON.parse(await readFile(filePath, "utf8")) as Record<string, Record<string, Doc>>;
    } catch (error) {
      const missing = (error as NodeJS.ErrnoException).code === "ENOENT";
      if (!missing) throw error;
    }
    const result = await run(data);
    if (persist) {
      const temporary = `${filePath}.tmp`;
      await writeFile(temporary, JSON.stringify(data));
      await rename(temporary, filePath);
    }
    return result;
  });
  state.keelFileQueue = job.then(
    () => undefined,
    () => undefined,
  );
  return job;
}

function postgres() {
  pool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 });
  return pool;
}

async function load(collection: string): Promise<Stored[]> {
  if (databaseUrl !== "") {
    const rows = await postgres().query<{ key: string; doc: unknown }>(
      "select key, doc from documents where collection = $1",
      [collection],
    );
    return rows.rows.map((row) => ({ key: row.key, doc: asDoc(row.doc) }));
  }
  return withFile((data) => {
    const bucket = data[collection] ?? {};
    return Object.entries(bucket).map(([key, doc]) => ({ key, doc: { ...doc } }));
  }, false);
}

async function write(collection: string, key: string, doc: Doc) {
  if (databaseUrl !== "") {
    await postgres().query(
      `insert into documents (collection, key, doc) values ($1, $2, $3::jsonb)
       on conflict (collection, key) do update set doc = excluded.doc`,
      [collection, key, JSON.stringify(doc)],
    );
    return;
  }
  await withFile((data) => {
    data[collection] ??= {};
    data[collection][key] = doc;
  }, true);
}

async function remove(collection: string, key: string) {
  if (databaseUrl !== "") {
    await postgres().query("delete from documents where collection = $1 and key = $2", [collection, key]);
    return;
  }
  await withFile((data) => {
    if (!data[collection]) return;
    delete data[collection][key];
  }, true);
}

class DocCursor<T> {
  private sortSpec: Record<string, number> | null = null;
  private limitN: number | null = null;

  constructor(
    private readonly rows: () => Promise<T[]>,
    private readonly filter: Filter,
  ) {}

  sort(spec: Record<string, number>) {
    this.sortSpec = spec;
    return this;
  }

  limit(count: number) {
    this.limitN = count;
    return this;
  }

  private async selected() {
    let docs = (await this.rows()).filter((doc) => matches(doc as Doc, this.filter));
    const spec = this.sortSpec;
    if (spec) {
      const [field, direction] = Object.entries(spec)[0] ?? [];
      if (field) {
        docs = [...docs].sort((left, right) => {
          const a = (left as Doc)[field] as number | string;
          const b = (right as Doc)[field] as number | string;
          if (a === b) return 0;
          const higher = a > b ? 1 : -1;
          return direction === -1 ? -higher : higher;
        });
      }
    }
    if (this.limitN != null) docs = docs.slice(0, this.limitN);
    return docs;
  }

  async toArray() {
    return this.selected();
  }

  async next() {
    const docs = await this.selected();
    return docs[0] ?? null;
  }
}

class DocCollection<T extends Doc> {
  constructor(private readonly name: string) {}

  async findOne(filter: Filter = {}) {
    const row = (await load(this.name)).find((item) => matches(item.doc, filter));
    return (row ? { ...row.doc } : null) as T | null;
  }

  find(filter: Filter = {}) {
    return new DocCursor<T>(async () => (await load(this.name)).map((item) => ({ ...item.doc }) as T), filter);
  }

  async insertOne(doc: T) {
    const copy = { ...doc };
    await write(this.name, docKey(copy), copy);
  }

  async updateOne(filter: Filter, update: Filter, options?: { upsert?: boolean }) {
    const rows = await load(this.name);
    const existing = rows.find((item) => matches(item.doc, filter));
    if (!existing) {
      if (!options?.upsert) return;
      const created = applyUpdate({}, update, true);
      await write(this.name, docKey(created), created);
      return;
    }
    await write(this.name, existing.key, applyUpdate(existing.doc, update, false));
  }

  async updateMany(filter: Filter, update: Filter) {
    const rows = await load(this.name);
    for (const row of rows) {
      if (!matches(row.doc, filter)) continue;
      await write(this.name, row.key, applyUpdate(row.doc, update, false));
    }
  }

  async deleteOne(filter: Filter) {
    const row = (await load(this.name)).find((item) => matches(item.doc, filter));
    if (!row) return;
    await remove(this.name, row.key);
  }

  async createIndex() {
    return this.name;
  }
}

export function createDocumentDb() {
  return {
    collection<T extends Doc>(name: string) {
      return new DocCollection<T>(name);
    },
  };
}
