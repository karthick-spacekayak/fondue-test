import type { ApplicantForm } from "./types";

export const emptyApplicantForm: ApplicantForm = {
  name: "",
  email: "",
  birthday: "",
  age: "",
  identity: "",
  orientation: "",
  cityState: "",
  workWonder: "",
  scenes: [],
  relationshipStatus: "",
  datingExperience: "",
  lookingFor: "",
  partnerValues: "",
  friendDescriptors: "",
  irlSocialActivity: "",
  conflictStyle: "",
  referredBy: "",
  referralCode: "",
  profilePhotoDataUrl: "",
  profilePhotoFileName: "",
  photoDataUrl: "",
  photoFileName: "",
  instagram: "",
  linkedin: "",
  verificationConnections: [],
  authProvider: "manual",
  authName: "",
  authEmail: "",
  authEmailVerified: false,
  authPicture: "",
  consent: false
};

export function computeAgeFromBirthday(birthday: string): number | null {
  if (!birthday) return null;
  const date = new Date(birthday);
  if (Number.isNaN(date.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - date.getFullYear();
  const monthDiff = now.getMonth() - date.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < date.getDate())) age -= 1;
  return age;
}

const NAME_PATTERN = /^[A-Za-z][A-Za-z\s'-]*$/;

export function isValidPersonName(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length < 2 || trimmed.length > 80) return false;
  return NAME_PATTERN.test(trimmed);
}

export function maxBirthdayForAge(minimumAge: number): string {
  const date = new Date();
  date.setFullYear(date.getFullYear() - minimumAge);
  return date.toISOString().slice(0, 10);
}

export function minBirthdayForAge(maximumAge: number): string {
  const date = new Date();
  date.setFullYear(date.getFullYear() - maximumAge);
  return date.toISOString().slice(0, 10);
}
