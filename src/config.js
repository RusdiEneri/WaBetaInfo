import dotenv from "dotenv";
dotenv.config();

// Kosongkan jika tidak ingin notifikasi Discord (README tetap update)
export const WEBHOOK_URL = process.env.WEBHOOK_URL || "";

// WordPress.com REST API untuk situs WABetaInfo.
// Situs aslinya di belakang Cloudflare dan menolak request dari IP runner GitHub (403),
// sedangkan endpoint publik WordPress.com menyajikan data yang sama tanpa pemblokiran.
export const API_BASE = "https://public-api.wordpress.com/rest/v1.1/sites/wabetainfo.com";
export const SOURCE_URL = "https://wabetainfo.com/";

// Filter kategori (slug dipisah koma). Kosong = semua kategori.
// Slug: android, ios, web, windows, mac, news, help, deprecated
export const CATEGORY_SLUGS = (process.env.CATEGORIES || "")
  .split(",")
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

// Nilai angka lama (ID kategori) tetap diterima dan dipetakan ke slug
const ID_TO_SLUG = { 16: "android", 19: "ios", 18: "web", 17: "windows", 99: "mac", 98: "news", 100: "help", 65: "deprecated" };

export const categorySlugs = () =>
  CATEGORY_SLUGS.map((s) => (/^\d+$/.test(s) ? ID_TO_SLUG[s] : s)).filter(Boolean);

export const MAX_HISTORY = Math.min(Math.max(Number(process.env.MAX_HISTORY) || 30, 1), 100);
