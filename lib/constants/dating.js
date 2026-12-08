// Dating section configuration (shared by the browser and the server).
// Change the price here, in ONE place.
export const DATING_FEE_NGN = 500;
export const DATING_FEE_KOBO = DATING_FEE_NGN * 100;
export const DATING_ACCESS_DAYS = 30;
export const FREE_DAILY_LIKES = 5;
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
