import { createHash } from "node:crypto";
import mongoose from "mongoose";
import { MongoSession } from "./mongo-models";
import { emptySession, type SessionDocument } from "./types";
import { logger } from "../lib/logger";

const mongoUri = process.env.MONGODB_URI;
let mongoReady: Promise<typeof mongoose> | undefined;
export const storageMode = mongoUri ? "mongodb" : "postgresql-demo";
if (!mongoUri) logger.info("VoxBrand uses the provisioned PostgreSQL document store for the demo. Set MONGODB_URI to use the included MongoDB schema and repository.");

async function connectMongo() {
  if (!mongoUri) throw new Error("MongoDB is not configured.");
  mongoReady ??= mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 10000 });
  return mongoReady;
}

export function sessionKey(cookie: string) {
  return createHash("sha256").update(cookie).digest("hex");
}
export async function loadDocument(id: string): Promise<SessionDocument> {
  if (mongoUri) {
    await connectMongo();
    const row = await MongoSession.findById(id).lean();
    return row ? JSON.parse(JSON.stringify(row.document)) as SessionDocument : emptySession();
  }
  const { pool } = await import("@workspace/db");
  const result = await pool.query("SELECT document FROM vox_sessions WHERE id = $1 AND updated_at > now() - interval '7 days'", [id]);
  return result.rows[0]?.document ?? emptySession();
}
export async function saveDocument(id: string, document: SessionDocument) {
  if (mongoUri) {
    await connectMongo();
    await MongoSession.findByIdAndUpdate(id, { $set: { document } }, { upsert: true, runValidators: true });
    return;
  }
  const { pool } = await import("@workspace/db");
  await pool.query(
    "INSERT INTO vox_sessions (id, document, updated_at) VALUES ($1, $2::jsonb, now()) ON CONFLICT (id) DO UPDATE SET document = EXCLUDED.document, updated_at = now()",
    [id, JSON.stringify(document)],
  );
}

// Serialize mutations for a browser session. PostgreSQL's advisory lock also
// makes this safe across multiple Node instances in the default repository.
const locks = new Map<string, Promise<void>>();
export async function withDocument<T>(id: string, mutate: (doc: SessionDocument) => Promise<T> | T): Promise<T> {
  const previous = locks.get(id) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>(resolve => { release = resolve; });
  locks.set(id, current);
  await previous;
  let connection: import("pg").PoolClient | null = null;
  try {
    if (!mongoUri) connection = await (await import("@workspace/db")).pool.connect();
    if (connection) await connection.query("SELECT pg_advisory_lock(hashtextextended($1, 0))", [id]);
    // Use the locked connection for reads and writes as well; acquiring an
    // extra pool client here can deadlock when concurrent sessions fill it.
    const doc: SessionDocument = connection
      ? (await connection.query("SELECT document FROM vox_sessions WHERE id = $1 AND updated_at > now() - interval '7 days'", [id])).rows[0]?.document ?? emptySession()
      : await loadDocument(id);
    const result = await mutate(doc);
    if (connection) {
      await connection.query(
        "INSERT INTO vox_sessions (id, document, updated_at) VALUES ($1, $2::jsonb, now()) ON CONFLICT (id) DO UPDATE SET document = EXCLUDED.document, updated_at = now()",
        [id, JSON.stringify(doc)],
      );
    } else await saveDocument(id, doc);
    return result;
  } finally {
    if (connection) {
      await connection.query("SELECT pg_advisory_unlock(hashtextextended($1, 0))", [id]).catch(() => {});
      connection.release();
    }
    release();
    if (locks.get(id) === current) locks.delete(id);
  }
}
