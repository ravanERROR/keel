const fs = require("node:fs");
const path = require("node:path");
const { MongoClient } = require("mongodb");

function readUri(file) {
  const text = fs.readFileSync(file, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    if (trimmed.slice(0, eq).trim() !== "MONGODB_URI") continue;
    let uri = trimmed.slice(eq + 1).trim();
    if (
      (uri.startsWith('"') && uri.endsWith('"')) ||
      (uri.startsWith("'") && uri.endsWith("'"))
    ) {
      uri = uri.slice(1, -1);
    }
    return uri;
  }
  return "";
}

function describe(uri) {
  const parsed = new URL(uri);
  return `${parsed.protocol}//${parsed.hostname}${parsed.port ? `:${parsed.port}` : ""}${parsed.pathname}`;
}

async function dump(label, uri) {
  console.log(label, describe(uri));
  const client = new MongoClient(uri);
  await client.connect();
  try {
    const dbs = await client.db().admin().listDatabases();
    for (const info of dbs.databases) {
      if (info.name === "admin" || info.name === "local" || info.name === "config") continue;
      const db = client.db(info.name);
      const cols = await db.listCollections().toArray();
      for (const col of cols) {
        const collection = db.collection(col.name);
        const count = await collection.countDocuments();
        if (!count) {
          console.log(`  ${info.name}.${col.name}: 0`);
          continue;
        }
        const rows = await collection.find({}).project({
          fullName: 1,
          email: 1,
          outcome: 1,
          reason: 1,
          createdAt: 1,
          externalId: 1,
          profileUrl: 1,
          source: 1,
        }).limit(20).toArray();
        for (const row of rows) {
          const created = row.createdAt ? new Date(row.createdAt).toISOString() : "";
          console.log(`  ${info.name}.${col.name}: ${count} ${row.fullName || ""} ${row.email || ""} ${row.outcome || ""} ${row.reason || ""} ${created} ${row.externalId || ""} ${row.profileUrl || ""} ${row.source || ""}`);
        }
      }
    }
  } finally {
    await client.close();
  }
}

async function main() {
  const root = path.join(__dirname, "..");
  for (const name of [".env.local", ".env"]) {
    const file = path.join(root, name);
    if (!fs.existsSync(file)) {
      console.log(name, "missing");
      continue;
    }
    const uri = readUri(file);
    if (!uri) {
      console.log(name, "has no MONGODB_URI");
      continue;
    }
    await dump(name, uri);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "List failed.");
  process.exit(1);
});
