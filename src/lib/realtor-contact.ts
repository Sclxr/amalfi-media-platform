export function realtorName(realtor: { firstName?: string | null; lastName?: string | null }) {
  const name = `${realtor.firstName ?? ""} ${realtor.lastName ?? ""}`.trim();
  return name || "Realtor";
}

/** Email when it exists, otherwise the phone, otherwise a label for a contact with neither. */
export function realtorContactLine(realtor: { email?: string | null; phone?: string | null }) {
  const email = realtor.email?.trim();
  if (email) return email;
  const phone = realtor.phone?.trim();
  if (phone) return phone;
  return "No email";
}
