import "server-only";

import { Db, MongoClient } from "mongodb";
import { randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "./passwords";

export const NORTHWIND_ID = "northwind";
const SUPER_ADMIN_EMAIL = "rina@northwind.example";
const RECRUITER_EMAIL = "dev@northwind.example";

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
  const candidates = db.collection("candidates");
  const blockedIdentities = db.collection("blockedIdentities");

  await Promise.all([
    companies.createIndex({ id: 1 }, { unique: true }),
    users.createIndex({ id: 1 }, { unique: true }),
    users.createIndex({ email: 1 }, { unique: true }),
    users.createIndex({ companyId: 1 }),
    candidates.createIndex({ id: 1 }, { unique: true }),
    candidates.createIndex({ companyId: 1, email: 1 }),
    blockedIdentities.createIndex({ companyId: 1, email: 1 }),
    blockedIdentities.createIndex({ companyId: 1, phone: 1 }),
  ]);

  await users.updateMany({ role: "admin" }, { $set: { role: "super_admin" } });

  await companies.updateOne(
    { id: NORTHWIND_ID },
    {
      $set: {
        blocked: false,
        webhookUrl: `http://127.0.0.1:4187/api/webhook-inbox/${NORTHWIND_ID}`,
      },
      $setOnInsert: {
        id: NORTHWIND_ID,
        name: "Northwind Staffing",
        webhookSecret: randomBytes(24).toString("hex"),
      },
    },
    { upsert: true },
  );

  const companyRows = await companies.find({}).toArray();
  for (const company of companyRows) {
    const webhookUrl = `http://127.0.0.1:4187/api/webhook-inbox/${company.id}`;
    if (company.webhookUrl !== webhookUrl) {
      await companies.updateOne({ id: company.id }, { $set: { webhookUrl } });
    }
  }

  const superAdmin = await users.findOne({ email: SUPER_ADMIN_EMAIL });
  const superAdminId = superAdmin?.id ?? randomUUID();
  await users.updateOne(
    { email: SUPER_ADMIN_EMAIL },
    {
      $set: {
        role: "super_admin",
        name: "Rina Kapoor",
        blocked: false,
      },
      $unset: { companyId: "" },
      $setOnInsert: {
        id: superAdminId,
        email: SUPER_ADMIN_EMAIL,
        passwordHash: hashPassword("keel-demo"),
        apiToken: randomBytes(24).toString("hex"),
      },
    },
    { upsert: true },
  );

  const recruiter = await users.findOne({ email: RECRUITER_EMAIL });
  const recruiterId = recruiter?.id ?? randomUUID();
  await users.updateOne(
    { email: RECRUITER_EMAIL },
    {
      $set: {
        companyId: NORTHWIND_ID,
        role: "recruiter",
        name: "Dev Shah",
        blocked: false,
      },
      $setOnInsert: {
        id: recruiterId,
        email: RECRUITER_EMAIL,
        passwordHash: hashPassword("keel-demo"),
        apiToken: randomBytes(24).toString("hex"),
      },
    },
    { upsert: true },
  );

  await candidates.updateMany(
    { $or: [{ companyId: { $exists: false } }, { companyId: "" }] },
    { $set: { companyId: NORTHWIND_ID } },
  );
  await candidates.updateMany(
    { blocked: { $exists: false } },
    { $set: { blocked: false } },
  );

  const knownProfiles = [
    ["priya.nair@example.com", "Java, Spring, SQL, AWS", "Austin, TX"],
    ["marcus.hale@example.com", "Kubernetes, Terraform, Python, CI", "Remote — US"],
    ["elena.voss@example.com", "SQL, Excel, Tableau", "Austin, TX"],
  ] as const;
  for (const [email, skills, location] of knownProfiles) {
    const row = await candidates.findOne({ email });
    if (!row) continue;
    await candidates.updateOne(
      { email },
      {
        $set: {
          skills: row.skills || skills,
          location: row.location || location,
        },
      },
    );
  }
}