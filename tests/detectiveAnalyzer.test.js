import { it, expect } from "vitest";
import {
  analyzeCodeIssues,
  generateDetectiveChallenges,
} from "../src/utils/detectiveAnalyzer";
import { sampleGraph } from "../src/data/sampleGraph";
it.each([
  ["def f(a):\n    return a/0", "Division"],
  ["unused = 4", "Unused"],
  ["try:\n    pass\nexcept:\n    pass", "Bare"],
  ["eval(x)", "Dynamic"],
  ["try {} catch(e) {}", "Empty"],
])("flags %s", (s, t) =>
  expect(
    analyzeCodeIssues(t === "Empty" ? "a.js" : "a.py", s).some((i) =>
      i.title.includes(t),
    ),
  ).toBe(true),
);
it("handles healthy code", () =>
  expect(analyzeCodeIssues("a.py", "def square(a):\n    return a*a")).toEqual(
    [],
  ));
it("builds playable quizzes", () => {
  const q = generateDetectiveChallenges(sampleGraph);
  expect(q.length).toBeGreaterThanOrEqual(3);
  expect(q.every((x) => x.options[x.answerIndex] && x.targetLine >= 1)).toBe(
    true,
  );
});
it("ignores literals and trailing comments", () =>
  expect(
    analyzeCodeIssues(
      "a.py",
      'def clean():\n    return "eval(1) / 0" # exec(x)',
    ),
  ).toEqual([]));
it("offers a bug hunt on the sample", () =>
  expect(
    generateDetectiveChallenges(sampleGraph).some((q) => q.kind === "bug"),
  ).toBe(true));
