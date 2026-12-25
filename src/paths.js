// The study paths on the site. `id` names the Firestore documents, so keep it stable once people have progress.
export const PATHS = [
  { id: "beginner", name: "30-Day Beginner Path", len: "30 study days, about 3 hours each", color: "#00918F",
    about: "Start from zero. One small step at a time through SQL, Python, Spark and the cloud tools, with practice, a test every day and nine projects.",
    keys: ["tdp-beginner"] },
  { id: "roadmap", name: "Senior Data Engineer Roadmap", len: "48 weeks", color: "#1C64D9",
    about: "For working engineers aiming at senior roles in Big Tech. Daily study blocks, system design, coding practice, self-tests and open source, on a calendar that moves when you miss a day.",
    keys: ["tdp-roadmap"] },
];
