// Run with: npm test
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Semester, StudyEvent, Universe } from "./types.ts";
import { classesOn, countdownLabel, currentSemester, daysBetween, nextClass, upcomingExams } from "./study.ts";

const t = "2026-11-01T00:00:00.000Z";
const sem = (id: string, startsOn: string, endsOn: string): Semester => ({ id, name: id, startsOn, endsOn, createdAt: t, updatedAt: t });
const subject = (id: string, semesterId: string | null, type: Universe["type"] = "subject"): Universe => ({
  id,
  type,
  name: id,
  description: "",
  icon: "book-open",
  color: "#000",
  code: "",
  teacher: "",
  room: "",
  semesterId,
  createdAt: t,
  updatedAt: t,
});
const cls = (id: string, spaceId: string, weekday: number, startTime: string, endTime: string): StudyEvent => ({
  id,
  spaceId,
  kind: "class",
  title: "",
  weekday,
  date: null,
  startTime,
  endTime,
  location: "",
  notes: "",
  createdAt: t,
  updatedAt: t,
});
const exam = (id: string, date: string, startTime: string | null = null): StudyEvent => ({
  ...cls(id, "se", 0, "09:00", "12:00"),
  kind: "exam",
  weekday: null,
  date,
  startTime,
  endTime: null,
});

const term = sem("t1", "2026-11-02", "2027-02-26");
const semesters = { t1: term };
const universes = { se: subject("se", "t1"), stat: subject("stat", null), proj: subject("proj", null, "project") };
// 2026-11-30 is a Monday
const events = [
  cls("se-mon", "se", 1, "13:00", "16:00"),
  cls("stat-mon", "stat", 1, "09:00", "10:30"),
  cls("proj-mon", "proj", 1, "08:00", "09:00"),
  cls("se-thu", "se", 4, "09:00", "12:00"),
];

describe("dates", () => {
  it("counts days and labels them", () => {
    assert.equal(daysBetween("2026-11-29", "2026-12-04"), 5);
    assert.equal(daysBetween("2026-12-31", "2027-01-01"), 1);
    assert.equal(countdownLabel(0), "Today");
    assert.equal(countdownLabel(1), "Tomorrow");
    assert.equal(countdownLabel(5), "In 5 days");
  });
});

describe("currentSemester", () => {
  const later = sem("t2", "2027-03-15", "2027-07-01");
  it("picks the one containing today", () => assert.equal(currentSemester([later, term], "2026-12-10")?.id, "t1"));
  it("falls back to the next one", () => assert.equal(currentSemester([later, term], "2027-03-01")?.id, "t2"));
  it("then the latest finished one", () => assert.equal(currentSemester([term], "2027-05-01")?.id, "t1"));
  it("none", () => assert.equal(currentSemester([], "2027-05-01"), null));
});

describe("classesOn", () => {
  it("lists Monday classes of subjects only, earliest first", () => {
    assert.deepEqual(
      classesOn("2026-11-30", events, universes, semesters).map((o) => o.event.id),
      ["stat-mon", "se-mon"],
    );
  });
  it("skips subjects outside their semester", () => {
    // Monday after the term ends: SE has no class, Stat (no semester) still does
    assert.deepEqual(
      classesOn("2027-03-01", events, universes, semesters).map((o) => o.event.id),
      ["stat-mon"],
    );
  });
});

describe("nextClass", () => {
  it("later today", () => assert.equal(nextClass("se", events, universes, semesters, "2026-11-30", "10:00")?.event.id, "se-mon"));
  it("after today's has ended, goes to Thursday", () => {
    const n = nextClass("se", events, universes, semesters, "2026-11-30", "16:30");
    assert.equal(n?.event.id, "se-thu");
    assert.equal(n?.date, "2026-12-03");
  });
  it("none without classes", () => assert.equal(nextClass("nope", events, universes, semesters, "2026-11-30", "10:00"), null));
});

describe("upcomingExams", () => {
  const exams = [exam("final", "2027-02-20"), exam("mid", "2026-12-15", "09:00"), exam("old", "2026-11-10")];
  it("soonest first, past ones dropped", () => assert.deepEqual(upcomingExams(exams, "2026-11-29").map((e) => e.id), ["mid", "final"]));
  it("within a window", () => assert.deepEqual(upcomingExams(exams, "2026-11-29", 21).map((e) => e.id), ["mid"]));
});
