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

export function extractCommunityMemberIds(rawLatestPostPreview) {
  const { isMeta, meta } = extractCommunityMeta(rawLatestPostPreview);
  if (!isMeta || !Array.isArray(meta?.member_ids)) return [];
  return Array.from(
    new Set(
      meta.member_ids
        .map((id) => String(id || "").trim())
        .filter(Boolean)
    )
  );
}

export function reconcileCommunityMemberIds(
  community,
  { membershipRows = null, callerId = null, callerIsMember = null } = {}
) {
  const prevMetaIds = extractCommunityMemberIds(community?.latest_post_preview);
  const authIds = Array.isArray(community?.authorized_admin_ids)
    ? community.authorized_admin_ids.map((id) => String(id || "").trim()).filter(Boolean)
    : [];
  const adminId = community?.admin_id ? String(community.admin_id).trim() : "";

  let nextSet;
  if (Array.isArray(membershipRows)) {
    nextSet = new Set(
      membershipRows.map((r) => String(r?.user_id || "").trim()).filter(Boolean)
    );
  } else {
    nextSet = new Set(prevMetaIds);
  }

  if (adminId) nextSet.add(adminId);
  for (const aid of authIds) nextSet.add(aid);

  if (callerId) {
    const cleanCaller = String(callerId).trim();
    if (callerIsMember === true) {
      nextSet.add(cleanCaller);
    } else if (callerIsMember === false && cleanCaller !== adminId) {
      nextSet.delete(cleanCaller);
    }
  }

  const memberIds = Array.from(nextSet);
  const changed =
    memberIds.length !== prevMetaIds.length ||
    memberIds.some((id, idx) => prevMetaIds[idx] !== id);

  return {
    memberIds,
    memberCount: memberIds.length,
    changed,
  };
}

export function hydrateCommunityRow(row) {
  if (!row || typeof row !== "object") return row;
  const minAdminCount = row.admin_id ? 1 : 0;
  const rawCount = Number(row.member_count || 0);
  const { isMeta, meta } = extractCommunityMeta(row.latest_post_preview);
  if (!isMeta || !meta) {
    return {
      ...row,
      pinned_post_ids: Array.isArray(row.pinned_post_ids) ? row.pinned_post_ids : [],
      member_count: Math.max(rawCount, minAdminCount),
    };
  }

  const metaMemberCount = Array.isArray(meta.member_ids) ? meta.member_ids.length : 0;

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
    member_count: Math.max(rawCount, metaMemberCount, minAdminCount),
    latest_post_preview:
      typeof meta.pinned_topic === "string" && meta.pinned_topic.trim()
        ? meta.pinned_topic
        : null,
  };
}

export function encodeFallbackLatestPostPreview(
  existingLatestPostPreview,
  {
    avatarUrl = null,
    rules = null,
    pinnedPostIds = undefined,
    memberIds = undefined,
  } = {}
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

  const cleanMemberIds = Array.isArray(memberIds)
    ? Array.from(
        new Set(memberIds.map((id) => String(id || "").trim()).filter(Boolean))
      )
    : isMeta && Array.isArray(meta?.member_ids)
    ? meta.member_ids
    : [];

  if (
    !cleanAvatar &&
    !cleanRules &&
    cleanPinnedIds.length === 0 &&
    cleanMemberIds.length === 0
  ) {
    return pinnedTopic || null;
  }

  const nextMeta = {
    ...(pinnedTopic ? { pinned_topic: pinnedTopic } : {}),
    avatar_url: cleanAvatar,
    rules: cleanRules,
    ...(cleanPinnedIds.length > 0 ? { pinned_post_ids: cleanPinnedIds } : {}),
    ...(cleanMemberIds.length > 0 ? { member_ids: cleanMemberIds } : {}),
  };
  return `${COMMUNITY_META_PREFIX}${JSON.stringify(nextMeta)}`;
}
