import fs from "fs";
import path from "path";
import { SOURCE_URL } from "./config.js";

const README_PATH = path.resolve("README.md");
const FEATURED_COUNT = 10;

const CATEGORY_ICON = {
  android: "📱",
  ios: "🍎",
  web: "🌐",
  windows: "🪟",
  mac: "💻",
  news: "📰",
  blog: "📝",
  help: "❓",
  deprecated: "🗑️",
  unknown: "🏷️",
};

const iconFor = (slug) => CATEGORY_ICON[String(slug || "").toLowerCase()] || "🏷️";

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
    .map((id) => categoryMap.get(Number(id))?.name || `#${id}`)
    .filter(Boolean);
  return names.length ? names.map((name) => `\`${escapeMd(name)}\``).join(" ") : "-";
};

const buildCardRows = (history, categoryMap) =>
  history
    .slice(0, FEATURED_COUNT)
    .map((post) => {
      const summary = truncate(post.description || post.excerpt || "", 220);
      const meta = [
        categoryTags(post, categoryMap),
        `🕒 ${formatDate(post.publishedAt)} WIB`,
        post.readingTime ? `⏱️ ${post.readingTime} menit baca` : null,
      ]
        .filter(Boolean)
        .join(" · ");

      const thumb = post.image
        ? `<img src="${escapeAttr(urlFor(post.image))}" width="240" alt="${escapeAttr(post.title)}">`
        : "_(tanpa gambar)_";

      return `| ${thumb} | **[${escapeMd(post.title)}](${urlFor(post.link)})**<br>${meta}<br><br>${escapeMd(summary)} |`;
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

  const categoryRows = activeCategories.length
    ? activeCategories
        .map(
          (c) =>
            `| ${iconFor(c.slug)} **${escapeMd(c.name)}** | \`${escapeMd(c.slug)}\` | ${formatNumber(c.count)} |`
        )
        .join("\n")
    : "| - | - | - |";

  const historyRows = history.length
    ? buildHistoryRows(history, categoryMap)
    : "| - | - | - | _Belum ada artikel._ |";

  const latestLine = latest
    ? `🆕 **Artikel terbaru:** [${escapeMd(latest.title)}](${urlFor(latest.link)}) · ${formatDate(latest.publishedAt)} WIB`
    : "🆕 **Artikel terbaru:** -";

  return `# 📰 WABetaInfo — Berita & Bocoran WhatsApp Terbaru

> Tracker otomatis berita, bocoran fitur, dan pembaruan WhatsApp Beta dari **[WABetaInfo](${SOURCE_URL})**. Data diambil dari REST API WordPress situs sumber, ditampilkan langsung di README ini, dan diperbarui otomatis oleh **GitHub Actions**.

🕒 **Update terakhir:** ${formatDateTime(updatedAt)} WIB
📚 **Artikel di riwayat:** ${history.length}
🗂️ **Total artikel di sumber:** ${formatNumber(total)}
🏷️ **Kategori tersedia:** ${activeCategories.length}
${latestLine}

---

## 🆕 Berita Terbaru

| Thumbnail | Artikel |
| --- | --- |
${cardRows}

---

## 📊 Statistik Kategori

| Kategori | Slug | Total Artikel |
| --- | --- | ---: |
${categoryRows}

---

## 🗂️ Riwayat ${history.length} Artikel Terakhir

| # | Tanggal (WIB) | Kategori | Artikel |
| ---: | --- | --- | --- |
${historyRows}

---

## 🛠️ Cara Kerja Repository Ini

- Workflow \`.github/workflows/wabetainfo.yml\` berjalan otomatis setiap **30 menit** (serta via \`workflow_dispatch\` / push perubahan workflow, \`src/\`, atau \`package.json\`).
- \`src/fetchPosts.js\` mengambil data JSON dari REST API WordPress WABetaInfo:
  - \`GET /wp-json/wp/v2/posts?per_page=30&_fields=...\` untuk artikel terbaru (bisa difilter lewat variabel \`CATEGORIES\`).
  - \`GET /wp-json/wp/v2/categories\` untuk peta id → nama, slug, dan jumlah artikel per kategori.
- Setiap artikel dinormalisasi: judul & ringkasan dibersihkan dari tag HTML dan entity, gambar diambil dari \`yoast_head_json.og_image\`, estimasi baca dari \`yoast_head_json.twitter_misc\`.
- \`src/storage.js\` menyimpan riwayat ke \`data/history.json\` beserta **fingerprint SHA-1** per artikel dan fingerprint snapshot README di \`data/state.json\`.
- Jika ada artikel baru, artikel lama yang diperbarui, atau perubahan statistik kategori:
  - \`README.md\` di-generate ulang oleh \`src/readme.js\`.
  - Artikel baru dikirim ke **Discord webhook** (jika secret \`WEBHOOK_URL\` diisi).
  - Workflow otomatis commit & push perubahan dengan pesan \`docs: update berita WABetaInfo\`.
- Jika data identik, tidak ada file yang diubah sehingga workflow **tidak membuat commit kosong**.
- Jika API gagal atau mengembalikan data kosong, README & state lama **tidak ditimpa** (run dianggap gagal / dilewati).

### ⚙️ Variabel Environment (opsional)

| Variabel | Default | Keterangan |
| --- | --- | --- |
| \`WEBHOOK_URL\` | _(kosong)_ | Discord webhook untuk notifikasi artikel baru (lewati jika kosong) |
| \`CATEGORIES\` | _(kosong)_ | ID kategori dipisah koma. Kosong = semua kategori. Contoh: \`16,19\` |
| \`PER_PAGE\` | \`30\` | Jumlah artikel terbaru yang diambil per eksekusi (maks 100) |
| \`MAX_HISTORY\` | \`30\` | Jumlah artikel yang disimpan di riwayat & ditampilkan di README |

---

<div align="center">

Dibuat dengan ❤️ oleh [RusdiEneri](https://github.com/RusdiEneri) · Sumber data: [WABetaInfo](${SOURCE_URL})

_README ini dibuat otomatis oleh GitHub Actions — jangan edit manual._

</div>
`;
}

export function updateReadme(data) {
  fs.writeFileSync(README_PATH, buildReadme(data), "utf8");
}
