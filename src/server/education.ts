import { slugify } from "@/lib/text";
import type { SessionUser } from "./auth";
import { assertActive } from "./auth";
import { all, get, newId, run } from "./db";
import { AppError } from "./errors";
import { ensureReady } from "./init";
import { audit, rateLimit } from "./store";

export function anonymizeLearnerName(displayName: string | null | undefined, isMinor: boolean): string {
  if (isMinor) return "Learner";
  const name = (displayName || "").trim();
  return name || "Learner";
}

export function listPublishedSchools(): Array<Record<string, unknown>> {
  ensureReady();
  return all(
    `SELECT id, name, slug, description, contact_email, location_id, verification_status, status, created_at
     FROM schools WHERE status = 'published' AND deleted_at IS NULL ORDER BY name`,
  );
}

export function registerSchool(
  user: SessionUser,
  input: { name: string; description: string; contactEmail?: string; locationId?: string | null },
): { id: string; slug: string } {
  ensureReady();
  assertActive(user);
  if (input.name.trim().length < 2 || input.description.trim().length < 12) {
    throw new AppError(400, "Add the school name and a short description");
  }
  const id = newId();
  const base = slugify(input.name);
  let slug = base;
  let n = 2;
  while (get("SELECT id FROM schools WHERE slug = ?", slug)) {
    slug = `${base.slice(0, 60)}-${n++}`;
  }
  const stamp = new Date().toISOString();
  run(
    `INSERT INTO schools
      (id, owner_id, name, slug, description, contact_email, location_id, verification_status, status, created_at, updated_at, deleted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'unverified', 'pending', ?, ?, NULL)`,
    id,
    user.id,
    input.name.trim().slice(0, 160),
    slug,
    input.description.trim().slice(0, 4000),
    input.contactEmail?.trim() || null,
    input.locationId || null,
    stamp,
    stamp,
  );
  audit(user.id, "school.create", "school", id);
  return { id, slug };
}

export function listChallenges(): Array<Record<string, unknown>> {
  ensureReady();
  return all(
    `SELECT id, title, subject, cadence, grade_band, prompt, status, starts_at, ends_at, created_at
     FROM education_challenges WHERE status = 'published' ORDER BY created_at DESC`,
  );
}

function normalizeAnswer(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function attemptChallenge(user: SessionUser, challengeId: string, answer: string): { correct: boolean; id: string } {
  ensureReady();
  assertActive(user);
  const challenge = get<{ id: string; answer_key: string; status: string }>(
    "SELECT id, answer_key, status FROM education_challenges WHERE id = ?",
    challengeId,
  );
  if (!challenge || challenge.status !== "published") throw new AppError(404, "Challenge not found");
  const clean = answer.trim().slice(0, 500);
  if (clean.length < 1) throw new AppError(400, "Enter an answer");
  rateLimit(`edu-challenge:${user.id}`, 60, 60 * 60 * 1000);
  const correct = normalizeAnswer(clean) === normalizeAnswer(challenge.answer_key) ? 1 : 0;
  const id = newId();
  run(
    "INSERT INTO education_challenge_attempts (id, challenge_id, user_id, answer, correct, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    id,
    challengeId,
    user.id,
    clean,
    correct,
    new Date().toISOString(),
  );
  return { correct: correct === 1, id };
}

export function recordEducationGameScore(
  user: SessionUser,
  game: string,
  score: number,
  detail?: Record<string, unknown>,
): string {
  ensureReady();
  assertActive(user);
  const allowed = new Set(["math_battle", "spelling", "memory", "geography"]);
  if (!allowed.has(game)) throw new AppError(400, "Unknown education game");
  if (!Number.isInteger(score) || score < 0 || score > 1_000_000) throw new AppError(400, "Enter a score");
  rateLimit(`edu-game:${user.id}`, 60, 60 * 60 * 1000);
  const id = newId();
  run(
    "INSERT INTO education_game_scores (id, user_id, game, score, detail_json, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    id,
    user.id,
    game,
    score,
    detail ? JSON.stringify(detail) : null,
    new Date().toISOString(),
  );
  return id;
}

export function educationGameLeaders(
  game: string,
  viewerIsMinor = false,
): Array<{ score: number; name: string; created_at: string }> {
  ensureReady();
  const rows = all<{ score: number; name: string; is_minor: number; created_at: string }>(
    `SELECT g.score, p.display_name as name, u.is_minor, g.created_at
     FROM education_game_scores g
     JOIN profiles p ON p.user_id = g.user_id
     JOIN users u ON u.id = g.user_id
     WHERE g.game = ?
     ORDER BY g.score DESC, g.created_at ASC
     LIMIT 10`,
    game,
  );
  return rows.map((row) => ({
    score: row.score,
    name: viewerIsMinor || row.is_minor === 1 ? anonymizeLearnerName(row.name, true) : row.name,
    created_at: row.created_at,
  }));
}

export function gradeMathBattle(answers: Array<{ prompt: string; expected: number; given: number }>): { correct: number; total: number; score: number } {
  const total = answers.length;
  const correct = answers.filter((item) => Number(item.given) === Number(item.expected)).length;
  return { correct, total, score: correct * 10 };
}

export function mathBattleRound(): Array<{ prompt: string; expected: number }> {
  const items: Array<{ prompt: string; expected: number }> = [
    { prompt: "7 + 5", expected: 12 },
    { prompt: "9 × 3", expected: 27 },
    { prompt: "20 − 8", expected: 12 },
    { prompt: "16 ÷ 4", expected: 4 },
    { prompt: "11 + 14", expected: 25 },
  ];
  return items;
}
