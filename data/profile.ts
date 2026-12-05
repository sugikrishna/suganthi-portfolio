export interface Social {
  label: string;
  href: string;
}

export interface Profile {
  name: string;
  role: string;
  city: string;
  timezone: string;
  intro: string;
  socials: Social[];
}

export const profile: Profile = {
  name: "Suganthi",
  role: "UI/UX Designer · 3 years experience",
  city: "Tokyo",
  timezone: "Asia/Tokyo",
  intro: "I design clear, intuitive interfaces that people enjoy using.",
  socials: [
    { label: "GitHub", href: "https://github.com/" },
    { label: "LinkedIn", href: "https://www.linkedin.com/" },
    { label: "Email", href: "mailto:hello@example.com" },
  ],
};
