"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useAuthGate } from "@/components/auth/AuthGateProvider";
import {
  fetchCommunityManagementState,
  setCommunityAdminEditPermission,
  updateCommunityIdentity,
  uploadCommunityImage,
  validateCommunityImageFile,
} from "@/lib/data/socialClient";
import {
  COMMUNITY_EDIT_CATEGORIES,
  SUGGESTED_COMMUNITY_RULES,
} from "@/lib/utils/communityMeta";
import { INPUT_CLASS, initials } from "@/lib/utils/format";
import {
  AlertIcon,
  CloseIcon,
  PenLineIcon,
  ShieldIcon,
  UploadIcon,
  UsersIcon,
} from "@/components/ui/Icons";

export function CommunitySettingsModal({
  open,
  onClose,
  community,
  permissions,
  initialMembers = [],
  supportsExtendedFields = true,
  onUpdated,
  onMembersRefresh,
}) {
  const router = useRouter();
  const { user, showToast } = useAuthGate();

  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState("edit");

  const [name, setName] = useState(community?.name || "");
  const [category, setCategory] = useState("Technology");
  const [customCategory, setCustomCategory] = useState("");
  const [description, setDescription] = useState(community?.description || "");
  const [rules, setRules] = useState(community?.rules || "");

  const [avatarUrl, setAvatarUrl] = useState(community?.avatar_url || "");
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState("");

  const [coverUrl, setCoverUrl] = useState(community?.image_url || "");
  const [coverFile, setCoverFile] = useState(null);
  const [coverPreview, setCoverPreview] = useState("");

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [members, setMembers] = useState(initialMembers);
  const [usernameInput, setUsernameInput] = useState("");
  const [updatingAdminId, setUpdatingAdminId] = useState("");
  const [permError, setPermError] = useState("");

  const avatarInputRef = useRef(null);
  const coverInputRef = useRef(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    setName(community?.name || "");
    const existingCat = String(community?.category || "").trim();
    const isPresetCat = COMMUNITY_EDIT_CATEGORIES.some(
      (c) => c !== "Other" && c.toLowerCase() === existingCat.toLowerCase()
    );
    if (isPresetCat) {
      const matched = COMMUNITY_EDIT_CATEGORIES.find(
        (c) => c !== "Other" && c.toLowerCase() === existingCat.toLowerCase()
      );
      setCategory(matched || "Technology");
      setCustomCategory("");
    } else if (existingCat) {
      setCategory("Other");
      setCustomCategory(existingCat);
    } else {
      setCategory("Technology");
      setCustomCategory("");
    }
    setDescription(community?.description || "");
    setRules(community?.rules || "");
    setAvatarUrl(community?.avatar_url || "");
    setCoverUrl(community?.image_url || "");
    setAvatarFile(null);
    setCoverFile(null);
    setFormError("");
    setPermError("");
    setActiveTab("edit");
    setMembers(initialMembers);

    return () => {
      setAvatarPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return "";
      });
      setCoverPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return "";
      });
    };
  }, [open, community, initialMembers]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  if (!open || !mounted || !community) return null;

  const displayedAvatar = avatarPreview || avatarUrl || "";
  const displayedCover = coverPreview || coverUrl || "";

  const handleSelectAvatar = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const check = validateCommunityImageFile(file, "avatar");
    if (!check.ok) {
      setFormError(check.error);
      return;
    }
    setFormError("");
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const handleRemoveAvatar = () => {
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    setAvatarPreview("");
    setAvatarFile(null);
    setAvatarUrl("");
  };

  const handleSelectCover = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const check = validateCommunityImageFile(file, "cover");
    if (!check.ok) {
      setFormError(check.error);
      return;
    }
    setFormError("");
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
  };

  const handleRemoveCover = () => {
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCoverPreview("");
    setCoverFile(null);
    setCoverUrl("");
  };

  const handleSaveIdentity = async (e) => {
    e.preventDefault();
    if (!user?.id) return;
    setFormError("");

    const cleanName = name.trim();
    const resolvedCategory =
      category === "Other" ? customCategory.trim() || "General" : category;
    const cleanDescription = description.trim();
    const cleanRules = rules.trim();
    if (cleanName.length < 3 || cleanName.length > 100) {
      setFormError("Community name must be between 3 and 100 characters.");
      return;
    }
    if (resolvedCategory.length < 2 || resolvedCategory.length > 60) {
      setFormError("Please enter a valid community category (2–60 characters).");
      return;
    }
    if (cleanDescription.length < 10 || cleanDescription.length > 1200) {
      setFormError("Description must be between 10 and 1,200 characters.");
      return;
    }
    if (cleanRules.length > 1500) {
      setFormError("Community rules must be 1,500 characters or fewer.");
      return;
    }

    setSaving(true);

    let finalAvatarUrl = avatarUrl ? avatarUrl : null;
    let finalCoverUrl = coverUrl ? coverUrl : null;

    if (avatarFile) {
      const { url, error: uploadErr } = await uploadCommunityImage(
        user.id,
        avatarFile,
        "avatar"
      );
      if (uploadErr || !url) {
        setSaving(false);
        setFormError(uploadErr || "Could not upload community profile picture.");
        return;
      }
      finalAvatarUrl = url;
    }

    if (coverFile) {
      const { url, error: uploadErr } = await uploadCommunityImage(
        user.id,
        coverFile,
        "cover"
      );
      if (uploadErr || !url) {
        setSaving(false);
        setFormError(uploadErr || "Could not upload community cover photo.");
        return;
      }
      finalCoverUrl = url;
    }

    const { community: updated, schemaWarning, error } =
      await updateCommunityIdentity({
        slug: community.slug,
        name: cleanName,
        category: resolvedCategory,
        description: cleanDescription,
        rules: cleanRules,
        avatarUrl: finalAvatarUrl,
        coverUrl: finalCoverUrl,
      });

    setSaving(false);
    if (error || !updated) {
      setFormError(error || "Could not save community changes.");
      return;
    }

    if (schemaWarning) {
      showToast(schemaWarning);
    } else {
      showToast("Community details updated!");
    }

    if (typeof onUpdated === "function") {
      onUpdated(updated);
    }
    router.refresh();
    onClose();
  };

  const refreshMembers = async () => {
    const state = await fetchCommunityManagementState(community.slug);
    if (Array.isArray(state?.members)) {
      setMembers(state.members);
    }
    if (typeof onMembersRefresh === "function") {
      onMembersRefresh(state);
    }
  };

  const handleToggleMemberPermission = async (member, authorize) => {
    setPermError("");
    setUpdatingAdminId(member.userId);
    const { ok, error } = await setCommunityAdminEditPermission({
      slug: community.slug,
      targetUserId: member.userId,
      authorized: authorize,
    });
    setUpdatingAdminId("");
    if (!ok) {
      setPermError(error || "Could not update permission.");
      return;
    }
    showToast(
      authorize
        ? `${member.fullName} is now authorised to edit community details.`
        : `Revoked edit access from ${member.fullName}.`
    );
    await refreshMembers();
  };

  const handleAuthorizeByUsername = async (e) => {
    e.preventDefault();
    const clean = usernameInput.trim().replace(/^@+/, "");
    if (!clean) return;
    setPermError("");
    setUpdatingAdminId("username-lookup");
    const { ok, error } = await setCommunityAdminEditPermission({
      slug: community.slug,
      targetUsername: clean,
      authorized: true,
    });
    setUpdatingAdminId("");
    if (!ok) {
      setPermError(error || "Could not authorise this user.");
      return;
    }
    setUsernameInput("");
    showToast(`@${clean} is now authorised to edit this community.`);
    await refreshMembers();
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="community-settings-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="surface-panel flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-white/[0.12] shadow-2xl sm:rounded-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-400">
                Community Settings
              </p>
              <span className="rounded-full border border-brand-500/30 bg-brand-600/15 px-2 py-0.5 text-[10px] font-semibold text-brand-300">
                {permissions?.isOwner
                  ? "Community Owner"
                  : "Authorised Community Admin"}
              </span>
            </div>
            <h2
              id="community-settings-title"
              className="mt-0.5 truncate text-base font-bold text-white sm:text-lg"
            >
              {community.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Community Settings"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/[0.07] hover:text-white"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex gap-2 border-b border-white/[0.08] px-5 py-2.5 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveTab("edit")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              activeTab === "edit"
                ? "bg-brand-600 text-white"
                : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
            }`}
          >
            <PenLineIcon className="h-3.5 w-3.5" />
            <span>Edit Community</span>
          </button>

          {permissions?.canManageAdmins && (
            <button
              type="button"
              onClick={() => setActiveTab("permissions")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === "permissions"
                  ? "bg-brand-600 text-white"
                  : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
              }`}
            >
              <ShieldIcon className="h-3.5 w-3.5" />
              <span>Admin Permissions</span>
            </button>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto px-5 py-5 sm:px-6">
          {activeTab === "edit" ? (
            <form onSubmit={handleSaveIdentity} className="space-y-5">
              {/* Cover Photo */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-white">
                    Community Cover Photo
                  </label>
                  <span className="text-[11px] text-slate-400">
                    JPG, PNG, WebP · max 5 MB
                  </span>
                </div>

                <div className="overflow-hidden rounded-xl border border-white/[0.12] bg-forest-950/60">
                  {displayedCover ? (
                    <img
                      src={displayedCover}
                      alt={`${community.name} cover preview`}
                      className="h-36 w-full object-cover sm:h-44"
                    />
                  ) : (
                    <div className="flex h-28 items-center justify-center text-xs text-slate-400">
                      No cover photo uploaded yet
                    </div>
                  )}
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <input
                    ref={coverInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleSelectCover}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => coverInputRef.current?.click()}
                    className="btn-secondary px-3 py-1.5 text-xs"
                  >
                    <UploadIcon className="h-3.5 w-3.5" />
                    <span>{displayedCover ? "Replace Cover Photo" : "Upload Cover Photo"}</span>
                  </button>
                  {displayedCover && (
                    <button
                      type="button"
                      onClick={handleRemoveCover}
                      className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-400 transition hover:bg-rose-500/10"
                    >
                      Remove Cover
                    </button>
                  )}
                </div>
              </div>

              {/* Profile Picture */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-white">
                    Community Profile Picture
                  </label>
                  <span className="text-[11px] text-slate-400">
                    JPG, PNG, WebP · max 3 MB
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  {displayedAvatar ? (
                    <img
                      src={displayedAvatar}
                      alt={`${community.name} profile picture preview`}
                      className="h-16 w-16 shrink-0 rounded-2xl border border-white/[0.14] object-cover"
                    />
                  ) : (
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-brand-500/30 bg-brand-600/20 text-lg font-bold text-brand-300">
                      {initials(name || community.name)}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleSelectAvatar}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      className="btn-secondary px-3 py-1.5 text-xs"
                    >
                      <UploadIcon className="h-3.5 w-3.5" />
                      <span>
                        {displayedAvatar ? "Replace Profile Picture" : "Upload Profile Picture"}
                      </span>
                    </button>
                    {displayedAvatar && (
                      <button
                        type="button"
                        onClick={handleRemoveAvatar}
                        className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-400 transition hover:bg-rose-500/10"
                      >
                        Remove Picture
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Community Name & Category */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-community-name"
                    className="mb-1.5 block text-xs font-semibold text-white"
                  >
                    Community Name *
                  </label>
                  <input
                    id="edit-community-name"
                    type="text"
                    required
                    minLength={3}
                    maxLength={100}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter community name"
                    className={INPUT_CLASS}
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-community-category"
                    className="mb-1.5 block text-xs font-semibold text-white"
                  >
                    Category *
                  </label>
                  <select
                    id="edit-community-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    {COMMUNITY_EDIT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {category === "Other" && (
                <div>
                  <label
                    htmlFor="edit-community-custom-category"
                    className="mb-1.5 block text-xs font-semibold text-white"
                  >
                    Custom Category *
                  </label>
                  <input
                    id="edit-community-custom-category"
                    type="text"
                    required
                    maxLength={60}
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    placeholder="Type your community category…"
                    className={INPUT_CLASS}
                  />
                </div>
              )}

              {/* Community Description */}
              <div>
                <label
                  htmlFor="edit-community-description"
                  className="mb-1.5 block text-xs font-semibold text-white"
                >
                  Community Description *
                </label>
                <textarea
                  id="edit-community-description"
                  required
                  minLength={10}
                  maxLength={1200}
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe your community, topics, and guidelines…"
                  className={INPUT_CLASS}
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Existing members, posts, comments, and your community link remain unchanged.
                </p>
              </div>

              {/* Suggested Community Rules (Optional) */}
              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="edit-community-rules"
                    className="text-xs font-semibold text-white"
                  >
                    Community Rules (Optional)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const starter = SUGGESTED_COMMUNITY_RULES.map(
                        (r, i) => `${i + 1}. ${r}`
                      ).join("\n");
                      setRules((prev) =>
                        prev.trim() ? `${prev.trim()}\n${starter}` : starter
                      );
                    }}
                    className="rounded-lg border border-brand-500/30 bg-brand-600/10 px-2.5 py-1 text-[11px] font-semibold text-brand-400 transition hover:bg-brand-600/20"
                  >
                    + Use Suggested Campus Rules
                  </button>
                </div>
                <textarea
                  id="edit-community-rules"
                  rows={4}
                  maxLength={1500}
                  value={rules}
                  onChange={(e) => setRules(e.target.value)}
                  placeholder={"Optional — list rules on separate lines, e.g.\n1. Be respectful to all members.\n2. Stay on topic and avoid spam."}
                  className={INPUT_CLASS}
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Optional. Put each rule on a new line; leave empty if you don&apos;t need rules.
                </p>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
                >
                  <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-white/[0.08] pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={saving}
                  className="btn-secondary px-4 py-2 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-primary px-5 py-2 text-xs disabled:opacity-60"
                >
                  {saving ? "Saving Changes…" : "Save Changes"}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-5">
              <div className="rounded-xl border border-white/[0.08] bg-forest-950/60 p-4 text-xs leading-relaxed text-slate-300">
                <p className="font-semibold text-white">Role Permissions</p>
                <ul className="mt-2 space-y-1 text-slate-300">
                  <li>
                    • <strong className="text-white">Owner:</strong> Full access to edit all details and authorise admins.
                  </li>
                  <li>
                    • <strong className="text-white">Authorised Community Admin:</strong> Can edit community name, description, and photos only when authorised below.
                  </li>
                  <li>
                    • <strong className="text-white">Moderators & Ordinary Members:</strong> Cannot change community identity.
                  </li>
                </ul>
              </div>

              {!supportsExtendedFields && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
                  Apply migration <code>068_community_edit_and_permissions.sql</code> in Supabase SQL Editor to enable owner-authorised community admin delegation.
                </div>
              )}

              <form onSubmit={handleAuthorizeByUsername} className="space-y-2">
                <label
                  htmlFor="auth-admin-username"
                  className="block text-xs font-semibold text-white"
                >
                  Authorise a Joined Member as Editing Admin
                </label>
                <div className="flex gap-2">
                  <input
                    id="auth-admin-username"
                    type="text"
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder="Enter @username of a community member"
                    className={INPUT_CLASS}
                  />
                  <button
                    type="submit"
                    disabled={
                      !supportsExtendedFields ||
                      updatingAdminId === "username-lookup" ||
                      !usernameInput.trim()
                    }
                    className="btn-primary shrink-0 px-4 text-xs disabled:opacity-60"
                  >
                    {updatingAdminId === "username-lookup" ? "Saving…" : "Authorise"}
                  </button>
                </div>
              </form>

              {permError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
                >
                  <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{permError}</span>
                </div>
              )}

              <div>
                <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-white">
                  <UsersIcon className="h-3.5 w-3.5 text-brand-400" />
                  <span>Community Members ({members.length})</span>
                </h3>

                {members.length === 0 ? (
                  <p className="rounded-xl border border-white/[0.08] bg-forest-950/60 p-4 text-xs text-slate-400">
                    No other members have joined yet. Once members join, you can authorise trusted admins here.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {members.map((m) => (
                      <div
                        key={m.userId}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-forest-950/60 p-3"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          {m.avatarUrl ? (
                            <img
                              src={m.avatarUrl}
                              alt={m.fullName}
                              className="h-8 w-8 shrink-0 rounded-lg object-cover"
                            />
                          ) : (
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-600/20 text-[11px] font-bold text-brand-300">
                              {initials(m.fullName)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-white">
                              {m.fullName}
                            </p>
                            <p className="truncate text-[11px] text-slate-400">
                              {m.username ? `@${m.username} · ` : ""}
                              {m.isAuthorizedAdmin
                                ? "Authorised Admin"
                                : m.role === "moderator"
                                ? "Moderator"
                                : "Member"}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={
                            !supportsExtendedFields || updatingAdminId === m.userId
                          }
                          onClick={() =>
                            handleToggleMemberPermission(m, !m.isAuthorizedAdmin)
                          }
                          className={
                            m.isAuthorizedAdmin
                              ? "rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
                              : "btn-secondary px-3 py-1.5 text-xs disabled:opacity-50"
                          }
                        >
                          {updatingAdminId === m.userId
                            ? "Updating…"
                            : m.isAuthorizedAdmin
                            ? "Revoke Edit Access"
                            : "Authorise Admin"}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
