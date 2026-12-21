export const ACCOUNT_CATEGORIES = [
  {
    value: "MOUAU Student",
    label: "MOUAU Student",
    description: "Currently enrolled undergraduate or postgraduate student",
    showAcademicFields: true,
    showLevelField: true,
  },
  {
    value: "MOUAU Graduate/Alumni",
    label: "MOUAU Graduate / Alumni",
    description: "Past student or graduate of MOUAU, Umudike",
    showAcademicFields: true,
    showLevelField: false,
  },
  {
    value: "Resident Around Umudike",
    label: "Resident Around Umudike",
    description: "Community member living in Umudike, Ndoro, Ahiaeke, or Umuahia",
    showAcademicFields: false,
    showLevelField: false,
  },
  {
    value: "Business Owner",
    label: "Business Owner",
    description: "Local shop, food vendor, cafe, or retail business",
    showAcademicFields: false,
    showLevelField: false,
  },
  {
    value: "Employer",
    label: "Employer",
    description: "Hiring students, graduates, or local talent",
    showAcademicFields: false,
    showLevelField: false,
  },
  {
    value: "Service Provider",
    label: "Service Provider",
    description: "Freelancer, tutor, technician, designer, or artisan",
    showAcademicFields: false,
    showLevelField: false,
  },
  {
    value: "Others",
    label: "Others",
    description: "Blogger, organizer, visitor, or supporter of the MOUAU community",
    showAcademicFields: false,
    showLevelField: false,
  },
];

export const ACADEMIC_LEVELS = [
  "100 Level",
  "200 Level",
  "300 Level",
  "400 Level",
  "500 Level",
  "600 Level",
  "Postgraduate (PGD / MSc / PhD)",
];

export const USER_LOCATIONS = [
  "MOUAU, Umudike",
  "Ndoro, Umudike",
  "Ahiaeke, Umudike",
  "Umuahia & Surroundings",
  "Remote",
  "Hybrid (Online and Physical)",
];

export const STUDENT_STATUS_OPTIONS = [
  {
    value: "MOUAU Student",
    label: "MOUAU Student",
    description: "Currently enrolled undergraduate or postgraduate student at MOUAU, Umudike",
    showAcademicFields: true,
    showLevelField: true,
  },
  {
    value: "Non-Student",
    label: "Non-Student",
    description: "Alumni, resident, staff, business owner, property owner, employer, or guest",
    showAcademicFields: false,
    showLevelField: false,
  },
];

export const PROFESSIONAL_ROLE_OPTIONS = [
  {
    key: "general_user",
    value: "General User",
    label: "General User",
    description: "Use standard MOUAU Connect features and browse listings",
    requiresApproval: false,
    supportsApplication: false,
  },
  {
    key: "accommodation_agent",
    value: "Accommodation Agent",
    label: "Accommodation Agent",
    description: "List and manage student hostels or rentals after admin approval",
    requiresApproval: true,
    supportsApplication: true,
  },
  {
    key: "property_owner",
    value: "Property Owner / Landlord",
    label: "Property Owner / Landlord",
    description: "Advertise your own lodges or properties after ownership verification",
    requiresApproval: true,
    supportsApplication: true,
  },
  {
    key: "business_owner",
    value: "Business Owner",
    label: "Business Owner",
    description: "Run and verify a campus restaurant, shop, or local business",
    requiresApproval: false,
    supportsApplication: true,
  },
  {
    key: "service_provider",
    value: "Service Provider",
    label: "Service Provider",
    description: "Offer tutoring, repairs, design, laundry, or student services",
    requiresApproval: false,
    supportsApplication: true,
  },
  {
    key: "employer_recruiter",
    value: "Employer / Recruiter",
    label: "Employer / Recruiter",
    description: "Post verified jobs, internships, and hiring opportunities",
    requiresApproval: false,
    supportsApplication: true,
  },
  {
    key: "blogger_creator",
    value: "Blogger / Content Creator",
    label: "Blogger / Content Creator",
    description: "Publish campus stories and apply for verified creator status",
    requiresApproval: false,
    supportsApplication: true,
  },
  {
    key: "other",
    value: "Other",
    label: "Other",
    description: "Standard community participation without automatic publishing roles",
    requiresApproval: false,
    supportsApplication: false,
  },
];

export const ROLE_APPLICATION_STATUS_META = {
  not_applied: {
    key: "not_applied",
    label: "Not Applied",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  },
  pending: {
    key: "pending",
    label: "Pending Review",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
  },
  approved: {
    key: "approved",
    label: "Approved",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
  },
  rejected: {
    key: "rejected",
    label: "Rejected",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800",
  },
  suspended: {
    key: "suspended",
    label: "Suspended",
    badgeClass: "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800",
  },
};

export function getStudentStatusMeta(statusValue) {
  return (
    STUDENT_STATUS_OPTIONS.find((item) => item.value === statusValue) ||
    (statusValue === "Non-Student" ? STUDENT_STATUS_OPTIONS[1] : STUDENT_STATUS_OPTIONS[0])
  );
}

export function getProfessionalRoleMeta(roleOrKey) {
  if (!roleOrKey) return PROFESSIONAL_ROLE_OPTIONS[0];
  const normalized = String(roleOrKey).trim().toLowerCase();
  if (!normalized) return PROFESSIONAL_ROLE_OPTIONS[0];
  return (
    PROFESSIONAL_ROLE_OPTIONS.find(
      (item) =>
        item.key === normalized ||
        item.value.toLowerCase() === normalized ||
        item.label.toLowerCase() === normalized
    ) || PROFESSIONAL_ROLE_OPTIONS[PROFESSIONAL_ROLE_OPTIONS.length - 1]
  );
}

