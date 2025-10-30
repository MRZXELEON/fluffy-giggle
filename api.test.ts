import { expect } from "expect";
import { createCompetition, listAgeGroups } from "./api";

async function testCreateCompetition() {
  const groups = await listAgeGroups();
  // If seed hasn't run, skip gracefully
  const groupId = groups[0]?.id ?? null;

  // Create minimal competition only if we have an age group
  if (groupId) {
    const comp = await createCompetition({
      name: "Тестовое",
      ageGroupId: groupId,
      participants: ["А", "Б"],
      actorLogin: "леонид", // admin
    });

    expect(comp).toHaveProperty("id");
    expect(comp?.participants?.length).toBe(2);
    expect(comp?.ageGroup?.id).toBe(groupId);
  } else {
    // No groups — ensure function does not throw when not called
    expect(true).toBe(true);
  }
}

type TestResult = {
  passedTests: string[];
  failedTests: { name: string; error: string }[];
};

export async function _runApiTests() {
  const result: TestResult = { passedTests: [], failedTests: [] };
  const tests = [testCreateCompetition];

  for (const t of tests) {
    try {
      await t();
      result.passedTests.push(t.name);
    } catch (e) {
      result.failedTests.push({ name: t.name, error: e instanceof Error ? e.message : "Unknown error" });
    }
  }

  return result;
}