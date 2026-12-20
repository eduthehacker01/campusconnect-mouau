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

export function getCategoryMeta(categoryValue) {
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
