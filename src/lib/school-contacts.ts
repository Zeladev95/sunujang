export type SchoolContactProfile = {
  id: string;
  school_id: string | null;
  full_name: string;
  email: string | null;
  phone: string | null;
  created_at: string;
};

// Registration creates the founder's profile before any joined members.
export function schoolFounders(profiles: SchoolContactProfile[]) {
  const founders = new Map<string, SchoolContactProfile>();
  const ordered = [...profiles].sort(
    (a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
  );
  for (const profile of ordered) {
    if (profile.school_id && !founders.has(profile.school_id)) {
      founders.set(profile.school_id, profile);
    }
  }
  return founders;
}

export function contactPhoneLink(phone: string | null) {
  const normalized = (phone ?? "").trim().replace(/[^+\d]/g, "");
  return /^\+?\d{6,15}$/.test(normalized) ? `tel:${normalized}` : null;
}
