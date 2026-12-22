import { MongoClient, type Db } from "mongodb";

declare global {
  var __billAdjusterMongoClientPromise: Promise<MongoClient> | undefined;
  var __billAdjusterMongoIndexed: boolean | undefined;
}

const DEFAULT_URI = "mongodb://localhost:27017";
const DEFAULT_DB = "bill_adjuster";

function getClientPromise(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI || DEFAULT_URI;

  if (!globalThis.__billAdjusterMongoClientPromise) {
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      minPoolSize: 1,
      serverSelectionTimeoutMS: 5000,
    });
    globalThis.__billAdjusterMongoClientPromise = client.connect();
  }

  return globalThis.__billAdjusterMongoClientPromise;
}

export async function getDb(): Promise<Db> {
  const client = await getClientPromise();
  const dbName = process.env.MONGODB_DB || DEFAULT_DB;
  const db = client.db(dbName);

  if (!globalThis.__billAdjusterMongoIndexed) {
    await Promise.all([
      db
        .collection("users")
        .createIndex({ usernameLower: 1 }, { unique: true, name: "uniq_username_lower" }),
      db
        .collection("events")
        .createIndex({ usernameLower: 1, timestamp: -1 }, { name: "idx_user_timestamp" }),
      db
        .collection("events")
        .createIndex({ date: -1, type: 1 }, { name: "idx_date_type" }),
      db
        .collection("events")
        .createIndex({ timestamp: -1 }, { name: "idx_timestamp_desc" }),
    ]);
    globalThis.__billAdjusterMongoIndexed = true;
  }

  return db;
}
