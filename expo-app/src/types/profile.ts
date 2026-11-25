export type ProfileStatus = "free" | "busy" | "sleeping";

export type PrivacyChoice = "everyone" | "friends_of_friends" | "nobody";

export const STATUS_LABELS: Record<ProfileStatus, string> = {
  free: "Free to chat",
  busy: "Busy",
  sleeping: "Sleeping",
};

export const PRIVACY_LABELS: Record<PrivacyChoice, string> = {
  everyone: "Everyone",
  friends_of_friends: "Friends of friends",
  nobody: "Nobody",
};

export const PRIVACY_OPTIONS: { value: PrivacyChoice; label: string }[] = [
  { value: "everyone", label: PRIVACY_LABELS.everyone },
  { value: "friends_of_friends", label: PRIVACY_LABELS.friends_of_friends },
  { value: "nobody", label: PRIVACY_LABELS.nobody },
];
