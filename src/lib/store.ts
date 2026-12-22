import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Collection } from "mongodb";
import { getDb } from "./mongodb.ts";

export type ActivityType =
  | "login"
  | "pdf_upload"
  | "image_upload"
  | "pdf_download"
  | "image_download";

export interface ActivityEventMeta {
  fileName?: string;
  fileSize?: number;
  businessName?: string;
  invoiceNumber?: string;
  originalTotal?: number;
  finalTotal?: number;
  currency?: string;
}

export interface StoredUser {
  username: string;
  usernameLower: string;
  passwordHash: string;
  salt: string;
  active: boolean;
  createdAt: Date;
}

export interface StoredEvent extends ActivityEventMeta {
  id: string;
  type: ActivityType;
  username: string;
  usernameLower: string;
  timestamp: Date;
  date: string; // YYYY-MM-DD
}

const LEGACY_STORE_PATH = path.join(process.cwd(), "data", "app-store.json");

declare global {
  var __billAdjusterSeedPromise: Promise<void> | undefined;
}

function hashPassword(
  password: string,
  existingSalt?: string
): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { hash, salt };
}

function verifyPasswordHash(
  password: string,
  expectedHash: string,
  salt: string
): boolean {
  const { hash } = hashPassword(password, salt);
  const bufA = Buffer.from(hash, "hex");
  const bufB = Buffer.from(expectedHash, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function getCollections(): Promise<{
  users: Collection<StoredUser>;
  events: Collection<StoredEvent>;
}> {
  const db = await getDb();
  const users = db.collection<StoredUser>("users");
  const events = db.collection<StoredEvent>("events");

  if (!globalThis.__billAdjusterSeedPromise) {
    globalThis.__billAdjusterSeedPromise = seedIfEmpty(users, events).catch(
      (err) => {
        globalThis.__billAdjusterSeedPromise = undefined;
        throw err;
      }
    );
  }
  await globalThis.__billAdjusterSeedPromise;

  return { users, events };
}

async function seedIfEmpty(
  users: Collection<StoredUser>,
  events: Collection<StoredEvent>
): Promise<void> {
  const count = await users.estimatedDocumentCount();
  if (count > 0) return;

  // One-time import from legacy data/app-store.json if present
  if (fs.existsSync(LEGACY_STORE_PATH)) {
    try {
      const raw = fs.readFileSync(LEGACY_STORE_PATH, "utf8");
      const parsed = JSON.parse(raw) as {
        users?: Array<{
          username: string;
          passwordHash: string;
          salt: string;
          active: boolean;
          createdAt: string;
        }>;
        events?: Array<
          ActivityEventMeta & {
            id: string;
            type: ActivityType;
            username: string;
            timestamp: string;
            date: string;
          }
        >;
      };

      if (Array.isArray(parsed.users) && parsed.users.length > 0) {
        const docs: StoredUser[] = parsed.users.map((u) => ({
          username: u.username,
          usernameLower: u.username.trim().toLowerCase(),
          passwordHash: u.passwordHash,
          salt: u.salt,
          active: u.active,
          createdAt: new Date(u.createdAt),
        }));
        await users.insertMany(docs, { ordered: false }).catch(() => {});
      }

      if (Array.isArray(parsed.events) && parsed.events.length > 0) {
        const evDocs: StoredEvent[] = parsed.events.map((e) => ({
          ...e,
          usernameLower: e.username.trim().toLowerCase(),
          timestamp: new Date(e.timestamp),
        }));
        await events.insertMany(evDocs, { ordered: false }).catch(() => {});
      }
      return;
    } catch {
      // Fall through to env seed
    }
  }

  // Fallback seed from .env.local AUTH_USERNAME / AUTH_PASSWORD
  const envUser = process.env.AUTH_USERNAME?.trim();
  const envPass = process.env.AUTH_PASSWORD;
  if (envUser && envPass) {
    const { hash, salt } = hashPassword(envPass);
    await users.updateOne(
      { usernameLower: envUser.toLowerCase() },
      {
        $setOnInsert: {
          username: envUser,
          usernameLower: envUser.toLowerCase(),
          passwordHash: hash,
          salt,
          active: true,
          createdAt: new Date(),
        },
      },
      { upsert: true }
    );
  }
}

export async function authenticateStoredUser(
  username: string,
  password: string
): Promise<boolean> {
  const { users } = await getCollections();
  const user = await users.findOne({
    usernameLower: username.trim().toLowerCase(),
  });
  if (!user || !user.active) return false;
  return verifyPasswordHash(password, user.passwordHash, user.salt);
}

export async function isUserActive(username: string): Promise<boolean> {
  const { users } = await getCollections();
  const user = await users.findOne(
    { usernameLower: username.trim().toLowerCase(), active: true },
    { projection: { _id: 1 } }
  );
  return Boolean(user);
}

export async function createUser(
  username: string,
  password: string
): Promise<
  | {
      ok: true;
      user: { username: string; active: boolean; createdAt: string };
    }
  | { ok: false; error: string }
> {
  const cleanUser = username.trim();
  if (!cleanUser || cleanUser.length < 3) {
    return { ok: false, error: "User ID must be at least 3 characters." };
  }
  if (!password || password.length < 4) {
    return { ok: false, error: "Password must be at least 4 characters." };
  }

  const { users } = await getCollections();
  const usernameLower = cleanUser.toLowerCase();
  const existing = await users.findOne(
    { usernameLower },
    { projection: { _id: 1 } }
  );
  if (existing) {
    return { ok: false, error: "That User ID already exists." };
  }

  const { hash, salt } = hashPassword(password);
  const createdAt = new Date();
  await users.insertOne({
    username: cleanUser,
    usernameLower,
    passwordHash: hash,
    salt,
    active: true,
    createdAt,
  });

  return {
    ok: true,
    user: {
      username: cleanUser,
      active: true,
      createdAt: createdAt.toISOString(),
    },
  };
}

export async function setUserActive(
  username: string,
  active: boolean
): Promise<boolean> {
  const { users } = await getCollections();
  const res = await users.updateOne(
    { usernameLower: username.trim().toLowerCase() },
    { $set: { active } }
  );
  return res.matchedCount > 0;
}

export async function deleteUser(username: string): Promise<boolean> {
  const { users } = await getCollections();
  const res = await users.deleteOne({
    usernameLower: username.trim().toLowerCase(),
  });
  return res.deletedCount > 0;
}

export async function recordActivity(
  type: ActivityType,
  username: string,
  meta?: ActivityEventMeta
): Promise<void> {
  if (!username) return;
  const { events } = await getCollections();
  const now = new Date();
  await events.insertOne({
    id: crypto.randomUUID(),
    type,
    username: username.trim(),
    usernameLower: username.trim().toLowerCase(),
    timestamp: now,
    date: now.toISOString().slice(0, 10),
    ...(meta || {}),
  });
}

export async function getAdminAnalytics() {
  const { users, events } = await getCollections();

  // Parallel indexed queries + single $facet aggregation pipeline
  const [userDocs, faceted] = await Promise.all([
    users
      .find({}, { projection: { _id: 0, passwordHash: 0, salt: 0 } })
      .sort({ createdAt: 1 })
      .toArray(),
    events
      .aggregate<{
        byType: Array<{ _id: ActivityType; count: number }>;
        byUser: Array<{
          _id: string;
          loginCount: number;
          pdfCount: number;
          imageCount: number;
          pdfDownloadCount: number;
          imageDownloadCount: number;
          lastLogin: Date | null;
        }>;
        daily: Array<{
          _id: string;
          logins: number;
          pdfUploads: number;
          imageUploads: number;
          pdfDownloads: number;
          imageDownloads: number;
        }>;
        recent: StoredEvent[];
      }>([
        {
          $facet: {
            byType: [{ $group: { _id: "$type", count: { $sum: 1 } } }],
            byUser: [
              {
                $group: {
                  _id: "$usernameLower",
                  loginCount: {
                    $sum: { $cond: [{ $eq: ["$type", "login"] }, 1, 0] },
                  },
                  pdfCount: {
                    $sum: { $cond: [{ $eq: ["$type", "pdf_upload"] }, 1, 0] },
                  },
                  imageCount: {
                    $sum: { $cond: [{ $eq: ["$type", "image_upload"] }, 1, 0] },
                  },
                  pdfDownloadCount: {
                    $sum: { $cond: [{ $eq: ["$type", "pdf_download"] }, 1, 0] },
                  },
                  imageDownloadCount: {
                    $sum: {
                      $cond: [{ $eq: ["$type", "image_download"] }, 1, 0],
                    },
                  },
                  lastLogin: {
                    $max: {
                      $cond: [{ $eq: ["$type", "login"] }, "$timestamp", null],
                    },
                  },
                },
              },
            ],
            daily: [
              {
                $group: {
                  _id: "$date",
                  logins: {
                    $sum: { $cond: [{ $eq: ["$type", "login"] }, 1, 0] },
                  },
                  pdfUploads: {
                    $sum: { $cond: [{ $eq: ["$type", "pdf_upload"] }, 1, 0] },
                  },
                  imageUploads: {
                    $sum: { $cond: [{ $eq: ["$type", "image_upload"] }, 1, 0] },
                  },
                  pdfDownloads: {
                    $sum: { $cond: [{ $eq: ["$type", "pdf_download"] }, 1, 0] },
                  },
                  imageDownloads: {
                    $sum: {
                      $cond: [{ $eq: ["$type", "image_download"] }, 1, 0],
                    },
                  },
                },
              },
              { $sort: { _id: -1 } },
              { $limit: 90 },
            ],
            recent: [
              { $sort: { timestamp: -1 } },
              { $limit: 100 },
              { $project: { _id: 0, usernameLower: 0 } },
            ],
          },
        },
      ])
      .toArray(),
  ]);

  const agg = faceted[0] || {
    byType: [],
    byUser: [],
    daily: [],
    recent: [],
  };

  const typeCounts = new Map(agg.byType.map((t) => [t._id, t.count]));
  const userAggMap = new Map(agg.byUser.map((u) => [u._id, u]));

  const userStats = userDocs.map((u) => {
    const stat = userAggMap.get(u.usernameLower);
    return {
      username: u.username,
      active: u.active,
      createdAt: u.createdAt.toISOString(),
      loginCount: stat?.loginCount ?? 0,
      pdfCount: stat?.pdfCount ?? 0,
      imageCount: stat?.imageCount ?? 0,
      pdfDownloadCount: stat?.pdfDownloadCount ?? 0,
      imageDownloadCount: stat?.imageDownloadCount ?? 0,
      lastLogin: stat?.lastLogin ? new Date(stat.lastLogin).toISOString() : null,
    };
  });

  const dailyReports = agg.daily.map((d) => ({
    date: d._id,
    logins: d.logins,
    pdfUploads: d.pdfUploads,
    imageUploads: d.imageUploads,
    pdfDownloads: d.pdfDownloads,
    imageDownloads: d.imageDownloads,
  }));

  const recentEvents = agg.recent.map((e) => ({
    ...e,
    timestamp: new Date(e.timestamp).toISOString(),
  }));

  return {
    summary: {
      totalUsers: userDocs.length,
      activeUsers: userDocs.filter((u) => u.active).length,
      totalLogins: typeCounts.get("login") ?? 0,
      totalPdfUploads: typeCounts.get("pdf_upload") ?? 0,
      totalImageUploads: typeCounts.get("image_upload") ?? 0,
      totalPdfDownloads: typeCounts.get("pdf_download") ?? 0,
      totalImageDownloads: typeCounts.get("image_download") ?? 0,
    },
    users: userStats,
    dailyReports,
    recentEvents,
  };
}

export async function getUserDetailsLast30Days(username: string) {
  const { users, events } = await getCollections();
  const usernameLower = username.trim().toLowerCase();

  const user = await users.findOne(
    { usernameLower },
    { projection: { _id: 0, passwordHash: 0, salt: 0 } }
  );
  if (!user) return null;

  const now = new Date();
  const cutoffDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  // Uses compound index { usernameLower: 1, timestamp: -1 }
  const [last30Docs, allTimeAgg] = await Promise.all([
    events
      .find(
        { usernameLower, timestamp: { $gte: cutoffDate } },
        { projection: { _id: 0, usernameLower: 0 } }
      )
      .sort({ timestamp: -1 })
      .toArray(),
    events
      .aggregate<{ _id: ActivityType; count: number; latest: Date }>([
        { $match: { usernameLower } },
        {
          $group: {
            _id: "$type",
            count: { $sum: 1 },
            latest: { $max: "$timestamp" },
          },
        },
      ])
      .toArray(),
  ]);

  const last30Events = last30Docs.map((e) => ({
    ...e,
    timestamp: new Date(e.timestamp).toISOString(),
  }));

  const loginHistory = last30Events.filter((e) => e.type === "login");
  const pdfUploads = last30Events.filter((e) => e.type === "pdf_upload");
  const imageUploads = last30Events.filter((e) => e.type === "image_upload");
  const pdfDownloads = last30Events.filter((e) => e.type === "pdf_download");
  const imageDownloads = last30Events.filter(
    (e) => e.type === "image_download"
  );

  const dailyMap = new Map<
    string,
    {
      date: string;
      logins: number;
      pdfUploads: number;
      imageUploads: number;
      pdfDownloads: number;
      imageDownloads: number;
    }
  >();

  for (let i = 0; i < 30; i++) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    const key = d.toISOString().slice(0, 10);
    dailyMap.set(key, {
      date: key,
      logins: 0,
      pdfUploads: 0,
      imageUploads: 0,
      pdfDownloads: 0,
      imageDownloads: 0,
    });
  }

  for (const ev of last30Events) {
    const entry = dailyMap.get(ev.date) || {
      date: ev.date,
      logins: 0,
      pdfUploads: 0,
      imageUploads: 0,
      pdfDownloads: 0,
      imageDownloads: 0,
    };
    if (ev.type === "login") entry.logins += 1;
    else if (ev.type === "pdf_upload") entry.pdfUploads += 1;
    else if (ev.type === "image_upload") entry.imageUploads += 1;
    else if (ev.type === "pdf_download") entry.pdfDownloads += 1;
    else if (ev.type === "image_download") entry.imageDownloads += 1;
    dailyMap.set(ev.date, entry);
  }

  const dailyReports = Array.from(dailyMap.values()).sort((a, b) =>
    b.date.localeCompare(a.date)
  );

  const allTimeMap = new Map(allTimeAgg.map((t) => [t._id, t]));
  const lastLoginDate = allTimeMap.get("login")?.latest;

  return {
    user: {
      username: user.username,
      active: user.active,
      createdAt: user.createdAt.toISOString(),
    },
    periodDays: 30,
    summary: {
      totalLogins: loginHistory.length,
      totalPdfs: pdfUploads.length,
      totalImages: imageUploads.length,
      totalPdfDownloads: pdfDownloads.length,
      totalImageDownloads: imageDownloads.length,
      totalActivity: last30Events.length,
      allTimeLogins: allTimeMap.get("login")?.count ?? 0,
      allTimePdfs: allTimeMap.get("pdf_upload")?.count ?? 0,
      allTimeImages: allTimeMap.get("image_upload")?.count ?? 0,
      allTimePdfDownloads: allTimeMap.get("pdf_download")?.count ?? 0,
      allTimeImageDownloads: allTimeMap.get("image_download")?.count ?? 0,
      lastLogin: lastLoginDate ? new Date(lastLoginDate).toISOString() : null,
    },
    dailyReports,
    loginHistory,
    pdfUploads,
    imageUploads,
    pdfDownloads,
    imageDownloads,
    activityHistory: last30Events,
  };
}
