import dotenv from "dotenv";
dotenv.config();

// Kosongkan jika tidak ingin notifikasi Discord (README tetap update)
export const WEBHOOK_URL = process.env.WEBHOOK_URL || "";

// REST API WordPress wabetainfo.com
export const API_BASE = "https://wabetainfo.com/wp-json/wp/v2";
export const SOURCE_URL = "https://wabetainfo.com/";

// Filter kategori (ID dipisah koma). Kosong = semua kategori.
export const CATEGORIES = (process.env.CATEGORIES || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean)
  .map(Number)
  .filter((n) => Number.isInteger(n) && n > 0);

export const PER_PAGE = Math.min(Math.max(Number(process.env.PER_PAGE) || 30, 1), 100);
export const MAX_HISTORY = Math.max(Number(process.env.MAX_HISTORY) || 30, 1);
