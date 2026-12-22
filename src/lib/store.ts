import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export type ActivityType =
  | "login"
  | "pdf_upload"
  | "image_upload"
  | "pdf_download"
  | "image_download";

export interface StoredUser {
  username: string;
  passwordHash: string;
  salt: string;
  active: boolean;
  createdAt: string;
}

export interface ActivityEventMeta {
  fileName?: string;
  fileSize?: number;
  businessName?: string;
  invoiceNumber?: string;
  originalTotal?: number;
  finalTotal?: number;
  currency?: string;
}

export interface ActivityEvent extends ActivityEventMeta {
  id: string;
  type: ActivityType;
  username: string;
  timestamp: string;
  date: string; // YYYY-MM-DD
}

interface AppStoreData {
  users: StoredUser[];
  events: ActivityEvent[];
}

const DATA_DIR = path.join(process.cwd(), "data");
const STORE_PATH = path.join(DATA_DIR, "app-store.json");

function hashPassword(password: string, existingSalt?: string): {
  hash: string;
  salt: string;
} {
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

function readStore(): AppStoreData {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (!fs.existsSync(STORE_PATH)) {
    const initial: AppStoreData = { users: [], events: [] };
    const envUser = process.env.AUTH_USERNAME?.trim();
    const envPass = process.env.AUTH_PASSWORD;
    if (envUser && envPass) {
      const { hash, salt } = hashPassword(envPass);
      initial.users.push({
        username: envUser,
        passwordHash: hash,
        salt,
        active: true,
        createdAt: new Date().toISOString(),
      });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), "utf8");
    return initial;
  }

  try {
    const raw = fs.readFileSync(STORE_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<AppStoreData>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      events: Array.isArray(parsed.events) ? parsed.events : [],
    };
  } catch {
    return { users: [], events: [] };
  }
}

function writeStore(data: AppStoreData): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), "utf8");
}

export function authenticateStoredUser(
  username: string,
  password: string
): boolean {
  const store = readStore();
  const user = store.users.find(
    (u) => u.username.toLowerCase() === username.trim().toLowerCase()
  );
  if (!user || !user.active) return false;
  return verifyPasswordHash(password, user.passwordHash, user.salt);
}

export function isUserActive(username: string): boolean {
  const store = readStore();
  const user = store.users.find(
    (u) => u.username.toLowerCase() === username.trim().toLowerCase()
  );
  return Boolean(user && user.active);
}

export function createUser(
  username: string,
  password: string
): { ok: true; user: Omit<StoredUser, "passwordHash" | "salt"> } | { ok: false; error: string } {
  const cleanUser = username.trim();
  if (!cleanUser || cleanUser.length < 3) {
    return { ok: false, error: "User ID must be at least 3 characters." };
  }
  if (!password || password.length < 4) {
    return { ok: false, error: "Password must be at least 4 characters." };
  }

  const store = readStore();
  const exists = store.users.some(
    (u) => u.username.toLowerCase() === cleanUser.toLowerCase()
  );
  if (exists) {
    return { ok: false, error: "That User ID already exists." };
  }

  const { hash, salt } = hashPassword(password);
  const newUser: StoredUser = {
    username: cleanUser,
    passwordHash: hash,
    salt,
    active: true,
    createdAt: new Date().toISOString(),
  };

  store.users.push(newUser);
  writeStore(store);

  return {
    ok: true,
    user: {
      username: newUser.username,
      active: newUser.active,
      createdAt: newUser.createdAt,
    },
  };
}

export function setUserActive(username: string, active: boolean): boolean {
  const store = readStore();
  const user = store.users.find((u) => u.username === username);
  if (!user) return false;
  user.active = active;
  writeStore(store);
  return true;
}

export function deleteUser(username: string): boolean {
  const store = readStore();
  const before = store.users.length;
  store.users = store.users.filter((u) => u.username !== username);
  if (store.users.length === before) return false;
  writeStore(store);
  return true;
}

