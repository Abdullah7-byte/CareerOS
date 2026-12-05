import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { evaluateEvidence, inventory } from "../../src/lib/scoring/job-relevance";
import { examples, fixture, coverageCases } from "./cases";

// Run the exact archived scorer with its sole network import replaced in memory.
// Both versions receive the same synthetic requirement and proposed match.
const source = execFileSync("git", ["show", "a87e7fe:src/lib/scoring/job-relevance.ts"], {
  encoding: "utf8",
});
let legacyProposal: unknown;
const legacy = {
  exports: {} as {
    scoreJobRelevance: (
      r: unknown,
      j: string
    ) => Promise<{ totalScore: number; categories: { requiredSkills: { score: number } } }>;
  },
};
runInNewContext(
  ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText,
  {
    exports: legacy.exports,
    require: (name: string) => {
      assert.equal(name, "@/lib/ai/job-matcher");
      return { evaluateJobRelevance: async () => ({ success: true, data: legacyProposal }) };
    },
  }
);
type Counts = { tp: number; fp: number; tn: number; fn: number };
function count(c: Counts, predicted: boolean, actual: boolean) {
  if (actual) {
    if (predicted) c.tp++;
    else c.fn++;
  } else if (predicted) c.fp++;
  else c.tn++;
}
const metrics = (c: Counts) => ({
  ...c,
  precision: c.tp / (c.tp + c.fp),
  recall: c.tp / (c.tp + c.fn),
  fpr: c.fp / (c.fp + c.tn),
});
async function main() {
  const empty = { identified: [], matched: [] },
    maximum = { score: 5, details: "Synthetic maximum" };
  legacyProposal = {
    requiredSkills: { identified: ["React"], matched: ["React", "react", "REACT"] },
    preferredSkills: empty,
    qualifications: empty,
    responsibilities: maximum,
    overallRelevance: maximum,
  };
  assert.equal(
    (await legacy.exports.scoreJobRelevance(fixture(examples[0].row).resume, "Required: React")).totalScore,
    41
  );
  const unrelated = { ...fixture(examples[0].row).resume, skills: [{ skill: "Gardening" }] };
  legacyProposal = {
    requiredSkills: { identified: ["React"], matched: ["React"] },
    preferredSkills: empty,
    qualifications: empty,
    responsibilities: maximum,
    overallRelevance: maximum,
  };
  assert.equal(
    (await legacy.exports.scoreJobRelevance(unrelated, "Required: React and Redis")).totalScore,
    25
  );
  const omitted = { requirements: [{ id: "react", jobQuote: "Required: React and Redis", evidence: [] }] };
  assert.throws(() => evaluateEvidence(unrelated, "Required: React and Redis", omitted), {
    message: "extraction_incomplete",
  });
  let expectedItems = 0,
    omittedItemsRejected = 0;
  for (const [description, ids] of coverageCases) {
    const source = inventory(description);
    assert.deepEqual(
      source.map((r) => r.id),
      ids
    );
    expectedItems += ids.length;
    for (const omittedId of ids) {
      const proposal = {
        requirements: source
          .filter((r) => r.id !== omittedId)
          .map((r) => ({ id: r.id, jobQuote: r.job.quote, evidence: [] })),
      };
      assert.throws(() => evaluateEvidence(unrelated, description, proposal), {
        message: "extraction_incomplete",
      });
      omittedItemsRejected++;
    }
  }
  console.log(
    JSON.stringify({
      baselineDuplicateScore: 41,
      baselineUngroundedScore: 25,
      compoundDescriptions: coverageCases.length,
      expectedItems,
      omittedItemsRejected,
    })
  );
  for (const split of ["development", "held-out"]) {
    const before = { tp: 0, fp: 0, tn: 0, fn: 0 },
      after = { ...before };
    let exact = 0,
      repeat = 0,
      covered = 0;
    const timings: number[] = [];
    for (const { row } of examples.filter((s) => s.split === split)) {
      const [, term, , , cite, expected] = row;
      const { resume, job, proposal } = fixture(row);
      const empty = { identified: [], matched: [] },
        semantic = { score: 0, details: "Fixed synthetic baseline" };
      legacyProposal = {
        requiredSkills: { identified: [term], matched: cite ? [term] : [] },
        preferredSkills: empty,
        qualifications: empty,
        responsibilities: semantic,
        overallRelevance: semantic,
      };
      const old = await legacy.exports.scoreJobRelevance(resume, job);
      count(before, old.categories.requiredSkills.score > 0, expected === "supported");
      const start = performance.now();
      const report = evaluateEvidence(resume, job, proposal);
      timings.push(performance.now() - start);
      if (report.requirements[0].outcome === expected) exact++;
      const got = report.requirements[0].outcome === "supported";
      count(after, got, expected === "supported");
      covered += Number(
        inventory(job).length === 1 && report.requirements[0].id === proposal.requirements[0].id
      );
      repeat += Number(JSON.stringify(report) === JSON.stringify(evaluateEvidence(resume, job, proposal)));
    }
    timings.sort((a, b) => a - b);
    console.log(
      JSON.stringify({
        split,
        n: timings.length,
        old: metrics(before),
        current: metrics(after),
        fourWayCorrect: exact,
        inventoryCovered: covered,
        identicalReplays: repeat,
        evaluatorMs: {
          median: +timings[Math.floor(timings.length / 2)].toFixed(3),
          p95: +timings[Math.ceil(timings.length * 0.95) - 1].toFixed(3),
        },
        paidRequests: 0,
      })
    );
    const expected =
      split === "development" ? { tp: 14, fp: 0, tn: 21, fn: 0 } : { tp: 5, fp: 0, tn: 9, fn: 1 };
    assert.equal(after.fp, 0);
    assert.ok(after.tp >= expected.tp);
    assert.ok(after.fn <= expected.fn);
    assert.equal(repeat, timings.length);
    assert.equal(covered, timings.length);
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
