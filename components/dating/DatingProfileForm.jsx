"use client";

import { useEffect, useRef, useState } from "react";
import {
  DATING_GENDERS,
  DATING_INTERESTED_IN,
  DATING_INTEREST_TAGS,
  DATING_LOOKING_FOR,
  DATING_LOVE_LANGUAGES,
  MAX_DATING_PHOTOS,
  getDatingPhotos,
} from "@/lib/constants/dating";
import {
  saveDatingProfile,
  uploadDatingPhoto,
  uploadDatingVideo,
} from "@/lib/data/datingClient";
import { INPUT_CLASS } from "@/lib/utils/format";
import { validateCleanFields } from "@/lib/utils/profanity";
import { COLLEGES_MAP } from "@/lib/constants/colleges";
import { AlertIcon, CloseIcon } from "@/components/ui/Icons";

const MAX_PHOTO_BYTES = 6 * 1024 * 1024;
const MAX_VIDEO_BYTES = 25 * 1024 * 1024;

function buildInitialPhotos(initial) {
  return getDatingPhotos(initial).map((url, idx) => ({
    id: `existing-${idx}-${url.slice(-12)}`,
    url,
    preview: url,
    file: null,
  }));
}

export function DatingProfileForm({ userId, initial, onSaved, onCancel }) {
  const [values, setValues] = useState({
    display_name: initial?.display_name || "",
    age: initial?.age || "",
    gender: initial?.gender || "",
    interested_in: initial?.interested_in || "",
    location: initial?.location || "Umudike",
    department_or_job: initial?.department_or_job || "",
    looking_for: initial?.looking_for || "",
    love_language: initial?.love_language || "",
    bio: initial?.bio || "",
    what_i_love: initial?.what_i_love || "",
    personality_prompt: initial?.personality_prompt || "",
    interests: Array.isArray(initial?.interests) ? initial.interests : [],
    is_visible: initial?.is_visible !== false,
  });

  const [confirm18, setConfirm18] = useState(Boolean(initial));
  const [photoItems, setPhotoItems] = useState(() => buildInitialPhotos(initial));
  const [videoFile, setVideoFile] = useState(null);
  const [videoPreview, setVideoPreview] = useState(initial?.video_url || "");
  const [videoUrl, setVideoUrl] = useState(initial?.video_url || "");
  const [saving, setSaving] = useState(false);
  const [statusLabel, setStatusLabel] = useState("");
  const [error, setError] = useState("");

  const objectUrlsRef = useRef(new Set());

  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
      urls.clear();
    };
  }, []);

  const set = (key, value) => setValues((v) => ({ ...v, [key]: value }));

  const toggleInterest = (tag) => {
    setValues((v) => {
      const has = v.interests.includes(tag);
      if (has) return { ...v, interests: v.interests.filter((t) => t !== tag) };
      if (v.interests.length >= 8) return v;
      return { ...v, interests: [...v.interests, tag] };
    });
  };

  const handlePhotosAdd = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;

    setError("");
    const remaining = MAX_DATING_PHOTOS - photoItems.length;
    if (remaining <= 0) {
      return setError(`You can upload up to ${MAX_DATING_PHOTOS} photos.`);
    }

    const accepted = [];
    for (const file of files.slice(0, remaining)) {
      if (!file.type.startsWith("image/")) {
        setError("Only image files (JPG, PNG, WebP) are allowed for photos.");
        continue;
      }
      if (file.size > MAX_PHOTO_BYTES) {
        setError(`"${file.name}" is larger than 6MB. Please choose a smaller photo.`);
        continue;
      }
      const preview = URL.createObjectURL(file);
      objectUrlsRef.current.add(preview);
      accepted.push({
        id: `new-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        url: null,
        preview,
        file,
      });
    }

    if (accepted.length > 0) {
      setPhotoItems((prev) => [...prev, ...accepted]);
    }
  };

  const removePhoto = (id) => {
    setPhotoItems((prev) => prev.filter((item) => item.id !== id));
  };

  const makeMainPhoto = (id) => {
    setPhotoItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (!target) return prev;
      return [target, ...prev.filter((item) => item.id !== id)];
    });
  };

  const handleVideoChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError("");
    if (!file.type.startsWith("video/")) {
      return setError("Please choose a valid video file (MP4, MOV, or WebM).");
    }
    if (file.size > MAX_VIDEO_BYTES) {
      return setError("Video is too large (max 25MB). Try trimming it to 10–30 seconds.");
    }

    const preview = URL.createObjectURL(file);
    objectUrlsRef.current.add(preview);
    setVideoFile(file);
    setVideoPreview(preview);
  };

  const removeVideo = () => {
    setVideoFile(null);
    setVideoPreview("");
    setVideoUrl("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (values.display_name.trim().length < 2) {
      return setError("Choose a name or nickname (at least 2 letters).");
    }
    const cleanErr = validateCleanFields({
      "Display name": values.display_name,
      Bio: values.bio,
      "What I love": values.what_i_love,
      "Personality prompt": values.personality_prompt,
    });
    if (cleanErr) {
      return setError(cleanErr);
    }
    const age = Number(values.age);
    if (!Number.isInteger(age) || age < 18) {
      return setError("You must be 18 or older to use this section.");
    }
    if (!values.gender) return setError("Select your gender.");
    if (!values.interested_in) return setError("Select who you want to meet.");
    if (!confirm18) return setError("Please confirm that you are 18 or older.");
    if (photoItems.length === 0) {
      return setError("Add at least 1 clear photo of yourself (3–6 recommended).");
    }

    setSaving(true);
    try {
      const finalPhotos = [];

      for (let i = 0; i < photoItems.length; i += 1) {
        const item = photoItems[i];
        if (item.url && !item.file) {
          finalPhotos.push(item.url);
        } else if (item.file) {
          setStatusLabel(`Uploading photo ${i + 1} of ${photoItems.length}…`);
          const { url, error: upErr } = await uploadDatingPhoto(userId, item.file);
          if (upErr) {
            return setError(upErr);
          }
          finalPhotos.push(url);
          // Cache uploaded URL in state so retries skip already-uploaded photos.
          setPhotoItems((prev) =>
            prev.map((p) => (p.id === item.id ? { ...p, url, file: null } : p))
          );
        }
      }

      let finalVideoUrl = videoUrl || null;
      if (videoFile) {
        setStatusLabel("Uploading intro video…");
        const { url, error: vidErr } = await uploadDatingVideo(userId, videoFile);
        if (vidErr) {
          return setError(vidErr);
        }
        finalVideoUrl = url;
        setVideoUrl(url);
        setVideoFile(null);
      }

      setStatusLabel("Saving profile…");
      const { profile, error: saveErr } = await saveDatingProfile(userId, {
        ...values,
        age,
        photo_url: finalPhotos[0] || null,
        photos: finalPhotos,
        video_url: finalVideoUrl,
      });

      if (saveErr) {
        if (
          saveErr.toLowerCase().includes("column") ||
          saveErr.toLowerCase().includes("pgrst204")
        ) {
          return setError(
            "Database needs updating: please run migration 020_dating_rich_profiles.sql in Supabase first."
          );
        }
        return setError(saveErr);
      }

      onSaved(profile);
    } catch (err) {
      setError(
        err?.message ||
          "Network connection dropped. Check your internet signal and try again."
      );
    } finally {
      setSaving(false);
      setStatusLabel("");
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="surface-panel space-y-6 p-5 sm:p-6"
    >
      <div>
        <h2 className="text-lg font-bold text-white">
          {initial ? "Edit your dating profile" : "Create your dating profile"}
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Profiles with 3–6 clear photos, an intro video, and thoughtful relationship
          details get way more matches.
        </p>
      </div>

      {/* Multi-photo gallery (up to 6) */}
      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-white">
              Your Photos ({photoItems.length}/{MAX_DATING_PHOTOS})
            </p>
            <p className="text-[11px] text-slate-400">
              Attach 3–6 photos (max 6MB each). Tap &ldquo;Main&rdquo; to change cover photo.
            </p>
          </div>
          {photoItems.length < MAX_DATING_PHOTOS && (
            <label className="btn-secondary shrink-0 cursor-pointer px-3 py-1.5 text-xs">
              <span>+ Add photos</span>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={handlePhotosAdd}
                className="sr-only"
              />
            </label>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {photoItems.map((item, idx) => (
            <div
              key={item.id}
              className="group relative aspect-[3/4] overflow-hidden rounded-xl border border-white/[0.12] bg-forest-950"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.preview}
                alt={`Profile photo ${idx + 1}`}
                className="h-full w-full object-cover"
              />
              {idx === 0 ? (
                <span className="absolute left-1.5 top-1.5 rounded-full bg-rose-500 px-2 py-0.5 text-[9px] font-bold text-white shadow">
                  Main
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => makeMainPhoto(item.id)}
                  className="absolute left-1.5 top-1.5 rounded-full bg-black/70 px-2 py-0.5 text-[9px] font-medium text-white backdrop-blur transition hover:bg-rose-500"
                >
                  Set main
                </button>
              )}
              <button
                type="button"
                onClick={() => removePhoto(item.id)}
                aria-label={`Remove photo ${idx + 1}`}
                className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/75 text-white backdrop-blur transition hover:bg-rose-600"
              >
                <CloseIcon className="h-3 w-3" />
              </button>
            </div>
          ))}

          {Array.from({ length: Math.max(0, MAX_DATING_PHOTOS - photoItems.length) }).map(
            (_, slotIdx) => (
              <label
                key={`empty-${slotIdx}`}
                className="flex aspect-[3/4] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-white/[0.16] bg-white/[0.02] px-2 text-center transition hover:border-rose-400/50 hover:bg-rose-500/[0.05]"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.06] text-base font-semibold text-rose-300">
                  +
                </span>
                <span className="text-[10px] font-medium text-slate-400">
                  {photoItems.length + slotIdx === 0 ? "Cover photo" : "Add photo"}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handlePhotosAdd}
                  className="sr-only"
                />
              </label>
            )
          )}
        </div>
      </div>

      {/* Intro Video */}
      <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-white">
              Intro Video <span className="font-normal text-slate-400">(Optional)</span>
            </p>
            <p className="text-[11px] text-slate-400">
              Let people see your real vibe — upload a short video up to 25MB.
            </p>
          </div>
          {videoPreview && (
            <div className="flex items-center gap-2">
              <label className="btn-secondary cursor-pointer px-3 py-1.5 text-[11px]">
                <span>Replace</span>
                <input
                  type="file"
                  accept="video/*"
                  onChange={handleVideoChange}
                  className="sr-only"
                />
              </label>
              <button
                type="button"
                onClick={removeVideo}
                className="rounded-lg border border-rose-500/30 px-2.5 py-1.5 text-[11px] font-medium text-rose-300 hover:bg-rose-500/10"
              >
                Remove
              </button>
            </div>
          )}
        </div>

        {videoPreview ? (
          <div className="mt-3 overflow-hidden rounded-xl border border-white/[0.1] bg-black">
            <video
              src={videoPreview}
              controls
              playsInline
              className="max-h-60 w-full object-contain"
            />
          </div>
        ) : (
          <label className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/[0.16] bg-forest-950/60 px-4 py-4 text-xs font-medium text-slate-300 transition hover:border-rose-400/50 hover:text-white">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className="h-4 w-4 text-rose-300"
            >
              <polygon points="23 7 16 12 23 17 23 7" />
              <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
            </svg>
            <span>Attach an intro video (MP4 / MOV / WebM)</span>
            <input
              type="file"
              accept="video/*"
              onChange={handleVideoChange}
              className="sr-only"
            />
          </label>
        )}
      </div>

      {/* Identity & Basics */}
      <div className="grid gap-3.5 sm:grid-cols-2">
        <div>
          <label htmlFor="dt-name" className="mb-1 block text-xs font-medium text-slate-300">
            Name or nickname
          </label>
          <input
            id="dt-name"
            value={values.display_name}
            onChange={(e) => set("display_name", e.target.value)}
            maxLength={40}
            className={INPUT_CLASS}
            placeholder="e.g. Ada"
          />
        </div>
        <div>
          <label htmlFor="dt-age" className="mb-1 block text-xs font-medium text-slate-300">
            Age (18+)
          </label>
          <input
            id="dt-age"
            type="number"
            inputMode="numeric"
            min={18}
            max={70}
            value={values.age}
            onChange={(e) => set("age", e.target.value)}
            className={INPUT_CLASS}
            placeholder="20"
          />
        </div>
        <div>
          <label htmlFor="dt-gender" className="mb-1 block text-xs font-medium text-slate-300">
            I am
          </label>
          <select
            id="dt-gender"
            value={values.gender}
            onChange={(e) => set("gender", e.target.value)}
            className={INPUT_CLASS}
          >
            <option value="">Select…</option>
            {DATING_GENDERS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="dt-into" className="mb-1 block text-xs font-medium text-slate-300">
            I want to meet
          </label>
          <select
            id="dt-into"
            value={values.interested_in}
            onChange={(e) => set("interested_in", e.target.value)}
            className={INPUT_CLASS}
          >
            <option value="">Select…</option>
            {DATING_INTERESTED_IN.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="dt-loc" className="mb-1 block text-xs font-medium text-slate-300">
            Campus / Area
          </label>
          <input
            id="dt-loc"
            value={values.location}
            onChange={(e) => set("location", e.target.value)}
            maxLength={60}
            className={INPUT_CLASS}
            placeholder="Umudike, Ndoro, Ahiaeke…"
          />
        </div>
        <div>
          <label htmlFor="dt-dept" className="mb-1 block text-xs font-medium text-slate-300">
            Department, Level, or Work{" "}
            <span className="font-normal text-slate-400">(Optional)</span>
          </label>
          <select
            aria-label="Pick your MOUAU department"
            value=""
            onChange={(e) => {
              if (e.target.value) set("department_or_job", e.target.value);
            }}
            className={`${INPUT_CLASS} mb-2`}
          >
            <option value="">Select MOUAU Department (or type below)…</option>
            {Object.entries(COLLEGES_MAP).map(([college, depts]) => (
              <optgroup key={college} label={college}>
                {depts.map((dept) => (
                  <option key={`${college}-${dept}`} value={dept}>
                    {dept}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <input
            id="dt-dept"
            list="mouau-dating-depts"
            value={values.department_or_job}
            onChange={(e) => set("department_or_job", e.target.value)}
            maxLength={80}
            className={INPUT_CLASS}
            placeholder="e.g. Computer Science 300L / Designer (optional)"
          />
          <datalist id="mouau-dating-depts">
            {Object.values(COLLEGES_MAP)
              .flat()
              .map((dept) => (
                <option key={dept} value={dept} />
              ))}
          </datalist>
          <p className="mt-1 text-[11px] text-slate-400">
            Pick your department above (you can add your level like 300L), or leave blank.
          </p>
        </div>
      </div>

      {/* Relationship Intent */}
      <div>
        <p className="mb-1.5 text-xs font-semibold text-white">
          What are you interested in for a relationship?
        </p>
        <div className="flex flex-wrap gap-1.5">
          {DATING_LOOKING_FOR.map((goal) => {
            const active = values.looking_for === goal;
            return (
              <button
                key={goal}
                type="button"
                onClick={() => set("looking_for", active ? "" : goal)}
                className={`rounded-full px-3 py-1.5 text-[11px] font-medium transition ${
                  active
                    ? "bg-rose-500/25 text-rose-100 ring-1 ring-inset ring-rose-400/60"
                    : "bg-white/[0.04] text-slate-300 hover:bg-white/[0.09]"
                }`}
              >
                {goal}
              </button>
            );
          })}
        </div>
      </div>

      {/* Love Language */}
      <div>
        <p className="mb-1.5 text-xs font-semibold text-white">Love language</p>
        <div className="flex flex-wrap gap-1.5">
          {DATING_LOVE_LANGUAGES.map((lang) => {
            const active = values.love_language === lang;
            return (
              <button
                key={lang}
                type="button"
                onClick={() => set("love_language", active ? "" : lang)}
                className={`rounded-full px-3 py-1.5 text-[11px] font-medium transition ${
                  active
                    ? "bg-rose-500/20 text-rose-200 ring-1 ring-inset ring-rose-400/50"
                    : "bg-white/[0.04] text-slate-300 hover:bg-white/[0.09]"
                }`}
              >
                {lang}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bio, What I Love & Connection Prompt */}
      <div className="space-y-4">
        <div>
          <label htmlFor="dt-bio" className="mb-1 block text-xs font-medium text-slate-300">
            About me <span className="text-slate-500">({values.bio.length}/400)</span>
          </label>
          <textarea
            id="dt-bio"
            rows={3}
            maxLength={400}
            value={values.bio}
            onChange={(e) => set("bio", e.target.value)}
            className={INPUT_CLASS}
            placeholder="Share your vibe, personality, and what makes you unique."
          />
        </div>

        <div>
          <label htmlFor="dt-love" className="mb-1 block text-xs font-medium text-slate-300">
            What I love &amp; enjoy{" "}
            <span className="text-slate-500">({values.what_i_love.length}/300)</span>
          </label>
          <textarea
            id="dt-love"
            rows={2}
            maxLength={300}
            value={values.what_i_love}
            onChange={(e) => set("what_i_love", e.target.value)}
            className={INPUT_CLASS}
            placeholder="e.g. Late-night suya, good music, quiet evenings, honesty & ambition."
          />
        </div>

        <div>
          <label htmlFor="dt-prompt" className="mb-1 block text-xs font-medium text-slate-300">
            More about me / My ideal partner{" "}
            <span className="text-slate-500">({values.personality_prompt.length}/250)</span>
          </label>
          <textarea
            id="dt-prompt"
            rows={2}
            maxLength={250}
            value={values.personality_prompt}
            onChange={(e) => set("personality_prompt", e.target.value)}
            className={INPUT_CLASS}
            placeholder="e.g. Looking for someone kind, supportive, and fun to spend weekends with."
          />
        </div>
      </div>

      {/* Interests */}
      <div>
        <p className="mb-1.5 text-xs font-medium text-slate-300">
          Interests <span className="text-slate-500">(pick up to 8)</span>
        </p>
        <div className="flex flex-wrap gap-1.5">
          {DATING_INTEREST_TAGS.map((tag) => {
            const on = values.interests.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                onClick={() => toggleInterest(tag)}
                className={`rounded-full px-3 py-1 text-[11px] font-medium transition ${
                  on
                    ? "bg-rose-500/20 text-rose-200 ring-1 ring-inset ring-rose-400/40"
                    : "bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]"
                }`}
              >
                {tag}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2.5 border-t border-white/[0.08] pt-4">
        <label className="flex items-start gap-2.5 text-xs text-slate-300">
          <input
            type="checkbox"
            checked={values.is_visible}
            onChange={(e) => set("is_visible", e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-rose-500"
          />
          <span>
            Show my profile to other members (turn off to pause without deleting).
          </span>
        </label>

        <label className="flex items-start gap-2.5 text-xs text-slate-300">
          <input
            type="checkbox"
            checked={confirm18}
            onChange={(e) => setConfirm18(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-rose-500"
          />
          <span>
            I confirm that I am 18 years or older and that the details above are truthful.
          </span>
        </label>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
        >
          <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2">
        {onCancel && (
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="btn-ghost px-4 py-2.5"
          >
            Cancel
          </button>
        )}
        <button type="submit" disabled={saving} className="btn-love px-6">
          {saving ? statusLabel || "Saving…" : initial ? "Save changes" : "Create profile"}
        </button>
      </div>
    </form>
  );
}
