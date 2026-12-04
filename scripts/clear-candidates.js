const fs = require("node:fs");
const path = require("node:path");
const { MongoClient } = require("mongodb");

const ROOT = path.join(__dirname, "..");
const DB_NAME = "keel";
const PRESERVE = new Set(["users", "companies", "sessions", "recruiterLedgers"]);
const CANDIDATE_COLLECTIONS = ["candidates", "captures", "webhookDeliveries"];
const STARTING_BALANCE = { admin: 40, recruiter: 3 };

function readMongoUri() {
  const file = path.join(ROOT, ".env.local");
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    throw new Error("Could not read .env.local. MONGODB_URI is required.");
  }

  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    if (key !== "MONGODB_URI") continue;
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!value) break;
    return value;
  }

  throw new Error("MONGODB_URI is not set in .env.local.");
}

async function main() {
  const uri = readMongoUri();
  const client = new MongoClient(uri);
  await client.connect();
  try {
    const db = client.db(DB_NAME);
    const existing = await db.listCollections().toArray();
    const names = new Set(existing.map((collection) => collection.name));
    for (const name of CANDIDATE_COLLECTIONS) names.add(name);

    console.log("All collections:");
    for (const name of [...names].sort()) {
      const count = await db.collection(name).countDocuments();
      console.log(`  ${name}: ${count}${PRESERVE.has(name) ? " (kept)" : ""}`);
    }

    for (const name of [...names].sort()) {
      if (PRESERVE.has(name)) continue;
      const collection = db.collection(name);
      const before = await collection.countDocuments();
      const result = await collection.deleteMany({});
      const after = await collection.countDocuments();
      console.log(`${name}: before ${before}, deleted ${result.deletedCount}, after ${after}`);
      if (after !== 0) {
        throw new Error(`${name} still has ${after} document(s).`);
      }
    }

    const ledgers = db.collection("recruiterLedgers");
    const users = db.collection("users");
    const rows = await ledgers.find({}).toArray();
    for (const row of rows) {
      const user = await users.findOne({ id: row.userId });
      const role = user?.role === "admin" ? "admin" : "recruiter";
      const balance = STARTING_BALANCE[role];
      await ledgers.updateOne(
        { _id: row._id },
        { $set: { balance, used: 0, saved: 0 } },
      );
      const who = user?.email || row.userId;
      console.log(`credits ${who}: balance ${row.balance} -> ${balance}, used 0, saved 0`);
    }
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Clear failed.");
  process.exit(1);
});
