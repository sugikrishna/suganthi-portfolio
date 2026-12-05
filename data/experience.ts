export interface ExperienceItem {
  company: string;
  role: string;
  from: string;
  to: string;
  points: string[];
  tags: string[];
}

/** Total years of UI/UX experience, shown in the Experience header. */
export const experienceYears = 3;

// Placeholder companies and highlights: replace with your real roles, dates and results.
export const experience: ExperienceItem[] = [
  {
    company: "Kumo Studio",
    role: "UI/UX Designer",
    from: "2025",
    to: "Now",
    points: [
      "Own end-to-end design for a mobile banking app, from research to hand-off.",
      "Run usability tests every sprint and turn findings into clear design changes.",
    ],
    tags: ["Figma", "User research", "Prototyping", "Design systems"],
  },
  {
    company: "Hoshi Labs",
    role: "Junior UI/UX Designer",
    from: "2024",
    to: "2025",
    points: [
      "Designed onboarding and dashboard flows for a B2B SaaS product.",
      "Built and documented a reusable component library with the dev team.",
    ],
    tags: ["Wireframing", "Interaction design", "Usability testing"],
  },
  {
    company: "Paper Fox Agency",
    role: "UI/UX Design Intern",
    from: "2023",
    to: "2024",
    points: [
      "Created wireframes, mockups and prototypes for client websites.",
      "Learned accessibility-first design and responsive layouts.",
    ],
    tags: ["Figma", "Accessibility", "Responsive design"],
  },
];
