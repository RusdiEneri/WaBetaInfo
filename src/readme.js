import fs from "fs";
import path from "path";
import { SOURCE_URL } from "./config.js";

const README_PATH = path.resolve("README.md");
const FEATURED_COUNT = 10;

// Nama kategori untuk teks (API mengirim huruf kapital semua)
const CATEGORY_LABEL = {
  android: "Android",
  ios: "iOS",
  web: "Web",
  windows: "Windows",
  mac: "Mac",
  news: "News",
  blog: "Blog",
  help: "Help",
  deprecated: "Deprecated",
  unknown: "Unknown",
};

const categoryLabel = (slug, fallback) => {
  const key = String(slug || "").toLowerCase();
  if (CATEGORY_LABEL[key]) return CATEGORY_LABEL[key];
  const name = String(fallback || key || "-").toLowerCase();
  return name.charAt(0).toUpperCase() + name.slice(1);
};

const formatNumber = (value) => new Intl.NumberFormat("id-ID").format(Number(value) || 0);

const formatDate = (iso) => {
  const ms = Date.parse(iso || "");
  if (Number.isNaN(ms)) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(ms));
};

const formatDateTime = (iso) => {
  const ms = Date.parse(iso || "");
  if (Number.isNaN(ms)) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "full",
    timeStyle: "medium",
  }).format(new Date(ms));
};

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/\s+/g, " ")
    .trim();

// Aman untuk sel tabel markdown (pipe harus di-escape agar tabel tidak pecah)
const escapeMd = (value) => escapeHtml(value).replace(/\|/g, "\\|");

// Aman untuk atribut HTML di dalam sel tabel
const escapeAttr = (value) => escapeHtml(value).replace(/\|/g, "&#124;");

const urlFor = (url) =>
  String(url || "")
    .replace(/\s/g, "%20")
    .replace(/\(/g, "%28")
    .replace(/\)/g, "%29");

const truncate = (text, max) => {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  const base = lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut;
  return base.replace(/[,.;:\s]+$/, "") + "…";
};

const categoryTags = (post, categoryMap) => {
  const names = (post.categories || [])
    .map((id) => {
      const category = categoryMap.get(Number(id));
      return category ? categoryLabel(category.slug, category.name) : `#${id}`;
    })
    .filter(Boolean);
  return names.length ? names.map((name) => `\`${escapeMd(name)}\``).join(" ") : "-";
};

const buildCardRows = (history, categoryMap) =>
  history
    .slice(0, FEATURED_COUNT)
    .map((post) => {
      const summary = truncate(post.description || post.excerpt || "", 220);
      const detail = [
        `Terbit ${formatDate(post.publishedAt)} WIB`,
        post.readingTime ? `estimasi ${post.readingTime} menit baca` : null,
      ]
        .filter(Boolean)
        .join(", ");

      const thumb = post.image
        ? `<img src="${escapeAttr(urlFor(post.image))}" width="240" alt="${escapeAttr(post.title)}">`
        : "_(tanpa gambar)_";

      return `| ${thumb} | **[${escapeMd(post.title)}](${urlFor(post.link)})**<br>${categoryTags(post, categoryMap)}<br>${detail}<br><br>${escapeMd(summary)} |`;
    })
    .join("\n");

const buildHistoryRows = (history, categoryMap) =>
  history
    .map(
      (post, index) =>
        `| ${index + 1} | ${formatDate(post.publishedAt)} | ${categoryTags(post, categoryMap)} | [${escapeMd(post.title)}](${urlFor(post.link)}) |`
    )
    .join("\n");

