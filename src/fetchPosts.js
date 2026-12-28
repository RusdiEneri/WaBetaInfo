import axios from "axios";
import { API_BASE, CATEGORIES, CATEGORY_SLUGS, MAX_HISTORY } from "./config.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const FIELDS = ["ID", "date", "modified", "slug", "URL", "title", "excerpt", "categories", "attachments", "content"].join(",");

const NAMED_ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  hellip: "…",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  rsquo: "’",
  lsquo: "‘",
  ldquo: "“",
  rdquo: "”",
  copy: "©",
  reg: "®",
  trade: "™",
};

const safeChar = (code) => {
  try {
    return String.fromCodePoint(code);
  } catch {
    return "";
  }
};

const decodeEntities = (text) =>
  String(text || "")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => safeChar(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => safeChar(parseInt(dec, 10)))
    .replace(/&([a-z]+);/gi, (match, name) => NAMED_ENTITIES[name.toLowerCase()] ?? match);

const stripHtml = (html) =>
  decodeEntities(String(html || "").replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();

const cleanExcerpt = (html) =>
  stripHtml(html)
    .replace(/\[\s*(?:…|\.\.\.)\s*\]/g, "…")
    .replace(/\s*…$/, "…")
    .trim();

// WordPress.com mengirim date dengan offset (+00:00), jadi bisa diparse langsung
const toIso = (value) => {
  const ms = Date.parse(value || "");
  return Number.isNaN(ms) ? "" : new Date(ms).toISOString();
};

const pickImage = (post) => {
  const images = Object.values(post.attachments || {}).filter((a) => String(a.mime_type || "").startsWith("image/"));
  if (images[0]?.URL) return images[0].URL;

  // Sebagian artikel tidak punya lampiran, gambarnya hanya tertanam di konten
  const match = String(post.content || "").match(/<img[^>]+src="([^"]+)"/i);
  return match ? decodeEntities(match[1]) : "";
};

const readingTime = (content) => {
  const words = stripHtml(content).split(/\s+/).filter(Boolean).length;
  return words > 0 ? Math.max(1, Math.round(words / 200)) : null;
};

export function normalizePost(post) {
  const categories = Object.values(post.categories || {});

  return {
    id: post.ID,
    slug: post.slug || "",
    link: post.URL || "",
    title: stripHtml(post.title || ""),
    excerpt: cleanExcerpt(post.excerpt || ""),
    description: cleanExcerpt(post.excerpt || ""),
    image: pickImage(post),
    publishedAt: toIso(post.date),
    modifiedAt: toIso(post.modified || post.date),
    categories: categories.map((c) => Number(c.ID)),
    categorySlugs: categories.map((c) => c.slug).filter(Boolean),
    author: stripHtml(post.author?.name || "WABetaInfo"),
    readingTime: readingTime(post.content || ""),
  };
}

async function request(url, params, maxRetries = 4) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await axios.get(url, {
        params,
        timeout: 25000,
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          Accept: "application/json",
        },
      });
    } catch (err) {
      const status = err.response?.status;
      const retryable = !status || status === 429 || status >= 500;

      if (!retryable || attempt === maxRetries) {
        throw new Error(`GET ${url} gagal (${status || err.code || err.message})`);
      }

      const retryAfter = Number(err.response?.headers?.["retry-after"]);
      const delay = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 1500 * 2 ** attempt;

      console.warn(`Request gagal (${status || err.code}). Retry ${attempt + 1}/${maxRetries} dalam ${delay}ms`);
      await sleep(delay);
    }
  }
}

export async function fetchCategories() {
  const res = await request(`${API_BASE}/categories/`, {
    number: 100,
    fields: "ID,name,slug,post_count,parent",
  });

  if (!Array.isArray(res.data?.categories)) {
    throw new Error("Struktur data kategori dari API tidak valid");
  }

  return res.data.categories.map((c) => ({
    id: Number(c.ID),
    name: c.name || "",
    slug: c.slug || "",
    count: Number(c.post_count) || 0,
    parent: Number(c.parent) || 0,
  }));
}

export async function fetchPosts() {
  const params = {
    number: MAX_HISTORY,
    fields: FIELDS,
  };

  const slugs = CATEGORY_SLUGS.length ? CATEGORY_SLUGS : CATEGORIES;
  if (slugs.length > 0) {
    params.category = slugs.join(",");
  }

  const res = await request(`${API_BASE}/posts/`, params);

  if (!Array.isArray(res.data?.posts)) {
    throw new Error("Struktur data postingan dari API tidak valid");
  }

  return {
    posts: res.data.posts.map(normalizePost),
    total: Number(res.data.found) || res.data.posts.length,
  };
}
