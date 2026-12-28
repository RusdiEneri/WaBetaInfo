import fs from "fs";
import path from "path";
import crypto from "crypto";
import { MAX_HISTORY } from "./config.js";

const STATE_PATH = path.resolve("data/state.json");
const HISTORY_PATH = path.resolve("data/history.json");

const sha1 = (payload) => crypto.createHash("sha1").update(JSON.stringify(payload)).digest("hex");

// Fingerprint hanya berisi field yang benar-benar ditampilkan di README / notifikasi
export function getPostFingerprint(post) {
  return sha1({
    id: post.id,
    title: post.title,
    excerpt: post.excerpt,
    description: post.description,
    link: post.link,
    image: post.image,
    publishedAt: post.publishedAt,
    modifiedAt: post.modifiedAt,
    categories: post.categories,
    categorySlugs: post.categorySlugs,
    author: post.author,
    readingTime: post.readingTime,
  });
}

// Fingerprint seluruh data yang memengaruhi isi README
export function getSnapshotFingerprint({ total, history, categories }) {
  return sha1({
    total,
    posts: history.map((post) => [post.id, post.fingerprint]),
    categories: categories
      .filter((c) => c.count > 0)
      .map((c) => [c.id, c.slug, c.count])
      .sort((a, b) => a[0] - b[0]),
  });
}

const defaultState = () => ({
  schemaVersion: 1,
  fingerprint: "",
  updatedAt: "",
  latestPostId: null,
  latestPostTitle: "",
  latestPostLink: "",
  latestPostDate: "",
  totalPosts: 0,
  historyCount: 0,
});

export function readState() {
  try {
    if (!fs.existsSync(STATE_PATH)) return defaultState();
    const data = JSON.parse(fs.readFileSync(STATE_PATH, "utf8"));
    if (!data || typeof data !== "object" || Array.isArray(data)) return defaultState();
    return { ...defaultState(), ...data };
  } catch {
    return defaultState();
  }
}

export function writeState(state) {
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2) + "\n", "utf8");
}

export function readHistory() {
  try {
    if (!fs.existsSync(HISTORY_PATH)) return [];
    const data = JSON.parse(fs.readFileSync(HISTORY_PATH, "utf8"));
    if (!Array.isArray(data)) return [];
    return data.filter((post) => post && typeof post === "object" && post.id != null);
  } catch {
    return [];
  }
}

export function writeHistory(history) {
  fs.mkdirSync(path.dirname(HISTORY_PATH), { recursive: true });
  fs.writeFileSync(HISTORY_PATH, JSON.stringify(history.slice(0, MAX_HISTORY), null, 2) + "\n", "utf8");
}

// Gabungkan artikel dari API ke riwayat lama.
// Artikel baru -> firstSeenAt diisi; artikel lama yang berubah -> konten diperbarui tanpa dianggap baru.
export function mergeHistory(history, posts, nowIso) {
  const next = history.map((item) => ({ ...item }));
  const indexById = new Map(next.map((item, index) => [item.id, index]));
  const newPosts = [];
  let touched = false;

  for (const post of posts) {
    const fingerprint = getPostFingerprint(post);
    const existingIndex = indexById.get(post.id);

    if (existingIndex === undefined) {
      const record = { ...post, firstSeenAt: nowIso, updatedAt: nowIso, fingerprint };
      next.push(record);
      indexById.set(post.id, next.length - 1);
      newPosts.push(record);
      touched = true;
    } else if (next[existingIndex].fingerprint !== fingerprint) {
      const existing = next[existingIndex];
      next[existingIndex] = {
        ...existing,
        ...post,
        firstSeenAt: existing.firstSeenAt || nowIso,
        updatedAt: nowIso,
        fingerprint,
      };
      touched = true;
    }
  }

  next.sort((a, b) => {
    const diff = Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
    if (Number.isFinite(diff) && diff !== 0) return diff;
    return Number(b.id) - Number(a.id);
  });

  const trimmed = next.slice(0, MAX_HISTORY);
  const changed = touched || JSON.stringify(trimmed) !== JSON.stringify(history);

  return { history: trimmed, newPosts, changed };
}
