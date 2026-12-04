import { slugify } from "@/lib/text";
import type { SessionUser } from "./auth";
import { assertActive, loadUser } from "./auth";
import { all, get, newId, run } from "./db";
import { AppError } from "./errors";
import { ensureReady } from "./init";
import { hasPermission } from "./permissions";
import { audit, rateLimit } from "./store";

export function anonymizeLearnerName(displayName: string | null | undefined, isMinor: boolean): string {
  if (isMinor) return "Learner";
  const name = (displayName || "").trim();
  return name || "Learner";
}

export function listPublishedSchools(): Array<Record<string, unknown>> {
  ensureReady();
  return all(
    `SELECT id, name, slug, description, announcement, contact_email, location_id, verification_status, status, created_at
     FROM schools WHERE status = 'published' AND deleted_at IS NULL ORDER BY name`,
  );
}

export function getPublishedSchoolBySlug(slug: string): Record<string, unknown> | null {
  ensureReady();
  return (
    get<Record<string, unknown>>(
      `SELECT id, owner_id, name, slug, description, announcement, contact_email, location_id, verification_status, status, created_at, updated_at
       FROM schools WHERE slug = ? AND status = 'published' AND deleted_at IS NULL`,
      slug,
    ) ?? null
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

export function updateSchoolAnnouncement(user: SessionUser, schoolId: string, announcement: string): void {
  ensureReady();
  assertActive(user);
  const school = get<{ id: string; owner_id: string; status: string }>(
    "SELECT id, owner_id, status FROM schools WHERE id = ? AND deleted_at IS NULL",
    schoolId,
  );
  if (!school) throw new AppError(404, "School not found");
  const canEdit = school.owner_id === user.id || hasPermission(user.id, "admin.access");
  if (!canEdit) throw new AppError(403, "Only the school owner or an administrator can edit this announcement");
  if (school.status !== "published" && school.owner_id === user.id && !hasPermission(user.id, "admin.access")) {
    throw new AppError(400, "Publish the school profile before posting an announcement");
  }
  const clean = announcement.trim().slice(0, 4000);
  run("UPDATE schools SET announcement = ?, updated_at = ? WHERE id = ?", clean || null, new Date().toISOString(), schoolId);
  audit(user.id, "school.announcement", "school", schoolId);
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

function issueEducationCertificate(userId: string, challengeId: string): string {
  const existing = get<{ code: string }>(
    "SELECT code FROM education_certificates WHERE user_id = ? AND challenge_id = ?",
    userId,
    challengeId,
  );
  if (existing) return existing.code;
  const code = `RT-EDU-${new Date().getFullYear()}-${newId().slice(0, 8).toUpperCase()}`;
  run(
    "INSERT INTO education_certificates (id, user_id, challenge_id, code, created_at) VALUES (?, ?, ?, ?, ?)",
    newId(),
    userId,
    challengeId,
    code,
    new Date().toISOString(),
  );
  return code;
}

export function attemptChallenge(
  user: SessionUser,
  challengeId: string,
  answer: string,
): { correct: boolean; id: string; certificateCode?: string } {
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
  const stamp = new Date().toISOString();
  run(
    "INSERT INTO education_challenge_attempts (id, challenge_id, user_id, answer, correct, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    id,
    challengeId,
    user.id,
    clean,
    correct,
    stamp,
  );
  if (correct !== 1) return { correct: false, id };
  const certificateCode = issueEducationCertificate(user.id, challengeId);
  return { correct: true, id, certificateCode };
}

/** Own certificates for the education page. Minor display names are anonymized. */
export function listEducationCertificates(userId: string): Array<{
  id: string;
  code: string;
  challenge_id: string;
  challenge_title: string;
  created_at: string;
  display_name: string;
}> {
  ensureReady();
  const rows = all<{
    id: string;
    code: string;
    challenge_id: string;
    challenge_title: string;
    created_at: string;
    display_name: string;
    is_minor: number;
  }>(
    `SELECT c.id, c.code, c.challenge_id, ch.title as challenge_title, c.created_at,
            p.display_name, u.is_minor
     FROM education_certificates c
     JOIN education_challenges ch ON ch.id = c.challenge_id
     JOIN users u ON u.id = c.user_id
     JOIN profiles p ON p.user_id = c.user_id
     WHERE c.user_id = ?
     ORDER BY c.created_at DESC`,
    userId,
  );
  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    challenge_id: row.challenge_id,
    challenge_title: row.challenge_title,
    created_at: row.created_at,
    display_name: anonymizeLearnerName(row.display_name, row.is_minor === 1),
  }));
}

