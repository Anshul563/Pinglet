export type ProfileStatus = "free" | "busy" | "sleeping";

export type PrivacyChoice = "everyone" | "nobody";

export const STATUS_LABELS: Record<ProfileStatus, string> = {
  free: "Free to chat",
  busy: "Busy",
  sleeping: "Sleeping",
};

export const PRIVACY_LABELS: Record<PrivacyChoice, string> = {
  everyone: "Everyone",
  nobody: "Nobody",
};

export const PRIVACY_OPTIONS: { value: PrivacyChoice; label: string }[] = [
  { value: "everyone", label: PRIVACY_LABELS.everyone },
  { value: "nobody", label: PRIVACY_LABELS.nobody },
];
