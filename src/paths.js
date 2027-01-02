// The roadmaps on the site. `id` names the Firestore documents, so keep it stable once people have progress.
// squad: the Squad of everyone enrolled in it (src/squads.js).
// unit: what one line of progress is called. doc: the document in users/{uid}/{id}/ that holds a reader's progress.
export const PATHS = [
  { id: "beginner", name: "30-Day Beginner Path", len: "30 study days, about 3 hours each", color: "#00807E", unit: "Day", doc: "path2", squad: "30DaysBeginnerPathSquad",
    about: "Start from zero. One small step at a time through SQL, Python, Spark and the cloud tools, with practice, a test every day and nine projects.",
    keys: ["tdp-beginner"] },
  { id: "roadmap", name: "Senior Data Engineer Roadmap", len: "48 weeks", color: "#1C64D9", unit: "Week", doc: "progress", squad: "SeniorDataEngineerSquad",
    about: "For working engineers aiming at senior roles in Big Tech. Daily study blocks, system design, coding practice, self-tests and open source, on a calendar that moves when you miss a day.",
    keys: ["tdp-roadmap"] },
  { id: "databricks", name: "Databricks and PySpark Roadmap", len: "54 study days, about 1.5 hours each", color: "#C2410C", unit: "Day", doc: "progress", squad: "DatabricksSquad",
    about: "Everything a data engineer uses in Databricks, plus PySpark: Delta tables, ingestion, streams, pipelines (DLT), jobs, permissions, secrets, lineage, cost and releases. With labs, a test every day and ten projects.",
    keys: ["tdp-databricks"] },
  { id: "terraform", name: "Terraform Roadmap", len: "24 study days, under 2 hours each", color: "#6D3FD1", unit: "Day", doc: "progress", squad: "TerraformSquad",
    about: "Terraform as a language first: types, loops, modules, state and tests. Then for data engineers: AWS, Databricks, Snowflake and Azure, access as code, and what doesn't belong in Terraform. With practice that Terraform itself checks and six projects.",
    keys: ["tdp-terraform"] },
];
