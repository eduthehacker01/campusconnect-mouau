const COMMUNITY_META_PREFIX = "__MC_META__:";

export const COMMUNITY_EDIT_CATEGORIES = [
  "Technology",
  "Business",
  "Sports",
  "Career",
  "Academics",
  "Other",
];

export const SUGGESTED_COMMUNITY_RULES = [
  "Be respectful and courteous to all MOUAU & Umudike community members.",
  "Keep discussions, photos, and updates relevant to this community.",
  "No spam, scams, hate speech, harassment, or misleading links.",
  "Verify campus announcements and listings before sharing.",
];

export function extractCommunityMeta(rawLatestPostPreview) {
  if (
    typeof rawLatestPostPreview === "string" &&
    rawLatestPostPreview.startsWith(COMMUNITY_META_PREFIX)
  ) {
    try {
      const parsed = JSON.parse(
        rawLatestPostPreview.slice(COMMUNITY_META_PREFIX.length)
      );
      if (parsed && typeof parsed === "object") {
        return { isMeta: true, meta: parsed };
      }
    } catch {
      return { isMeta: false, meta: null };
    }
  }
  return { isMeta: false, meta: null };
}

export function hydrateCommunityRow(row) {
  if (!row || typeof row !== "object") return row;
  const { isMeta, meta } = extractCommunityMeta(row.latest_post_preview);
  if (!isMeta || !meta) {
    return {
      ...row,
      pinned_post_ids: Array.isArray(row.pinned_post_ids) ? row.pinned_post_ids : [],
    };
  }

  return {
    ...row,
    avatar_url:
      row.avatar_url ||
      (typeof meta.avatar_url === "string" ? meta.avatar_url : null),
    rules:
      row.rules ||
      (typeof meta.rules === "string" ? meta.rules : null),
    pinned_post_ids: Array.isArray(meta.pinned_post_ids)
      ? meta.pinned_post_ids.filter((id) => typeof id === "string" && id.trim())
      : [],
    latest_post_preview:
      typeof meta.pinned_topic === "string" && meta.pinned_topic.trim()
        ? meta.pinned_topic
        : null,
  };
}

export function encodeFallbackLatestPostPreview(
  existingLatestPostPreview,
  { avatarUrl = null, rules = null, pinnedPostIds = undefined } = {}
) {
  const { isMeta, meta } = extractCommunityMeta(existingLatestPostPreview);
  const pinnedTopic = isMeta
    ? typeof meta?.pinned_topic === "string"
      ? meta.pinned_topic.trim()
      : ""
    : typeof existingLatestPostPreview === "string"
    ? existingLatestPostPreview.trim()
    : "";

  const cleanAvatar = avatarUrl ? String(avatarUrl).trim() : null;
  const cleanRules = rules ? String(rules).trim() : null;
  const cleanPinnedIds = Array.isArray(pinnedPostIds)
    ? Array.from(
        new Set(
          pinnedPostIds
            .map((id) => String(id || "").trim())
            .filter(Boolean)
        )
      ).slice(0, 5)
    : isMeta && Array.isArray(meta?.pinned_post_ids)
    ? meta.pinned_post_ids
    : [];

  if (!cleanAvatar && !cleanRules && cleanPinnedIds.length === 0) {
    return pinnedTopic || null;
  }

  const nextMeta = {
    ...(pinnedTopic ? { pinned_topic: pinnedTopic } : {}),
    avatar_url: cleanAvatar,
    rules: cleanRules,
    ...(cleanPinnedIds.length > 0 ? { pinned_post_ids: cleanPinnedIds } : {}),
  };
  return `${COMMUNITY_META_PREFIX}${JSON.stringify(nextMeta)}`;
}
