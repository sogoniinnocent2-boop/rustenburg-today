import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { before, test } from "node:test";
import { loadUser, registerAccount, verifyEmail, type SessionUser } from "../src/server/auth";
import { createRecord, publishRecord } from "../src/server/city";
import { practiceSet } from "../src/server/commercial";
import { get, run } from "../src/server/db";
import {
  createHomework,
  decideTutorBooking,
  getMyHomeworkSubmission,
  getPublishedSchoolBySlug,
  listHomework,
  listHomeworkSubmissions,
  recordEducationGameScore,
  registerSchool,
  requestTutorBooking,
  reviewHomework,
  submitHomework,
  updateSchoolAnnouncement,
} from "../src/server/education";
import { AppError } from "../src/server/errors";
import { analyticsSnapshot } from "../src/server/finance";
import { useTestDatabase } from "../src/server/init";
import { grantRole } from "../src/server/permissions";
import { logPageView } from "../src/server/store";

function account(prefix: string, year = "1990-01-01", guardian = false): SessionUser {
  const email = `${prefix}-${Math.random().toString(16).slice(2)}@example.com`;
  const created = registerAccount({
    email,
    password: "password123",
    displayName: prefix,
    dateOfBirth: year,
    acceptedTerms: true,
    guardianConsent: guardian,
    locale: "en",
    ip: email,
  });
  verifyEmail(created.verifyToken);
  const user = loadUser(created.userId);
  if (!user) throw new Error("missing user");
  return user;
}

let owner: SessionUser;
let adult: SessionUser;
let tutor: SessionUser;
let minor: SessionUser;
let admin: SessionUser;

before(() => {
  useTestDatabase(fs.mkdtempSync(path.join(os.tmpdir(), "rt-edu-tutors-")));
  owner = account("school-owner");
  adult = account("adult-learner");
  tutor = account("tutor-owner");
  minor = account("minor-learner", "2012-03-01", true);
  admin = account("edu-admin");
  grantRole(admin.id, "administrator");
  admin = loadUser(admin.id)!;
  grantRole(tutor.id, "service_provider");
  tutor = loadUser(tutor.id)!;
});

test("published school profile supports owner announcement edits", () => {
  const created = registerSchool(owner, {
    name: "Tlhabane Learning Hub",
    description: "A community school profile for education hub tests in Rustenburg.",
    contactEmail: "hub@example.com",
  });
  run("UPDATE schools SET status = 'published', updated_at = ? WHERE id = ?", new Date().toISOString(), created.id);
  const school = getPublishedSchoolBySlug(created.slug);
  assert.ok(school);
  assert.equal(String(school?.name), "Tlhabane Learning Hub");
  updateSchoolAnnouncement(owner, created.id, "Sports day on Friday. Practice tools only — not an official exam.");
  const updated = getPublishedSchoolBySlug(created.slug);
  assert.match(String(updated?.announcement || ""), /Sports day/i);
  assert.throws(
    () => updateSchoolAnnouncement(adult, created.id, "Outsider announcement"),
    (error: unknown) => error instanceof AppError && error.status === 403,
  );
  updateSchoolAnnouncement(admin, created.id, "Admin note for the public school page.");
  assert.match(String(getPublishedSchoolBySlug(created.slug)?.announcement || ""), /Admin note/i);
});

test("tutor booking requests block minors and accept adult-to-adult", () => {
  const providerId = createRecord(tutor, "service", {
    name: "Rustenburg Maths Tutor",
    service_type: "tutoring",
    description: "Published tutoring profile used only for booking request tests.",
    phone: "0140000000",
  });
  publishRecord(admin, "service", providerId);

  assert.throws(
    () =>
      requestTutorBooking(minor, {
        tutorUserId: tutor.id,
        subject: "Maths",
        mode: "online",
        message: "Please help with grade 8 algebra this week.",
      }),
    (error: unknown) => error instanceof AppError && error.status === 403 && /under 18/i.test(error.message),
  );

  const bookingId = requestTutorBooking(adult, {
    tutorUserId: tutor.id,
    subject: "Maths",
    mode: "in_person",
    message: "Looking for two sessions before exams.",
  });
  const row = get<{ status: string; mode: string; subject: string }>(
    "SELECT status, mode, subject FROM tutor_booking_requests WHERE id = ?",
    bookingId,
  );
  assert.equal(row?.status, "pending");
  assert.equal(row?.mode, "in_person");
  assert.equal(row?.subject, "Maths");
  decideTutorBooking(tutor, bookingId, true);
  assert.equal(get<{ status: string }>("SELECT status FROM tutor_booking_requests WHERE id = ?", bookingId)?.status, "accepted");
});