export function recordActivity(
  type: ActivityType,
  username: string,
  meta?: ActivityEventMeta
): void {
  if (!username) return;
  const store = readStore();
  const now = new Date();
  const date = now.toISOString().slice(0, 10);
  store.events.push({
    id: crypto.randomUUID(),
    type,
    username,
    timestamp: now.toISOString(),
    date,
    ...(meta ? meta : {}),
  });
  // Keep latest 5000 events
  if (store.events.length > 5000) {
    store.events = store.events.slice(-5000);
  }
  writeStore(store);
}

export function getAdminAnalytics() {
  const store = readStore();

  const userStats = store.users.map((u) => {
    const userEvents = store.events.filter(
      (e) => e.username.toLowerCase() === u.username.toLowerCase()
    );
    const logins = userEvents.filter((e) => e.type === "login");
    const pdfs = userEvents.filter((e) => e.type === "pdf_upload");
    const images = userEvents.filter((e) => e.type === "image_upload");
    const pdfDownloads = userEvents.filter((e) => e.type === "pdf_download");
    const imageDownloads = userEvents.filter((e) => e.type === "image_download");
    const lastLogin = logins.length > 0 ? logins[logins.length - 1].timestamp : null;

    return {
      username: u.username,
      active: u.active,
      createdAt: u.createdAt,
      loginCount: logins.length,
      pdfCount: pdfs.length,
      imageCount: images.length,
      pdfDownloadCount: pdfDownloads.length,
      imageDownloadCount: imageDownloads.length,
      lastLogin,
    };
  });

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

  for (const ev of store.events) {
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

  const recentEvents = [...store.events].reverse().slice(0, 100);

  return {
    summary: {
      totalUsers: store.users.length,
      activeUsers: store.users.filter((u) => u.active).length,
      totalLogins: store.events.filter((e) => e.type === "login").length,
      totalPdfUploads: store.events.filter((e) => e.type === "pdf_upload").length,
      totalImageUploads: store.events.filter((e) => e.type === "image_upload").length,
      totalPdfDownloads: store.events.filter((e) => e.type === "pdf_download").length,
      totalImageDownloads: store.events.filter((e) => e.type === "image_download").length,
    },
    users: userStats,
    dailyReports,
    recentEvents,
  };
}

export function getUserDetailsLast30Days(username: string) {
  const store = readStore();
  const user = store.users.find(
    (u) => u.username.toLowerCase() === username.trim().toLowerCase()
  );
  if (!user) return null;

  const now = new Date();
  const cutoffMs = now.getTime() - 30 * 24 * 60 * 60 * 1000;

  const allUserEvents = store.events.filter(
    (e) => e.username.toLowerCase() === user.username.toLowerCase()
  );

  const last30Events = allUserEvents
    .filter((e) => new Date(e.timestamp).getTime() >= cutoffMs)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  const loginHistory = last30Events.filter((e) => e.type === "login");
  const pdfUploads = last30Events.filter((e) => e.type === "pdf_upload");
  const imageUploads = last30Events.filter((e) => e.type === "image_upload");
  const pdfDownloads = last30Events.filter((e) => e.type === "pdf_download");
  const imageDownloads = last30Events.filter((e) => e.type === "image_download");

  // Build full 30-day calendar map (newest first)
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

  const allLogins = allUserEvents.filter((e) => e.type === "login");
  const lastLogin =
    allLogins.length > 0 ? allLogins[allLogins.length - 1].timestamp : null;

  return {
    user: {
      username: user.username,
      active: user.active,
      createdAt: user.createdAt,
    },
    periodDays: 30,
    summary: {
      totalLogins: loginHistory.length,
      totalPdfs: pdfUploads.length,
      totalImages: imageUploads.length,
      totalPdfDownloads: pdfDownloads.length,
      totalImageDownloads: imageDownloads.length,
      totalActivity: last30Events.length,
      allTimeLogins: allLogins.length,
      allTimePdfs: allUserEvents.filter((e) => e.type === "pdf_upload").length,
      allTimeImages: allUserEvents.filter((e) => e.type === "image_upload").length,
      allTimePdfDownloads: allUserEvents.filter((e) => e.type === "pdf_download").length,
      allTimeImageDownloads: allUserEvents.filter((e) => e.type === "image_download").length,
      lastLogin,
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
