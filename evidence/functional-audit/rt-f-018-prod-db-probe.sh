#!/bin/sh
node <<'EOF'
const { DatabaseSync } = require("node:sqlite");
const db = new DatabaseSync("/data/rustenburg.db", { readOnly: true });
const mig = db.prepare("SELECT id, applied_at FROM schema_migrations WHERE id = '0022_elite_learners_licence_brand'").get();
const free = db.prepare("SELECT code, summary FROM commercial_plans WHERE code = 'free'").get();
const questions = db.prepare("SELECT id, track, position FROM practice_questions WHERE track = 'k53' ORDER BY position").all();
const attempts = db.prepare("SELECT track, COUNT(*) AS c FROM practice_attempts GROUP BY track").all();
const healthish = {
  users: db.prepare("SELECT COUNT(*) AS c FROM users").get()?.c,
  usersActive: db.prepare("SELECT COUNT(*) AS c FROM users WHERE status = 'active'").get()?.c,
};
console.log(JSON.stringify({ mig, free, questions, attempts, healthish }, null, 2));
EOF
