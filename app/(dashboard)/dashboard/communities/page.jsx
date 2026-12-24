"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  createCommunityListing,
  fetchUserCommunities,
  fetchUserFollowing,
  toggleCommunityMembership,
  toggleFollowUser,
  validateCommunityImageFile,
} from "@/lib/data/socialClient";
import {
  COMMUNITY_EDIT_CATEGORIES,
  SUGGESTED_COMMUNITY_RULES,
} from "@/lib/utils/communityMeta";
import { initials } from "@/lib/utils/format";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  PlusIcon,
  UsersIcon,
  VerifiedBadgeIcon,
} from "@/components/ui/Icons";

const COMMUNITY_CATEGORIES = COMMUNITY_EDIT_CATEGORIES;

export default function DashboardCommunitiesPage() {
  const router = useRouter();
  const { user, profile, showToast } = useAuthGate();
  const [communities, setCommunities] = useState([]);
  const [following, setFollowing] = useState([]);
  const [loading, setLoading] = useState(true);
  const [previewPhoto, setPreviewPhoto] = useState(null);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [cName, setCName] = useState("");
  const [cCategory, setCCategory] = useState("Technology");
  const [cCustomCategory, setCCustomCategory] = useState("");
  const [cLocation, setCLocation] = useState("MOUAU, Umudike");
  const [cDescription, setCDescription] = useState("");
  const [cRules, setCRules] = useState("");
  const [cAvatarFile, setCAvatarFile] = useState(null);
  const [cAvatarPreview, setCAvatarPreview] = useState("");
  const [cImageFile, setCImageFile] = useState(null);
  const [cImagePreview, setCImagePreview] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get("create") === "1") {
        setShowCreateForm(true);
      }
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    if (!user?.id) return;
    Promise.all([
      fetchUserCommunities(user.id),
      fetchUserFollowing(user.id),
    ]).then(([comms, follows]) => {
      if (!mounted) return;
      setCommunities(comms);
      setFollowing(follows);
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const handleLeave = async (item) => {
    if (!user?.id) return;
    const { isMember, error } = await toggleCommunityMembership(
      user.id,
      item.community_slug,
      item.community_name
    );
    if (error) {
      showToast(error);
      return;
    }
    if (!isMember) {
      setCommunities((prev) =>
        prev.filter((c) => c.community_slug !== item.community_slug)
      );
      showToast(`Left ${item.community_name}.`);
    }
  };

  const handleUnfollow = async (item) => {
    if (!user?.id) return;
    const { isFollowing, error } = await toggleFollowUser(
      user.id,
      item.target_username,
      item.target_name
    );
    if (error) {
      showToast(error);
      return;
    }
    if (!isFollowing) {
      setFollowing((prev) =>
        prev.filter((f) => f.target_username !== item.target_username)
      );
      showToast(`Unfollowed ${item.target_name || `@${item.target_username}`}.`);
    }
  };

  const handleSelectAvatar = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = validateCommunityImageFile(file, "avatar");
    if (!check.ok) {
      showToast(check.error);
      e.target.value = "";
      return;
    }
    if (cAvatarPreview) URL.revokeObjectURL(cAvatarPreview);
    setCAvatarFile(file);
    setCAvatarPreview(URL.createObjectURL(file));
  };

  const handleSelectImage = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = validateCommunityImageFile(file, "cover");
    if (!check.ok) {
      showToast(check.error);
      e.target.value = "";
      return;
    }
    if (cImagePreview) URL.revokeObjectURL(cImagePreview);
    setCImageFile(file);
    setCImagePreview(URL.createObjectURL(file));
  };

  const handleCreateCommunity = async (e) => {
    e.preventDefault();
    if (!user?.id) return;
    const resolvedCategory =
      cCategory === "Other" ? cCustomCategory.trim() || "General" : cCategory;
    setCreating(true);
    const { community, error } = await createCommunityListing({
      userId: user.id,
      adminName:
        profile?.full_name ||
        user.user_metadata?.full_name ||
        user.email?.split("@")[0] ||
        "MOUAU Member",
      name: cName,
      category: resolvedCategory,
      campusLocation: cLocation,
      description: cDescription,
      rules: cRules,
      imageFile: cImageFile,
      avatarFile: cAvatarFile,
    });
    setCreating(false);
    if (error || !community) {
      showToast(error || "Could not create community.");
      return;
    }
    showToast(`Community "${community.name}" published!`);
    setCommunities((prev) => [
      {
        id: community.id || `new-${Date.now()}`,
        community_slug: community.slug,
        community_name: community.name,
        avatar_url: community.avatar_url || null,
        image_url: community.image_url || null,
        category: community.category || null,
        created_at: new Date().toISOString(),
      },
      ...prev,
    ]);
    setCName("");
    setCDescription("");
    setCRules("");
    setCCustomCategory("");
    if (cAvatarPreview) URL.revokeObjectURL(cAvatarPreview);
    setCAvatarFile(null);
    setCAvatarPreview("");
    if (cImagePreview) URL.revokeObjectURL(cImagePreview);
    setCImageFile(null);
    setCImagePreview("");
    setShowCreateForm(false);
    router.push(`/communities/${community.slug}?from=my-communities`);
  };

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <Link
          href="/communities"
          aria-label="Back to Communities"
          className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-white/[0.12] bg-forest-900/90 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-brand-500/40 hover:text-white"
        >
          <ArrowLeftIcon className="h-4 w-4 shrink-0" />
          <span>Back to Communities</span>
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
            Social & Groups
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
            My Communities & Network
          </h1>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="btn-primary"
          >
            <PlusIcon className="h-4 w-4" />
            <span>
              {showCreateForm ? "Close Form" : "Create Your Own Community"}
            </span>
          </button>
        </div>
      </div>

      {showCreateForm && (
        <form
          onSubmit={handleCreateCommunity}
          className="surface-panel space-y-4 p-6"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Create & Publish a New Community
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Give your community a name, category, location, description, and optional cover image.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Community Name *
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={cName}
                onChange={(e) => setCName(e.target.value)}
                placeholder="e.g. MOUAU AI & Robotics Club"
                className="input-field"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Category *
              </label>
              <select
                value={cCategory}
                onChange={(e) => setCCategory(e.target.value)}
                className="input-field"
              >
                {COMMUNITY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {cCategory === "Other" && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Custom Category *
              </label>
              <input
                type="text"
                required
                value={cCustomCategory}
                onChange={(e) => setCCustomCategory(e.target.value)}
                placeholder="Type your community category..."
                className="input-field"
              />
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Location
            </label>
            <input
              type="text"
              value={cLocation}
              onChange={(e) => setCLocation(e.target.value)}
              placeholder="e.g. MOUAU, Umudike"
              className="input-field"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Description *
            </label>
            <textarea
              required
              minLength={10}
              rows={3}
              value={cDescription}
              onChange={(e) => setCDescription(e.target.value)}
              placeholder="What is this community about, and who should join?"
              className="input-field min-h-[90px]"
            />
          </div>

          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-medium text-slate-300">
                Community Rules (Optional)
              </label>
              <button
                type="button"
                onClick={() => {
                  const starter = SUGGESTED_COMMUNITY_RULES.map(
                    (r, i) => `${i + 1}. ${r}`
                  ).join("\n");
                  setCRules((prev) =>
                    prev.trim() ? `${prev.trim()}\n${starter}` : starter
                  );
                }}
                className="rounded-lg border border-brand-500/30 bg-brand-600/10 px-2.5 py-1 text-[11px] font-semibold text-brand-300 transition hover:bg-brand-600/20"
              >
                + Use Suggested Campus Rules
              </button>
            </div>
            <textarea
              rows={3}
              maxLength={1500}
              value={cRules}
              onChange={(e) => setCRules(e.target.value)}
              placeholder={"Optional — list rules on separate lines, e.g.\n1. Be respectful to all members."}
              className="input-field min-h-[84px]"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Community Profile Picture (Optional · max 3MB)
              </label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleSelectAvatar}
                className="block w-full text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-500/20 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-brand-300 hover:file:bg-brand-500/30"
              />
              {cAvatarPreview && (
                <div className="mt-2 flex items-center gap-3">
                  <img
                    src={cAvatarPreview}
                    alt="Profile picture preview"
                    className="h-14 w-14 rounded-2xl border border-white/10 object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      URL.revokeObjectURL(cAvatarPreview);
                      setCAvatarFile(null);
                      setCAvatarPreview("");
                    }}
                    className="text-xs font-medium text-rose-400 hover:underline"
                  >
                    Remove picture
                  </button>
                </div>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Community Cover Photo (Optional · max 5MB)
              </label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleSelectImage}
                className="block w-full text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-500/20 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-brand-300 hover:file:bg-brand-500/30"
              />
              {cImagePreview && (
                <div className="mt-2 flex items-center gap-3">
                  <img
                    src={cImagePreview}
                    alt="Cover preview"
                    className="h-20 w-32 rounded-xl border border-white/10 object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      URL.revokeObjectURL(cImagePreview);
                      setCImageFile(null);
                      setCImagePreview("");
                    }}
                    className="text-xs font-medium text-rose-400 hover:underline"
                  >
                    Remove image
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="btn-primary disabled:opacity-60"
            >
              {creating ? "Publishing…" : "Publish Community"}
            </button>
          </div>
        </form>
      )}

      {/* Joined Communities */}
      <section className="surface-panel p-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">
            Joined Communities{loading ? "" : ` (${communities.length})`}
          </h2>
        </div>

        {loading ? (
          <div className="mt-4 space-y-2.5">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-16 animate-pulse rounded-xl border border-white/[0.06] bg-white/[0.04]"
              />
            ))}
          </div>
        ) : communities.length === 0 ? (
          <div className="mt-4 rounded-xl border border-white/[0.06] bg-forest-950/60 p-6 text-center text-xs text-slate-400">
            <p>You haven&apos;t joined any communities yet.</p>
            <Link href="/communities" className="btn-primary mt-3 inline-flex">
              Browse Communities
            </Link>
          </div>
        ) : (
          <div className="mt-4 space-y-2.5">
            {communities.map((c) => {
              const avatarSrc = c.avatar_url || c.image_url || "";
              const communityHref = `/communities/${c.community_slug}?from=my-communities`;
              return (
                <div
                  key={c.id}
                  onClick={() => router.push(communityHref)}
                  role="link"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      router.push(communityHref);
                    }
                  }}
                  className="group flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-forest-950/60 p-4 transition hover:border-brand-500/40"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    {avatarSrc ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPreviewPhoto({
                            url: avatarSrc,
                            label: c.community_name,
                          });
                        }}
                        aria-label={`View ${c.community_name} profile picture`}
                        className="shrink-0 cursor-zoom-in rounded-xl"
                      >
                        <img
                          src={avatarSrc}
                          alt={c.community_name}
                          className="h-11 w-11 rounded-xl border border-white/[0.12] object-cover transition hover:opacity-90"
                        />
                      </button>
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-brand-500/30 bg-brand-600/20 text-xs font-bold text-brand-300">
                        {initials(c.community_name)}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <Link
                        href={communityHref}
                        onClick={(e) => e.stopPropagation()}
                        className="block truncate text-sm font-semibold text-white transition group-hover:text-brand-300"
                      >
                        {c.community_name}
                      </Link>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        Joined{" "}
                        {new Date(c.created_at).toLocaleDateString("en-NG", {
                          dateStyle: "medium",
                        })}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleLeave(c);
                    }}
                    className="shrink-0 text-xs font-medium text-slate-500 transition hover:text-rose-400"
                  >
                    Leave
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* People You Follow */}
      <section className="surface-panel min-w-0 overflow-hidden p-4 sm:p-6">
        <h2 className="text-sm font-semibold text-white">
          People You Follow{loading ? "" : ` (${following.length})`}
        </h2>

        {loading ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="h-16 animate-pulse rounded-xl border border-white/[0.06] bg-white/[0.04]"
              />
            ))}
          </div>
        ) : following.length === 0 ? (
          <div className="mt-4 rounded-xl border border-white/[0.06] bg-forest-950/60 p-6 text-center text-xs text-slate-400">
            <UsersIcon className="mx-auto h-5 w-5 text-slate-500" />
            <p className="mt-2">
              You aren&apos;t following anyone yet. Explore MOUAU students,
              graduates, and Umudike residents in the People directory.
            </p>
            <Link href="/people" className="btn-secondary mt-3 inline-flex">
              <span>Explore People</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2">
            {following.map((f) => (
              <div
                key={f.id}
                className="flex min-w-0 flex-wrap items-center justify-between gap-2.5 rounded-xl border border-white/[0.08] bg-forest-950/60 p-3.5 sm:p-4"
              >
                <div className="min-w-0 flex-1 basis-[140px]">
                  <Link
                    href={`/people/${f.target_username}`}
                    className="inline-flex max-w-full items-center gap-1.5 text-sm font-semibold text-white transition hover:text-brand-300"
                  >
                    <span className="truncate">{f.target_name || `@${f.target_username}`}</span>
                    {f.is_verified && (
                      <VerifiedBadgeIcon
                        className="h-4 w-4 shrink-0"
                        title="Verified Member"
                      />
                    )}
                  </Link>
                  <p className="truncate text-xs text-brand-400">
                    @{f.target_username}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Link
                    href={`/dashboard/messages?to=${encodeURIComponent(
                      f.target_username
                    )}&name=${encodeURIComponent(f.target_name || "")}`}
                    className="btn-secondary px-2.5 py-1.5 text-xs"
                  >
                    Message
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleUnfollow(f)}
                    className="text-[11px] font-medium text-slate-500 transition hover:text-rose-400"
                  >
                    Unfollow
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {previewPhoto && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setPreviewPhoto(null)}
          role="dialog"
          aria-modal="true"
          aria-label={previewPhoto.label}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90dvh] max-w-2xl overflow-hidden rounded-2xl border border-white/15 bg-black shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setPreviewPhoto(null)}
              aria-label="Close community picture"
              className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-sm font-bold text-white transition hover:bg-black"
            >
              ✕
            </button>
            <img
              src={previewPhoto.url}
              alt={previewPhoto.label}
              className="max-h-[85dvh] w-auto max-w-full object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