export function splitProfessionalRole(value) {
  const clean = String(value || "").trim();
  if (!clean) return { selected: "General User", custom: "" };
  const exact = PROFESSIONAL_ROLE_OPTIONS.find(
    (item) => item.value.toLowerCase() === clean.toLowerCase()
  );
  if (exact) {
    return { selected: exact.value, custom: "" };
  }
  return { selected: "Other", custom: clean.slice(0, 80) };
}

export function resolveSubmittedProfessionalRole(selectedRole, customText = "") {
  const cleanSelected = String(selectedRole || "").trim();
  if (cleanSelected === "Other") {
    const cleanCustom = String(customText || "").trim().slice(0, 80);
    return cleanCustom || "Other";
  }
  const exact = PROFESSIONAL_ROLE_OPTIONS.find(
    (item) =>
      item.value.toLowerCase() === cleanSelected.toLowerCase() ||
      item.key === cleanSelected.toLowerCase()
  );
  if (exact) return exact.value;
  return cleanSelected ? cleanSelected.slice(0, 80) : "General User";
}

export function resolveStudentStatus(record) {
  if (!record) return "MOUAU Student";
  if (record.student_status === "MOUAU Student" || record.student_status === "Non-Student") {
    return record.student_status;
  }
  const legacy = record.account_category || record.role || "";
  if (legacy === "MOUAU Student") return "MOUAU Student";
  if (legacy && legacy !== "MOUAU Student") return "Non-Student";
  return "MOUAU Student";
}

export function resolveProfessionalRole(record) {
  if (!record) return "General User";
  if (record.professional_role && String(record.professional_role).trim()) {
    const raw = String(record.professional_role).trim();
    const exact = PROFESSIONAL_ROLE_OPTIONS.find(
      (item) =>
        item.key === raw.toLowerCase() ||
        item.value.toLowerCase() === raw.toLowerCase() ||
        item.label.toLowerCase() === raw.toLowerCase()
    );
    return exact ? exact.value : raw.slice(0, 80);
  }
  const legacy = record.account_category || record.role || "";
  if (legacy === "Business Owner") return "Business Owner";
  if (legacy === "Service Provider") return "Service Provider";
  if (legacy === "Employer" || legacy === "Employer / Recruiter") return "Employer / Recruiter";
  if (legacy === "Blogger" || legacy === "Blogger / Content Creator") return "Blogger / Content Creator";
  if (record.is_verified_blogger) return "Blogger / Content Creator";
  return "General User";
}

export function mapSignupLegacyCategory(studentStatus, professionalRole) {
  if (professionalRole === "Business Owner") return "Business Owner";
  if (professionalRole === "Service Provider") return "Service Provider";
  if (professionalRole === "Employer / Recruiter") return "Employer";
  if (studentStatus === "MOUAU Student") return "MOUAU Student";
  return "Others";
}

export function buildAcademicPayload(studentStatus, values = {}) {
  if (studentStatus !== "MOUAU Student") {
    return {
      college: null,
      faculty: null,
      department: null,
      level: null,
    };
  }
  const collegeValue = values.college || values.faculty || null;
  return {
    college: collegeValue,
    faculty: values.faculty || collegeValue || null,
    department: values.department || null,
    level: values.level || null,
  };
}

export function getRoleApplicationStatus(profile, roleKey) {
  const key = getProfessionalRoleMeta(roleKey).key;
  const statuses =
    profile?.role_statuses && typeof profile.role_statuses === "object"
      ? profile.role_statuses
      : {};
  const approvedRoles = Array.isArray(profile?.approved_roles) ? profile.approved_roles : [];

  const rawStatus = String(statuses[key] || "").toLowerCase();
  if (rawStatus === "suspended") return "suspended";
  if (rawStatus === "rejected") return "rejected";
  if (rawStatus === "approved" || approvedRoles.includes(key)) return "approved";
  if (key === "blogger_creator" && profile?.is_verified_blogger) return "approved";
  if (rawStatus === "pending" || rawStatus === "pending_review") return "pending";
  if (rawStatus === "rejected") return "rejected";
  return "not_applied";
}

export function canPublishAccommodation(profile) {
  if (!profile) return false;
  if (
    profile.is_admin === true ||
    ["super_admin", "moderator", "support_admin"].includes(profile.admin_role)
  ) {
    return true;
  }
  const agentStatus = getRoleApplicationStatus(profile, "accommodation_agent");
  const ownerStatus = getRoleApplicationStatus(profile, "property_owner");
  return agentStatus === "approved" || ownerStatus === "approved";
}

export function getCategoryMeta(categoryValue) {
  if (categoryValue === "Non-Student") {
    return STUDENT_STATUS_OPTIONS[1];
  }
  if (categoryValue === "Other Community Member") {
    return (
      ACCOUNT_CATEGORIES.find((c) => c.value === "Others") ||
      ACCOUNT_CATEGORIES[0]
    );
  }
  return (
    ACCOUNT_CATEGORIES.find((c) => c.value === categoryValue) ||
    ACCOUNT_CATEGORIES[0]
  );
}
