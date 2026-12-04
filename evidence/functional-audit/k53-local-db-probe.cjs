const { DatabaseSync } = require("node:sqlite");
const fs = require("fs");
const path = require("path");

const dbPath = path.join("data", "rustenburg.db");
if (!fs.existsSync(dbPath)) {
  console.log(JSON.stringify({ localDb: false }, null, 2));
  process.exit(0);
}
const db = new DatabaseSync(dbPath, { readOnly: true });
const questions = db.prepare("SELECT track, COUNT(*) AS c FROM practice_questions GROUP BY track").all();
const attempts = db.prepare("SELECT track, COUNT(*) AS c FROM practice_attempts GROUP BY track").all();
const plans = db.prepare("SELECT code, summary FROM commercial_plans WHERE summary LIKE ?").all("%K53%");
const qids = db
  .prepare("SELECT id, track, position FROM practice_questions WHERE id LIKE ? OR track = ? ORDER BY position")
  .all("k53%", "k53");
console.log(JSON.stringify({ localDb: true, questions, attempts, plans, qids }, null, 2));
