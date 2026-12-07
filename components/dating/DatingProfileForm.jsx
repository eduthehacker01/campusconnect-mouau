"use client";

import { useState } from "react";
import {
  DATING_GENDERS,
  DATING_INTERESTED_IN,
  DATING_INTEREST_TAGS,
} from "@/lib/constants/dating";
import { saveDatingProfile, uploadDatingPhoto } from "@/lib/data/datingClient";
import { INPUT_CLASS } from "@/lib/utils/format";
import { AlertIcon } from "@/components/ui/Icons";

export function DatingProfileForm({ userId, initial, onSaved, onCancel }) {
  const [values, setValues] = useState({
    display_name: initial?.display_name || "",
    age: initial?.age || "",
    gender: initial?.gender || "",
    interested_in: initial?.interested_in || "",
    location: initial?.location || "Umudike",
    bio: initial?.bio || "",
    interests: initial?.interests || [],
    photo_url: initial?.photo_url || "",
    is_visible: initial?.is_visible !== false,
  });
  const [confirm18, setConfirm18] = useState(Boolean(initial));
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(initial?.photo_url || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const set = (key, value) => setValues((v) => ({ ...v, [key]: value }));

  const toggleInterest = (tag) => {
    setValues((v) => {
      const has = v.interests.includes(tag);
      if (has) return { ...v, interests: v.interests.filter((t) => t !== tag) };
      if (v.interests.length >= 6) return v;
      return { ...v, interests: [...v.interests, tag] };
    });
  };

  const handlePhoto = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (values.display_name.trim().length < 2) {
      return setError("Choose a name or nickname (at least 2 letters).");
    }
    const age = Number(values.age);
    if (!Number.isInteger(age) || age < 18) {
      return setError("You must be 18 or older to use this section.");
    }
    if (!values.gender) return setError("Select your gender.");
    if (!values.interested_in) return setError("Select who you want to meet.");
    if (!confirm18) return setError("Please confirm that you are 18 or older.");
    if (!photoPreview && !photoFile) {
      return setError("Add a clear photo of yourself.");
    }

    setSaving(true);
    let photoUrl = values.photo_url;
    if (photoFile) {
      const { url, error: upErr } = await uploadDatingPhoto(userId, photoFile);
      if (upErr) {
        setSaving(false);
        return setError(upErr);
      }
      photoUrl = url;
    }

    const { profile, error: saveErr } = await saveDatingProfile(userId, {
      ...values,
      age,
      photo_url: photoUrl,
    });
    setSaving(false);
    if (saveErr) return setError(saveErr);
    onSaved(profile);
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="surface-panel space-y-5 p-5 sm:p-6">
      <div>
        <h2 className="text-base font-semibold text-white">
          {initial ? "Edit your dating profile" : "Create your dating profile"}
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          This is separate from your public MOUAU Connect profile. Use a nickname if you prefer.
        </p>
      </div>

      {/* Photo */}
      <div className="flex items-center gap-4">
        <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/[0.12] bg-forest-950">
          {photoPreview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photoPreview} alt="Your dating photo preview" className="h-full w-full object-cover" />
          ) : (
            <span className="px-2 text-center text-[11px] text-slate-500">No photo</span>
          )}
        </div>
        <div>
          <label className="btn-secondary cursor-pointer px-3.5 py-2">
            <span>{photoPreview ? "Change photo" : "Upload photo"}</span>
            <input type="file" accept="image/*" onChange={handlePhoto} className="sr-only" />
          </label>
          <p className="mt-1.5 text-[11px] text-slate-500">Clear face photo, max 5MB.</p>
        </div>
      </div>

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
            placeholder="18"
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
        <div className="sm:col-span-2">
          <label htmlFor="dt-loc" className="mb-1 block text-xs font-medium text-slate-300">
            Area
          </label>
          <input
            id="dt-loc"
            value={values.location}
            onChange={(e) => set("location", e.target.value)}
            maxLength={60}
            className={INPUT_CLASS}
            placeholder="Umudike, 82 Bus Stop, Ndoro, Ahiaeke…"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="dt-bio" className="mb-1 block text-xs font-medium text-slate-300">
            About me <span className="text-slate-500">({values.bio.length}/300)</span>
          </label>
          <textarea
            id="dt-bio"
            rows={3}
            maxLength={300}
            value={values.bio}
            onChange={(e) => set("bio", e.target.value)}
            className={INPUT_CLASS}
            placeholder="A line or two about you. Keep it respectful."
          />
        </div>
      </div>

      <div>
        <p className="mb-1.5 text-xs font-medium text-slate-300">
          Interests <span className="text-slate-500">(pick up to 6)</span>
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

      <label className="flex items-start gap-2.5 text-xs text-slate-300">
        <input
          type="checkbox"
          checked={values.is_visible}
          onChange={(e) => set("is_visible", e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-rose-500"
        />
        <span>Show my profile to other members (turn off to pause without deleting).</span>
      </label>

      <label className="flex items-start gap-2.5 text-xs text-slate-300">
        <input
          type="checkbox"
          checked={confirm18}
          onChange={(e) => setConfirm18(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-rose-500"
        />
        <span>I confirm that I am 18 years or older and that the details above are truthful.</span>
      </label>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
        >
          <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && (
          <button type="button" onClick={onCancel} className="btn-ghost px-4 py-2.5">
            Cancel
          </button>
        )}
        <button type="submit" disabled={saving} className="btn-love px-6">
          {saving ? "Saving…" : initial ? "Save changes" : "Create profile"}
        </button>
      </div>
    </form>
  );
}
