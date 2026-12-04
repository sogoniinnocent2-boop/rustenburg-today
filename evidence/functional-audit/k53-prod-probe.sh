#!/bin/sh
node <<'EOF'
const { DatabaseSync } = require("node:sqlite");
const db = new DatabaseSync("/data/rustenburg.db", { readOnly: true });
const q = db.prepare("SELECT track, COUNT(*) AS c FROM practice_questions GROUP BY track").all();
const a = db.prepare("SELECT track, COUNT(*) AS c FROM practice_attempts GROUP BY track").all();
const p = db.prepare("SELECT code, summary FROM commercial_plans WHERE summary LIKE '%K53%'").all();
const ids = db.prepare("SELECT id, track, position FROM practice_questions WHERE track = 'k53' OR id LIKE 'k53%' ORDER BY position").all();
console.log(JSON.stringify({ q, a, p, ids }, null, 2));
EOF
