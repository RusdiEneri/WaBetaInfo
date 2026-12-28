import { WEBHOOK_URL } from "./config.js";
import { fetchCategories, fetchPosts } from "./fetchPosts.js";
import {
  readState,
  writeState,
  readHistory,
  writeHistory,
  mergeHistory,
  getSnapshotFingerprint,
} from "./storage.js";
import { sendNewPosts } from "./notifier.js";
import { updateReadme } from "./readme.js";

async function main() {
  console.log("WaBetaInfo Monitor started...");

  const [categories, feed] = await Promise.all([fetchCategories(), fetchPosts()]);

  // Guard: respons kosong / tidak valid -> jangan menimpa README & state lama
  if (feed.posts.length === 0) {
    console.log("⚠️ API mengembalikan 0 artikel -> skip run ini (README/state tidak ditimpa).");
    return;
  }

  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  for (const post of feed.posts) {
    post.categorySlugs = post.categories
      .map((id) => categoryMap.get(id)?.slug)
      .filter(Boolean);
  }

  const state = readState();
  const history = readHistory();
  const nowIso = new Date().toISOString();
  const isSeedRun = history.length === 0 && !state.fingerprint;

  const {
    history: nextHistory,
    newPosts,
    changed: historyChanged,
  } = mergeHistory(history, feed.posts, nowIso);

  const snapshotFingerprint = getSnapshotFingerprint({
    total: feed.total,
    history: nextHistory,
    categories,
  });

  const dataChanged = snapshotFingerprint !== state.fingerprint;
  const latest = nextHistory[0];

  // Timestamp hanya bergeser saat data berubah, agar README tidak berubah tiap run
  const updatedAt = dataChanged || !state.updatedAt ? nowIso : state.updatedAt;

  if (historyChanged) {
    writeHistory(nextHistory);
  }

  // Selalu regenerasi README supaya perubahan template/kode ikut terpakai.
  // Saat data identik, isi file tetap sama sehingga git tidak mendeteksi perubahan.
  updateReadme({
    history: nextHistory,
    categories,
    categoryMap,
    total: feed.total,
    updatedAt,
  });

  if (dataChanged) {
    writeState({
      schemaVersion: 1,
      fingerprint: snapshotFingerprint,
      updatedAt,
      latestPostId: latest?.id ?? null,
      latestPostTitle: latest?.title ?? "",
      latestPostLink: latest?.link ?? "",
      latestPostDate: latest?.publishedAt ?? "",
      totalPosts: feed.total,
      historyCount: nextHistory.length,
    });

    console.log(
      `✅ README.md + data diperbarui (${newPosts.length} artikel baru, riwayat ${nextHistory.length}/${feed.total} total artikel).`
    );
  } else {
    console.log("✅ Data WABetaInfo identik. README diregenerasi tanpa perubahan isi.");
  }

  if (newPosts.length > 0) {
    if (isSeedRun) {
      console.log(`ℹ️ Seed awal (${newPosts.length} artikel): notifikasi Discord dilewati.`);
    } else if (!WEBHOOK_URL) {
      console.log("ℹ️ WEBHOOK_URL kosong: notifikasi Discord dilewati.");
    } else {
      const sent = await sendNewPosts(newPosts, categoryMap);
      if (sent) console.log(`📨 ${newPosts.length} artikel baru dikirim ke Discord.`);
    }
  }
}

try {
  await main();
  console.log("WaBetaInfo Monitor finished.");
  process.exit(0);
} catch (err) {
  console.error("Fatal error:", err);
  process.exit(1);
}