export function buildReadme({ history, categories, categoryMap, total, updatedAt }) {
  const latest = history[0];
  const activeCategories = [...categories]
    .filter((c) => c.count > 0)
    .sort((a, b) => b.count - a.count);

  const cardRows = history.length
    ? buildCardRows(history, categoryMap)
    : "| - | _Belum ada artikel._ |";

  const historyRows = history.length
    ? buildHistoryRows(history, categoryMap)
    : "| - | - | - | _Belum ada artikel._ |";

  const latestLine = latest
    ? `Artikel terbaru: [${escapeMd(latest.title)}](${urlFor(latest.link)}), terbit ${formatDate(latest.publishedAt)} WIB.`
    : "Artikel terbaru: belum ada.";

  const categoryLine = activeCategories.length
    ? `Jumlah artikel per kategori: ${activeCategories
        .map((c) => `${categoryLabel(c.slug, c.name)} ${formatNumber(c.count)}`)
        .join(", ")}.`
    : "";

  return `# WABetaInfo: Berita & Bocoran WhatsApp Terbaru

> Data berita dan bocoran fitur WhatsApp Beta dari **[WABetaInfo](${SOURCE_URL})**, diambil lewat WordPress.com REST API untuk situs sumber. README ini diperbarui otomatis oleh **GitHub Actions** setiap 30 menit.

Update terakhir ${formatDateTime(updatedAt)} WIB. Riwayat memuat ${history.length} dari ${formatNumber(total)} artikel di sumber.

${latestLine}

${categoryLine}

## Berita Terbaru

| Thumbnail | Artikel |
| --- | --- |
${cardRows}

## Riwayat ${history.length} Artikel Terakhir

| # | Tanggal (WIB) | Kategori | Artikel |
| ---: | --- | --- | --- |
${historyRows}

## Cara Kerja Repository Ini

- Workflow \`.github/workflows/wabetainfo.yml\` berjalan otomatis setiap **30 menit** (serta via \`workflow_dispatch\` / push perubahan workflow, \`src/\`, atau \`package.json\`).
- \`src/fetchPosts.js\` mengambil data JSON dari WordPress.com REST API untuk situs WABetaInfo. Endpoint ini menyajikan data yang sama dengan situs asli, tapi tidak diblokir Cloudflare saat dijalankan dari runner GitHub:
  - \`GET /rest/v1.1/sites/wabetainfo.com/posts/\` untuk artikel terbaru (jumlah mengikuti \`MAX_HISTORY\`, maksimal 100, bisa difilter lewat \`CATEGORIES\`).
  - \`GET /rest/v1.1/sites/wabetainfo.com/categories/\` untuk peta id, slug, dan jumlah artikel per kategori.
- Setiap artikel dinormalisasi: judul & ringkasan dibersihkan dari tag HTML dan entity, gambar diambil dari lampiran \`image/*\` atau gambar pertama di dalam konten, estimasi baca dihitung dari jumlah kata.
- \`src/storage.js\` menyimpan riwayat ke \`data/history.json\` beserta **fingerprint SHA-1** per artikel dan fingerprint snapshot README di \`data/state.json\`.
- Jika ada artikel baru, artikel lama yang diperbarui, atau perubahan statistik kategori:
  - Artikel baru dikirim ke **Discord webhook** (jika secret \`WEBHOOK_URL\` diisi).
  - Workflow otomatis commit & push perubahan dengan pesan \`docs: update berita WABetaInfo\`.
- README selalu diregenerasi tiap run agar perubahan template ikut terpakai. Workflow hanya commit jika isi file benar-benar berubah, jadi tidak ada commit kosong.
- Jika API gagal, run ikut gagal tanpa menyentuh README/state. Jika API mengembalikan 0 artikel, run dilewati.

### Variabel Environment (opsional)

| Variabel | Default | Keterangan |
| --- | --- | --- |
| \`WEBHOOK_URL\` | _(kosong)_ | Discord webhook untuk notifikasi artikel baru (lewati jika kosong) |
| \`CATEGORIES\` | _(kosong)_ | Slug kategori dipisah koma. Kosong = semua kategori. Contoh: \`android,ios\` |
| \`MAX_HISTORY\` | \`30\` | Jumlah artikel yang disimpan di riwayat & ditampilkan di README (maks 100) |

Sumber data: [WABetaInfo](${SOURCE_URL}). Dibuat oleh [RusdiEneri](https://github.com/RusdiEneri). README ini dibuat otomatis oleh GitHub Actions, jangan edit manual.
`;
}

export function updateReadme(data) {
  fs.writeFileSync(README_PATH, buildReadme(data), "utf8");
}