export function recordEducationGameScore(
  user: SessionUser,
  game: string,
  score: number,
  detail?: Record<string, unknown>,
): string {
  ensureReady();
  assertActive(user);
  const allowed = new Set(["math_battle", "spelling", "memory", "geography", "typing", "coding"]);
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

export function typingPrompt(): string {
  return "Rustenburg is known as the platinum city of North West South Africa.";
}

/** Grades a typing round by character match against the fixed prompt; optional seconds yield a WPM figure. */
export function gradeTypingChallenge(
  typed: string,
  seconds?: number,
): { score: number; accuracyPct: number; wpm: number; correct: number; total: number } {
  const prompt = typingPrompt();
  const given = typed.slice(0, 2000);
  let correct = 0;
  const total = prompt.length;
  for (let i = 0; i < total; i++) {
    if (given[i] === prompt[i]) correct++;
  }
  const accuracyPct = total ? Math.round((correct / total) * 100) : 0;
  const secs = Number.isFinite(seconds) && seconds && seconds > 0 ? Math.min(Math.floor(seconds), 3600) : 0;
  const words = given.trim() ? given.trim().split(/\s+/).length : 0;
  const wpm = secs > 0 ? Math.max(0, Math.round((words / secs) * 60)) : 0;
  const score = Math.min(1_000_000, accuracyPct * 10 + Math.min(wpm, 200));
  return { score, accuracyPct, wpm, correct, total };
}

/** Curated original RT career cards for school-leaving paths. Not scraped and not admissions advice. */
export type CareerPathCard = {
  slug: string;
  title: string;
  summary: string;
  nextSteps: string;
};

export function listCareerPaths(): CareerPathCard[] {
  return [
    {
      slug: "artisan",
      title: "Artisan and trade skills",
      summary:
        "Electricians, welders, fitters and similar trades remain in demand around mines, workshops and local contractors in the North West.",
      nextSteps:
        "Look for SETA-linked apprenticeships, TVET college programmes, and employer learnerships. Confirm registration requirements with the relevant trade body before paying fees.",
    },
    {
      slug: "nursing",
      title: "Nursing and care work",
      summary:
        "Clinics and hospitals need nurses, enrolled nurses and support care workers. Entry routes differ by qualification level.",
      nextSteps:
        "Check SANC-recognised training providers and public nursing college intake windows. This page does not list seats or guarantee placement.",
    },
    {
      slug: "teaching",
      title: "Teaching",
      summary:
        "Schools need teachers across foundation, intermediate and FET phases. Bursaries sometimes support education degrees when published by funders.",
      nextSteps:
        "Compare B.Ed and PGCE routes through universities or colleges. Use Jobs bursary listings on this site only when a real listing is published — nothing is invented here.",
    },
    {
      slug: "mining-safety",
      title: "Mining and workplace safety",
      summary:
        "Rustenburg’s mining economy needs safety officers, underground support roles and compliance-minded supervisors.",
      nextSteps:
        "Ask employers about learnerships and MHSA-related certificates. Always verify training providers; fake certificates put people at risk.",
    },
    {
      slug: "entrepreneurship",
      title: "Entrepreneurship and small business",
      summary:
        "Many school leavers start with informal trade, service work or a registered micro-enterprise rather than a degree.",
      nextSteps:
        "Use free business registration guidance, local incubators and the marketplace tools on Rustenburg Today once you are ready to list honestly.",
    },
  ];
}

/** Loads the seeded coding practice set (variables / loops). Options only — answers stay server-side. */
export function codingChallengeSet(): Array<{ id: string; prompt: string; options: string[]; note: string }> {
  ensureReady();
  return all<{ id: string; prompt: string; options_json: string; note: string }>(
    "SELECT id, prompt, options_json, note FROM practice_questions WHERE track = 'coding' ORDER BY position",
  ).map((row) => ({
    id: row.id,
    prompt: row.prompt,
    options: JSON.parse(row.options_json) as string[],
    note: row.note,
  }));
}

/** Server-side grading for the coding multiple-choice set. Score is 10 points per correct answer. */
export function gradeCodingChallenge(answers: number[]): { correct: number; total: number; score: number } {
  ensureReady();
  const questions = all<{ correct_index: number }>(
    "SELECT correct_index FROM practice_questions WHERE track = 'coding' ORDER BY position",
  );
  if (!questions.length) throw new AppError(404, "No coding practice questions are on file");
  if (answers.length !== questions.length) throw new AppError(400, "Answer every coding question");
  const correct = questions.filter((question, index) => answers[index] === question.correct_index).length;
  return { correct, total: questions.length, score: correct * 10 };
}

export type TutorBookingMode = "online" | "in_person";

export function listBookableTutors(): Array<Record<string, unknown>> {
  ensureReady();
  return all(
    `SELECT id, owner_id, name, description, phone
     FROM service_providers
     WHERE service_type = 'tutoring' AND status = 'published' AND deleted_at IS NULL
     ORDER BY name`,
  );
}

export function requestTutorBooking(
  user: SessionUser,
  input: { tutorUserId: string; subject: string; mode: string; message: string },
): string {
  ensureReady();
  assertActive(user);
  if (user.isMinor) throw new AppError(403, "Tutor booking requests are not available on accounts under 18");
  const tutor = loadUser(input.tutorUserId);
  if (!tutor || tutor.status !== "active") throw new AppError(404, "Tutor not found");
  if (tutor.isMinor) throw new AppError(403, "Tutor booking requests are not available when either account is under 18");
  if (tutor.id === user.id) throw new AppError(400, "You cannot book yourself");
  const published = get(
    `SELECT id FROM service_providers
     WHERE owner_id = ? AND service_type = 'tutoring' AND status = 'published' AND deleted_at IS NULL`,
    tutor.id,
  );
  if (!published) throw new AppError(404, "No published tutor profile was found for that account");
  const mode = input.mode === "online" || input.mode === "in_person" ? input.mode : "";
  if (!mode) throw new AppError(400, "Choose online or in person");
  const subject = input.subject.trim().slice(0, 120);
  const message = input.message.trim().slice(0, 2000);
  if (subject.length < 2) throw new AppError(400, "Add a subject");
  if (message.length < 8) throw new AppError(400, "Write a short booking message");
  rateLimit(`tutor-book:${user.id}`, 20, 60 * 60 * 1000);
  const id = newId();
  run(
    `INSERT INTO tutor_booking_requests
      (id, tutor_user_id, requester_id, subject, mode, message, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`,
    id,
    tutor.id,
    user.id,
    subject,
    mode,
    message,
    new Date().toISOString(),
  );
  audit(user.id, "tutor.booking.request", "tutor_booking", id);
  return id;
}

export function decideTutorBooking(user: SessionUser, bookingId: string, accept: boolean): void {
  ensureReady();
  assertActive(user);
  if (user.isMinor) throw new AppError(403, "Tutor booking decisions are not available on accounts under 18");
  const row = get<{ id: string; tutor_user_id: string; status: string }>(
    "SELECT id, tutor_user_id, status FROM tutor_booking_requests WHERE id = ?",
    bookingId,
  );
  if (!row || row.status !== "pending") throw new AppError(404, "Booking request not found");
  if (row.tutor_user_id !== user.id && !hasPermission(user.id, "admin.access")) {
    throw new AppError(403, "Only the tutor can accept or decline this request");
  }
  run("UPDATE tutor_booking_requests SET status = ? WHERE id = ?", accept ? "accepted" : "declined", bookingId);
  audit(user.id, accept ? "tutor.booking.accept" : "tutor.booking.decline", "tutor_booking", bookingId);
}

function assertSchoolOwnerOrAdmin(user: SessionUser, schoolId: string): { id: string; owner_id: string; status: string } {
  const school = get<{ id: string; owner_id: string; status: string }>(
    "SELECT id, owner_id, status FROM schools WHERE id = ? AND deleted_at IS NULL",
    schoolId,
  );
  if (!school) throw new AppError(404, "School not found");
  if (school.owner_id !== user.id && !hasPermission(user.id, "admin.access")) {
    throw new AppError(403, "Only the school owner or an administrator can manage homework");
  }
  return school;
}

export function createHomework(
  user: SessionUser,
  input: { schoolId: string; title: string; subject: string; body: string; dueAt?: string | null; status?: "published" | "draft" },
): string {
  ensureReady();
  assertActive(user);
  assertSchoolOwnerOrAdmin(user, input.schoolId);
  const title = input.title.trim().slice(0, 160);
  const subject = input.subject.trim().slice(0, 80);
  const body = input.body.trim().slice(0, 8000);
  if (title.length < 2) throw new AppError(400, "Add a homework title");
  if (subject.length < 2) throw new AppError(400, "Add a subject");
  if (body.length < 8) throw new AppError(400, "Add homework instructions");
  const status = input.status === "published" ? "published" : "draft";
  const dueAt = input.dueAt?.trim() ? input.dueAt.trim().slice(0, 40) : null;
  const id = newId();
  run(
    `INSERT INTO school_homework
      (id, school_id, title, subject, due_at, body, created_by, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    input.schoolId,
    title,
    subject,
    dueAt,
    body,
    user.id,
    status,
    new Date().toISOString(),
  );
  audit(user.id, "school.homework.create", "school_homework", id);
  return id;
}

/** Lists homework for a school. Drafts are visible only to the school owner or an admin. Scores are never listed here. */
export function listHomework(schoolId: string, viewer?: SessionUser | null): Array<Record<string, unknown>> {
  ensureReady();
  const school = get<{ id: string; owner_id: string }>("SELECT id, owner_id FROM schools WHERE id = ? AND deleted_at IS NULL", schoolId);
  if (!school) return [];
  const canSeeDrafts =
    Boolean(viewer) && (school.owner_id === viewer!.id || hasPermission(viewer!.id, "admin.access"));
  if (canSeeDrafts) {
    return all(
      `SELECT id, school_id, title, subject, due_at, body, created_by, status, created_at
       FROM school_homework WHERE school_id = ? ORDER BY created_at DESC`,
      schoolId,
    );
  }
  return all(
    `SELECT id, school_id, title, subject, due_at, body, created_by, status, created_at
     FROM school_homework WHERE school_id = ? AND status = 'published' ORDER BY created_at DESC`,
    schoolId,
  );
}

export function submitHomework(user: SessionUser, homeworkId: string, answer: string): string {
  ensureReady();
  assertActive(user);
  const homework = get<{ id: string; school_id: string; status: string }>(
    "SELECT id, school_id, status FROM school_homework WHERE id = ?",
    homeworkId,
  );
  if (!homework || homework.status !== "published") throw new AppError(404, "Homework not found");
  const school = get(
    "SELECT id FROM schools WHERE id = ? AND status = 'published' AND deleted_at IS NULL",
    homework.school_id,
  );
  if (!school) throw new AppError(404, "School not found");
  const clean = answer.trim().slice(0, 8000);
  if (clean.length < 1) throw new AppError(400, "Enter your answer");
  rateLimit(`homework-submit:${user.id}`, 40, 60 * 60 * 1000);
  const existing = get<{ id: string }>(
    "SELECT id FROM school_homework_submissions WHERE homework_id = ? AND user_id = ?",
    homeworkId,
    user.id,
  );
  if (existing) {
    run(
      "UPDATE school_homework_submissions SET answer = ?, status = 'submitted', score = NULL WHERE id = ?",
      clean,
      existing.id,
    );
    audit(user.id, "school.homework.resubmit", "school_homework_submission", existing.id);
    return existing.id;
  }
  const id = newId();
  run(
    `INSERT INTO school_homework_submissions
      (id, homework_id, user_id, answer, status, score, created_at)
     VALUES (?, ?, ?, ?, 'submitted', NULL, ?)`,
    id,
    homeworkId,
    user.id,
    clean,
    new Date().toISOString(),
  );
  audit(user.id, "school.homework.submit", "school_homework_submission", id);
  return id;
}

/** Owner/admin review. Scores stay private to the school owner/admin and the submitter. */
export function reviewHomework(user: SessionUser, submissionId: string, score: number): void {
  ensureReady();
  assertActive(user);
  const row = get<{ id: string; homework_id: string; school_id: string }>(
    `SELECT s.id, s.homework_id, h.school_id
     FROM school_homework_submissions s
     JOIN school_homework h ON h.id = s.homework_id
     WHERE s.id = ?`,
    submissionId,
  );
  if (!row) throw new AppError(404, "Submission not found");
  assertSchoolOwnerOrAdmin(user, row.school_id);
  if (!Number.isInteger(score) || score < 0 || score > 100) throw new AppError(400, "Enter a whole-number score from 0 to 100");
  run("UPDATE school_homework_submissions SET status = 'reviewed', score = ? WHERE id = ?", score, submissionId);
  audit(user.id, "school.homework.review", "school_homework_submission", submissionId, { score });
}

/** Submissions with scores — school owner/admin only. Never expose publicly. */
export function listHomeworkSubmissions(user: SessionUser, homeworkId: string): Array<Record<string, unknown>> {
  ensureReady();
  assertActive(user);
  const homework = get<{ id: string; school_id: string }>("SELECT id, school_id FROM school_homework WHERE id = ?", homeworkId);
  if (!homework) throw new AppError(404, "Homework not found");
  assertSchoolOwnerOrAdmin(user, homework.school_id);
  const rows = all<{
    id: string;
    homework_id: string;
    user_id: string;
    answer: string;
    status: string;
    score: number | null;
    created_at: string;
    display_name: string;
    is_minor: number;
  }>(
    `SELECT s.id, s.homework_id, s.user_id, s.answer, s.status, s.score, s.created_at, p.display_name, u.is_minor
     FROM school_homework_submissions s
     JOIN profiles p ON p.user_id = s.user_id
     JOIN users u ON u.id = s.user_id
     WHERE s.homework_id = ?
     ORDER BY s.created_at DESC`,
    homeworkId,
  );
  return rows.map((row) => ({
    ...row,
    display_name: anonymizeLearnerName(row.display_name, row.is_minor === 1),
  }));
}

/** Own submission including private score when reviewed. */
export function getMyHomeworkSubmission(user: SessionUser, homeworkId: string): Record<string, unknown> | null {
  ensureReady();
  assertActive(user);
  return (
    get<Record<string, unknown>>(
      `SELECT id, homework_id, user_id, answer, status, score, created_at
       FROM school_homework_submissions WHERE homework_id = ? AND user_id = ?`,
      homeworkId,
      user.id,
    ) ?? null
  );
}
