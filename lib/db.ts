import "server-only";

import { Db, MongoClient } from "mongodb";
import { randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "./passwords";
import { profileUrl, SAMPLE_PROFILES } from "./sample-profiles";

export const NORTHWIND_ID = "northwind";
const ADMIN_EMAIL = "rina@northwind.example";
const RECRUITER_EMAIL = "dev@northwind.example";
const LOCAL_INBOX = "http://127.0.0.1:4187/api/webhook-inbox";

const globalMongo = globalThis as unknown as {
  keelMongoClient?: MongoClient;
  keelMongoDb?: Db;
  keelMongoSeed?: Promise<void>;
};

export async function getMongoDb() {
  try {
    if (!globalMongo.keelMongoDb) {
      const uri = process.env.MONGODB_URI;
      if (!uri) throw new Error("MONGODB_URI is not configured.");

      globalMongo.keelMongoClient ??= new MongoClient(uri);
      await globalMongo.keelMongoClient.connect();
      globalMongo.keelMongoDb = globalMongo.keelMongoClient.db("keel");
    }

    globalMongo.keelMongoSeed ??= seedDatabase(globalMongo.keelMongoDb);
    await globalMongo.keelMongoSeed;
    return globalMongo.keelMongoDb;
  } catch (error) {
    globalMongo.keelMongoClient = undefined;
    globalMongo.keelMongoDb = undefined;
    globalMongo.keelMongoSeed = undefined;
    throw error;
  }
}

async function seedDatabase(db: Db) {
  const companies = db.collection("companies");
  const users = db.collection("users");
  const ledgers = db.collection("recruiterLedgers");
  const candidates = db.collection("candidates");

  await Promise.all([
    companies.createIndex({ id: 1 }, { unique: true }),
    users.createIndex({ id: 1 }, { unique: true }),
    users.createIndex({ email: 1 }, { unique: true }),
    ledgers.createIndex({ userId: 1 }, { unique: true }),
    candidates.createIndex({ id: 1 }, { unique: true }),
    candidates.createIndex({ companyId: 1, email: 1 }),
  ]);

  await companies.updateOne(
    { id: NORTHWIND_ID },
    {
      $setOnInsert: {
        id: NORTHWIND_ID,
        name: "Northwind Staffing",
        webhookUrl: LOCAL_INBOX,
        webhookSecret: randomBytes(24).toString("hex"),
      },
    },
    { upsert: true },
  );

  const adminApiToken = randomBytes(24).toString("hex");
  const admin = await users.findOne({ email: ADMIN_EMAIL });
  const adminId = admin?.id ?? randomUUID();
  await users.updateOne(
    { email: ADMIN_EMAIL },
    {
      $set: { companyId: NORTHWIND_ID, role: "admin", name: "Rina Kapoor" },
      $setOnInsert: {
        id: adminId,
        email: ADMIN_EMAIL,
        passwordHash: hashPassword("keel-demo"),
        apiToken: adminApiToken,
      },
    },
    { upsert: true },
  );

  await ledgers.updateOne(
    { userId: adminId },
    { $setOnInsert: { userId: adminId, balance: 40, used: 0, saved: 0, alertThreshold: 8 } },
    { upsert: true },
  );

  const recruiter = await users.findOne({ email: RECRUITER_EMAIL });
  const recruiterId = recruiter?.id ?? randomUUID();
  await users.updateOne(
    { email: RECRUITER_EMAIL },
    {
      $set: { companyId: NORTHWIND_ID, role: "recruiter", name: "Dev Shah" },
      $setOnInsert: {
        id: recruiterId,
        email: RECRUITER_EMAIL,
        passwordHash: hashPassword("keel-demo"),
        apiToken: randomBytes(24).toString("hex"),
      },
    },
    { upsert: true },
  );
  await ledgers.updateOne(
    { userId: recruiterId },
    { $setOnInsert: { userId: recruiterId, balance: 3, used: 0, saved: 0, alertThreshold: 3 } },
    { upsert: true },
  );

  await candidates.updateMany(
    { $or: [{ companyId: { $exists: false } }, { companyId: "" }] },
    { $set: { companyId: NORTHWIND_ID } },
  );

  const knownProfiles = [
    ["priya.nair@example.com", "Java, Spring, SQL, AWS", "Austin, TX"],
    ["marcus.hale@example.com", "Kubernetes, Terraform, Python, CI", "Remote — US"],
    ["elena.voss@example.com", "SQL, Excel, Tableau", "Austin, TX"],
  ] as const;
  for (const [email, skills, location] of knownProfiles) {
    await candidates.updateOne(
      { email },
      {
        $set: {
          skills: await candidates.findOne({ email }).then((row) => row?.skills || skills),
          location: await candidates.findOne({ email }).then((row) => row?.location || location),
        },
      },
    );
  }

  const priya = SAMPLE_PROFILES.find((profile) => profile.alreadyOnDesk);
  if (priya) {
    await candidates.updateOne(
      { email: priya.email },
      {
        $setOnInsert: {
          id: randomUUID(),
          fullName: priya.fullName,
          email: priya.email,
          phone: priya.phone,
          title: priya.title,
          source: priya.source,
          profileUrl: profileUrl(priya.slug),
          notes: "Imported before this demo. Saving her again should block the credit.",
          skills: "Java, Spring, SQL, AWS",
          location: "Austin, TX",
          companyId: NORTHWIND_ID,
          createdAt: Date.now() - 1000 * 60 * 60 * 24 * 12,
        },
      },
      { upsert: true },
    );
  }
}
