import axios from "axios";
import { WEBHOOK_URL } from "./config.js";

const COLOR = 0x25d366;
const MAX_EMBEDS = 10; // batas embed per pesan Discord

const truncate = (text, max) => {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, max - 1).trimEnd() + "…";
};

export async function sendNewPosts(newPosts, categoryMap) {
  if (!WEBHOOK_URL || newPosts.length === 0) return false;

  const shown = newPosts.slice(0, MAX_EMBEDS);

  const embeds = shown.map((post) => {
    const cats = (post.categories || [])
      .map((id) => categoryMap.get(id)?.name || `#${id}`)
      .join(", ");

    const fields = [
      { name: "Kategori", value: truncate(cats || "-", 200), inline: true },
      {
        name: "Estimasi baca",
        value: post.readingTime ? `${post.readingTime} menit` : "-",
        inline: true,
      },
    ];

    const embed = {
      title: truncate(post.title || "(tanpa judul)", 256),
      url: post.link,
      description: truncate(post.description || post.excerpt || "-", 350),
      color: COLOR,
      fields,
      footer: { text: "WABetaInfo" },
    };

    if (post.publishedAt && !Number.isNaN(Date.parse(post.publishedAt))) {
      embed.timestamp = new Date(post.publishedAt).toISOString();
    }

    if (post.image) {
      embed.thumbnail = { url: post.image };
    }

    return embed;
  });

  const extra = newPosts.length > shown.length ? ` (menampilkan ${shown.length} terbaru)` : "";

  try {
    await axios.post(
      WEBHOOK_URL,
      {
        content: `🆕 **${newPosts.length} artikel baru** dari WABetaInfo${extra}`,
        embeds,
        allowed_mentions: { parse: [] },
      },
      { timeout: 15000 }
    );
    return true;
  } catch (err) {
    const status = err.response?.status;
    console.error(`Gagal mengirim Discord webhook (${status || err.message}).`);
    return false;
  }
}