test("spelling practice track has questions and game scores record", () => {
  const spelling = practiceSet("spelling");
  assert.ok(spelling.length >= 2);
  assert.ok(spelling.some((item) => item.id === "spell-necessary" || item.id === "spell-stay"));
  const id = recordEducationGameScore(adult, "spelling", 30, { correct: 3, total: spelling.length });
  assert.equal(get<{ game: string; score: number }>("SELECT game, score FROM education_game_scores WHERE id = ?", id)?.game, "spelling");
});

test("logPageView events count in analyticsSnapshot", () => {
  logPageView("/my", adult.id);
  logPageView("/education", adult.id);
  logPageView("/cart", adult.id);
  logPageView("/plans", adult.id);
  const snap = analyticsSnapshot(admin);
  assert.equal(snap.available, true);
  assert.ok(snap.pageViews7Days >= 4);
  assert.ok(snap.pageViews30Days >= 4);
  assert.ok(snap.last7Days.some((row) => row.event_name === "page_view" && row.count >= 4));
});

test("school homework allows minor submit and keeps review scores private", () => {
  const created = registerSchool(owner, {
    name: "Boitekong Practice School",
    description: "School profile used to cover homework submit and private review scores.",
  });
  run("UPDATE schools SET status = 'published', updated_at = ? WHERE id = ?", new Date().toISOString(), created.id);

  assert.throws(
    () =>
      createHomework(adult, {
        schoolId: created.id,
        title: "Outsider task",
        subject: "Maths",
        body: "This outsider should not create homework for the school.",
        status: "published",
      }),
    (error: unknown) => error instanceof AppError && error.status === 403,
  );

  const draftId = createHomework(owner, {
    schoolId: created.id,
    title: "Draft only",
    subject: "English",
    body: "Draft homework should stay hidden from public learners.",
    status: "draft",
  });
  assert.equal(listHomework(created.id).some((row) => row.id === draftId), false);
  assert.ok(listHomework(created.id, owner).some((row) => row.id === draftId));

  const homeworkId = createHomework(owner, {
    schoolId: created.id,
    title: "Spelling practice",
    subject: "English",
    body: "Write five sentences using platinum vocabulary. Practice only — not an official exam.",
    status: "published",
  });
  assert.ok(listHomework(created.id).some((row) => row.id === homeworkId));

  const submissionId = submitHomework(minor, homeworkId, "Platinum is mined near Rustenburg.");
  const mine = getMyHomeworkSubmission(minor, homeworkId);
  assert.equal(mine?.status, "submitted");
  assert.equal(mine?.score, null);

  reviewHomework(owner, submissionId, 88);
  assert.equal(getMyHomeworkSubmission(minor, homeworkId)?.score, 88);
  assert.equal(getMyHomeworkSubmission(minor, homeworkId)?.status, "reviewed");

  const ownerView = listHomeworkSubmissions(owner, homeworkId);
  assert.equal(ownerView.length, 1);
  assert.equal(Number(ownerView[0].score), 88);
  assert.equal(String(ownerView[0].display_name), "Learner");

  assert.throws(
    () => listHomeworkSubmissions(adult, homeworkId),
    (error: unknown) => error instanceof AppError && error.status === 403,
  );
  assert.throws(
    () => reviewHomework(adult, submissionId, 10),
    (error: unknown) => error instanceof AppError && error.status === 403,
  );

  const publicRows = listHomework(created.id);
  for (const row of publicRows) {
    assert.equal("score" in row, false);
    assert.ok(!("submissions" in row));
  }
});
