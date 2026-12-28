import axios from "axios";
import { API_BASE, CATEGORIES, MAX_HISTORY } from "./config.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const FIELDS = [
  "id",
  "date",
  "date_gmt",
  "modified",
  "modified_gmt",
  "slug",
  "link",
  "title",
  "excerpt",
  "categories",
  "author",
  "yoast_head_json.og_image",
  "yoast_head_json.description",
  "yoast_head_json.twitter_misc",
  "yoast_head_json.author",
].join(",");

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

// Decode entity HTML (&#8217; / &hellip; / &nbsp;) tanpa dependensi tambahan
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

const parseReadingTime = (value) => {
  const match = String(value || "").match(/(\d+)/);
  return match ? Number(match[1]) : null;
};

// date_gmt dari WordPress tidak menyertakan suffix "Z".
// Tanpa normalisasi ini, hasil format waktu berbeda antara mesin lokal dan runner CI (UTC).
const toUtcIso = (value) => {
  const text = String(value || "").trim();
  if (!text) return "";
  return /[zZ]$|[+-]\d{2}:?\d{2}$/.test(text) ? text : `${text}Z`;
};

export function normalizePost(post) {
  const yoast = post.yoast_head_json || {};
  const image = yoast.og_image?.[0];

  return {
    id: post.id,
    slug: post.slug || "",
    link: post.link || "",
    title: stripHtml(post.title?.rendered || ""),
    excerpt: cleanExcerpt(post.excerpt?.rendered || ""),
    description: stripHtml(yoast.description || ""),
    image: image?.url || "",
    publishedAt: toUtcIso(post.date_gmt || post.date),
    modifiedAt: toUtcIso(post.modified_gmt || post.modified),
    categories: Array.isArray(post.categories) ? post.categories : [],
    categorySlugs: [],
    author: stripHtml(yoast.author || ""),
    readingTime: parseReadingTime(yoast.twitter_misc?.["Est. reading time"]),
  };
}

async function request(url, params, maxRetries = 4) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await axios.get(url, {
        params,
        timeout: 25000,
        headers: {
          // UA browser dipakai karena Cloudflare memblokir UA bot (403)
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          Accept: "application/json, text/plain, */*",
          "Accept-Language": "en-US,en;q=0.9",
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
  const res = await request(`${API_BASE}/categories`, {
    per_page: 100,
    _fields: "id,name,slug,count,parent",
  });

  if (!Array.isArray(res.data)) {
    throw new Error("Struktur data kategori dari API tidak valid");
  }

  return res.data.map((c) => ({
    id: Number(c.id),
    name: c.name || "",
    slug: c.slug || "",
    count: Number(c.count) || 0,
    parent: Number(c.parent) || 0,
  }));
}

export async function fetchPosts() {
  const params = {
    per_page: MAX_HISTORY,
    orderby: "date",
    order: "desc",
    _fields: FIELDS,
  };

  if (CATEGORIES.length > 0) {
    params.categories = CATEGORIES.join(",");
  }

  const res = await request(`${API_BASE}/posts`, params);

  if (!Array.isArray(res.data)) {
    throw new Error("Struktur data postingan dari API tidak valid");
  }

  return {
    posts: res.data.map(normalizePost),
    total: Number(res.headers?.["x-wp-total"]) || res.data.length,
  };
}
