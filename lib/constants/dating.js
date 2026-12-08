// Dating section configuration (shared by the browser and the server).
// Change the price here, in ONE place.
export const DATING_FEE_NGN = 500;
export const DATING_FEE_KOBO = DATING_FEE_NGN * 100;
export const DATING_ACCESS_DAYS = 30;
export const FREE_DAILY_LIKES = 5;
export const FREE_MAP_PROFILE_VIEWS = 3;
export const MAX_DATING_PHOTOS = 6;

export const DATING_GENDERS = ["Man", "Woman", "Non-binary"];
export const DATING_INTERESTED_IN = ["Men", "Women", "Everyone"];

export const DATING_LOOKING_FOR = [
  "Long-term relationship",
  "Serious dating",
  "Marriage-minded",
  "Friendship & connection",
  "Casual & campus vibes",
  "Still figuring it out",
];

export const DATING_LOVE_LANGUAGES = [
  "Quality time",
  "Words of affirmation",
  "Physical touch",
  "Acts of service",
  "Thoughtful gifts",
];

export const DATING_INTEREST_TAGS = [
  "Music",
  "Movies",
  "Football",
  "Gaming",
  "Reading",
  "Fitness",
  "Cooking",
  "Travel",
  "Photography",
  "Tech",
  "Faith",
  "Fashion",
  "Art",
  "Dancing",
  "Entrepreneurship",
  "Foodie",
  "Podcasts",
  "Volunteering",
];

export const DATING_REPORT_REASONS = [
  "Fake profile or catfishing",
  "Harassment or abuse",
  "Inappropriate photos",
  "Scam or asking for money",
  "Under 18",
  "Other",
];

/**
 * Returns deduplicated ordered photo URLs for a dating profile.
 */
export function getDatingPhotos(profile) {
  if (!profile) return [];
  const raw = [profile.photo_url, ...(Array.isArray(profile.photos) ? profile.photos : [])];
  const seen = new Set();
  const out = [];
  for (const url of raw) {
    if (typeof url === "string" && url.trim() && !seen.has(url)) {
      seen.add(url);
      out.push(url);
    }
  }
  return out;
}

/**
 * Returns ordered media slides ({ type: "image" | "video", url }) for profile carousels.
 */
export function getDatingMedia(profile) {
  const photos = getDatingPhotos(profile).map((url) => ({ type: "image", url }));
  if (typeof profile?.video_url === "string" && profile.video_url.trim()) {
    photos.push({ type: "video", url: profile.video_url.trim() });
  }
  return photos;
}

/**
 * Formats last_active_at or updated_at into a subtle presence label.
 */
export function getActiveLabel(iso) {
  if (!iso) return null;
  const diffMin = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (Number.isNaN(diffMin) || diffMin < 0) return null;
  if (diffMin <= 15) return "Active now";
  if (diffMin <= 60 * 24) return "Active today";
  if (diffMin <= 60 * 24 * 7) return "Active this week";
  return null;
}

/**
 * Computes shared interests and matching intentions between current user and candidate.
 */
export function getCompatibilitySummary(me, other) {
  if (!me || !other) return { sharedInterests: [], sameArea: false, sameGoal: false };
  const myInterests = new Set(
    Array.isArray(me.interests) ? me.interests.map((x) => x.toLowerCase()) : []
  );
  const sharedInterests = (Array.isArray(other.interests) ? other.interests : []).filter(
    (tag) => myInterests.has(tag.toLowerCase())
  );
  const myLoc = (me.location || "").trim().toLowerCase();
  const otherLoc = (other.location || "").trim().toLowerCase();
  const sameArea = Boolean(myLoc && otherLoc && myLoc === otherLoc);
  const sameGoal = Boolean(
    me.looking_for &&
      other.looking_for &&
      me.looking_for.toLowerCase() === other.looking_for.toLowerCase()
  );
  return { sharedInterests, sameArea, sameGoal };
}

/**
 * Computes profile completeness percentage & actionable tips for the user's own profile.
 */
export function getDatingProfileCompletion(profile) {
  if (!profile) return { score: 0, missing: [] };
  const checks = [
    { done: getDatingPhotos(profile).length >= 3, label: "Add 3+ photos" },
    { done: Boolean(profile.video_url), label: "Add an intro video" },
    { done: Boolean(profile.looking_for), label: "Set relationship intent" },
    { done: Boolean(profile.bio && profile.bio.trim().length >= 15), label: "Write your bio" },
    { done: Boolean(profile.what_i_love), label: "Share what you love" },
    { done: Boolean(profile.love_language), label: "Pick love language" },
    { done: Array.isArray(profile.interests) && profile.interests.length >= 3, label: "Choose 3+ interests" },
  ];
  const doneCount = checks.filter((c) => c.done).length;
  return {
    score: Math.round((doneCount / checks.length) * 100),
    missing: checks.filter((c) => !c.done).map((c) => c.label),
  };
}
