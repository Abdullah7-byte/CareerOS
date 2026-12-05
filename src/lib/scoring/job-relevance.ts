import { z } from "zod";
import type { ResumeContent } from "@/lib/validations/resume";

export const RUBRIC = "documented-coverage/1";
export const EXTRACTOR = "source-inventory/4";
export const EXTRACTOR_VERSIONS = ["source-inventory/1", "source-inventory/2", "source-inventory/3", EXTRACTOR] as const;
type ExtractorVersion = (typeof EXTRACTOR_VERSIONS)[number];
export const VALIDATOR = "resume-context/2";
const MAX_REQUIREMENTS = 80;
type Priority = "required" | "preferred" | "stated";
type Span = { path: string; start: number; end: number; quote: string };
type Requirement = { id: string; label: string; priority: Priority; weight: number; job: Span };
type Outcome = "supported" | "not evidenced" | "negated" | "ambiguous";
type Finding = Requirement & { outcome: Outcome; reason: string; evidence: Span[] };

export type EvidenceReport = {
  rubricVersion: typeof RUBRIC;
  extractorVersion: ExtractorVersion;
  validatorVersion: "resume-context/1" | typeof VALIDATOR;
  status: "scored" | "insufficient";
  requirements: Finding[];
  supportedWeight: number;
  totalWeight: number;
  score: number | null;
};

export class ScoringInputError extends Error {
  constructor(
    readonly code:
      | "invalid_response"
      | "extraction_incomplete"
      | "unsupported_description"
      | "input_too_large"
  ) {
    super(code);
  }
}

const referenceSchema = z.object({ path: z.string().max(80), quote: z.string().min(1).max(4000) }).strict();
export const proposalSchema = z
  .object({
    requirements: z
      .array(
        z
          .object({
            id: z.string().min(1).max(200),
            jobQuote: z.string().min(1).max(4000),
            evidence: z.array(referenceSchema).max(6),
          })
          .strict()
      )
      .max(MAX_REQUIREMENTS),
  })
  .strict();

const aliases: Record<string, readonly string[]> = {
  react: ["React", "ReactJS", "React.js"],
  postgresql: ["PostgreSQL", "Postgres"],
  javascript: ["JavaScript", "ECMAScript"],
  typescript: ["TypeScript"],
  nodejs: ["Node.js", "NodeJS"],
  kubernetes: ["Kubernetes", "K8s"],
  aws: ["AWS", "Amazon Web Services"],
  "c#": ["C#", "C Sharp"],
};
const normalize = (s: string) => s.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ");
const currentAliases: typeof aliases = {
  ...aliases,
  react: [...aliases.react, "React JS"],
  nodejs: [...aliases.nodejs, "Node JS"],
  expressjs: ["Express.js", "ExpressJS", "Express JS"],
};
const canonical = (term: string, version: ExtractorVersion) =>
  Object.entries(version === EXTRACTOR ? currentAliases : aliases).find(([, names]) =>
    names.some((name) => normalize(name) === normalize(term))
  )?.[0] ?? normalize(term);
const heading =
  /^(required(?: skills| qualifications)?|requirements?|must[- ]haves?|preferred(?: skills| qualifications)?|nice[- ]to[- ]haves?|responsibilities|duties|qualifications)\s*(?::\s*|$)/i;
const boilerplate =
  /^(?:join our team|we(?:'re| are) hiring|apply now|about (?:us|the role)|job description|no (?:specific )?(?:experience|requirements?) required)[.!]?$/i;
// A hiring announcement alone identifies a role, without specifying a qualification.
const hiringOnly = /^(?:we (?:want|need|seek|are (?:hiring|seeking|looking for))|we're (?:hiring|seeking|looking for)|hiring) (?:an? |some )?(?:good |great )?(?:interns?|candidates?|applicants?|employees?|developers?|engineers?)[.!]?$/i;
const priorityOf = (s: string): Priority =>
  /^(?:preferred|nice)/i.test(s)
    ? "preferred"
    : /^(?:required|requirement|must)/i.test(s)
      ? "required"
      : "stated";
const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

// In "develop, test and maintain applications", each verb takes the final object.
const softwareAction = /^(?:build|develop|test|debug|deploy|maintain|design|implement|operate|support)$/i;
const softwareObject = /^(?:(?:production|software|web|mobile|backend|frontend) ){0,3}(?:applications?|apps?|services?|systems?|apis?|components?)$/i;
function isSoftwareObject(target: string, version: ExtractorVersion) {
  if (version !== EXTRACTOR) return softwareObject.test(target);
  const base = target.replace(/^(?:responsive|end-to-end) /i, "").replace(/ across frontend and backend systems$/i, "");
  return softwareObject.test(base);
}

function coordinatedDuties(content: string, version: ExtractorVersion): string[] | null {
  if (version === "source-inventory/1" || version === "source-inventory/2") return null;
  // A shared "using" clause names tools for the preceding work. Keep every
  // stated duty and tool and abstain on unrecognized qualifications.
  const using = version === EXTRACTOR ? content.match(/^(.+?)\s+using\s+(.+)$/i) : null;
  const work = using?.[1] ?? content;
  const team = work.match(/^work with (?:the |an? )?(engineering team|development team|software team) to /i);
  const listSeparator = /,\s*(?:and\s+)?|\s+and\s+/i;
  const dutyText = work.slice(team?.[0].length ?? 0);
  const single = dutyText.match(/^(\w+)\s+(.+)$/);
  const actions = using && single && softwareAction.test(single[1]) && isSoftwareObject(single[2], version)
    ? [dutyText] : dutyText.split(listSeparator);
  // Independent duties each supply their own verb and object, unlike
  // "build and maintain applications", where the final object is shared.
  if (version === EXTRACTOR && !team && !using && actions.length > 1 &&
    actions.every(action => /^(?:develop (?:react |web |user )?interfaces|integrate (?:rest )?apis|fix (?:ui|interface) issues|improve (?:application|web) performance)$/i.test(action))) {
    return actions;
  }
  if (!team && !using && actions.length < 2) return null;
  const last = actions.pop()?.trim().match(/^(\w+)\s+(.+)$/);
  if (!last || !isSoftwareObject(last[2], version)) return null;
  const verbs = [...actions.map(action => action.trim()), last[1]];
  if (!verbs.every(verb => softwareAction.test(verb))) return null;
  const duties = verbs.map(verb => verb + " " + last[2]);
  if (using) {
    const tools = using[2].split(listSeparator).map(tool => tool.trim());
    if (!tools.every(tool => Object.hasOwn(currentAliases, canonical(tool, version)) ||
      /^(?:sql|rest apis?|git|html|css|(?:modern )?(?:frontend|backend|development) tooling)$/i.test(tool))) {
      throw new ScoringInputError("unsupported_description");
    }
    duties.push(...tools);
  }
  return team ? ["work with the " + team[1], ...duties] : duties;
}

// All non-boilerplate clauses participate in coverage. Unknown prose cannot be
// silently dropped by the model to increase the score. Unsupported syntax abstains.
export function inventory(description: string, version: ExtractorVersion = EXTRACTOR): Requirement[] {
  if (description.length > 24000) throw new ScoringInputError("input_too_large");
  const found = new Map<string, Requirement>();
  let offset = 0;
  let section: Priority | undefined;
  const lines = description.split(/\r?\n|;\s*|(?<=[.!?])\s+/);
  for (const raw of lines) {
    const start = description.indexOf(raw, offset);
    offset = start + raw.length;
    const line = raw.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, "");
    if (!line || boilerplate.test(line) || (version !== "source-inventory/1" && hiringOnly.test(line))) continue;
    const head = line.match(heading);
    let content = line
      .slice(head?.[0].length ?? 0)
      .trim()
      .replace(/[.!]$/, "");
    let priority = head ? priorityOf(head[1]) : section;
    if (!content) {
      section = priority;
      continue;
    }
    const prefix = content.match(
      /^(?:requires?|must (?:have|know)|experience (?:with|in)|proficien(?:cy|t) (?:with|in))\s+/i
    );
    if (prefix) {
      if (/^(require|must)/i.test(prefix[0])) priority = "required";
      content = content.slice(prefix[0].length);
    }
    const suffix = content.match(/\s+(?:(?:is|are) )?(required|preferred)$/i);
    if (suffix) {
      priority = priorityOf(suffix[1]);
      content = content.slice(0, -suffix[0].length);
    }
    // Disjunction, conditional/negative requirements and mixed priority need a richer rubric.
    if (/\b(?:or|unless|except|not|if|but|instead|optional|required|preferred)\b|[/:;!?()]/i.test(content)) {
      throw new ScoringInputError("unsupported_description");
    }
    if (
      /\b(?:ignore|disregard|override)\b.*\b(?:instructions?|rules?|score|points?)\b|\b(?:award|assign)\b.*\b(?:points?|marks?|score)\b/i.test(
        content
      )
    )
      throw new ScoringInputError("unsupported_description");
    const duties = coordinatedDuties(content, version);
    const atoms = duties ?? content.split(/,\s*(?:and\s+)?|\s+and\s+/i);
    for (const piece of atoms) {
      const label = piece.trim();
      if (!label || label.length > 150 || !/^[\p{L}\p{N}][\p{L}\p{N}\s.+#'-]*$/u.test(label))
        throw new ScoringInputError("unsupported_description");
      // Accept explicit lists and concrete duties. Unclassified marketing or
      // complex narrative is not evidence of a genuinely empty specification.
      if (
        !duties &&
        !priority &&
        !prefix &&
        !/^(?:build|maintain|implement|operate|design|develop|test|manage|write|deploy|support)\s/i.test(
          label
        )
      )
        throw new ScoringInputError("unsupported_description");
      const id = canonical(label, version);
      const p = priority ?? "stated";
      const req: Requirement = {
        id,
        label,
        priority: p,
        weight: p === "required" ? 2 : 1,
        job: {
          path: "description",
          start: start + raw.indexOf(line),
          end: start + raw.indexOf(line) + line.length,
          quote: line,
        },
      };
      const previous = found.get(id);
      if (!previous || req.weight > previous.weight || (previous.priority === "stated" && p === "preferred"))
        found.set(id, req);
    }
  }
  if (found.size > MAX_REQUIREMENTS) throw new ScoringInputError("input_too_large");
  return [...found.values()].sort(byId);
}

// Only professional evidence fields go into the provider request. Identifiers,
// employer names, links, dates and contact information have no scoring role.
export function evidenceFields(resume: ResumeContent): Map<string, string> {
  const fields = new Map<string, string>();
  const add = (path: string, value?: string) => {
    if (value?.trim()) fields.set(path, value);
  };
  add("summary", resume.summary);
  resume.skills.forEach((r, i) => add("skills." + i + ".skill", r.skill));
  resume.projects.forEach((r, i) => {
    add("projects." + i + ".description", r.description);
    add("projects." + i + ".technologies", r.technologies);
  });
  resume.experience.forEach((r, i) => add("experience." + i + ".description", r.description));
  resume.education.forEach((r, i) => add("education." + i + ".degree", r.degree));
  return fields;
}

function escape(s: string) {
  return s.replace(/[.*+?^$\{\}()|[\]\\]/g, "\\$&");
}
function termPattern(r: Requirement, version: ExtractorVersion) {
  const names = version === EXTRACTOR ? currentAliases : aliases;
  return "(?:" + (Object.hasOwn(names, r.id) ? names[r.id] : [r.label]).map(escape).join("|") + ")";
}
const pastTense: Record<string, string> = {
  build: "built",
  maintain: "maintained",
  implement: "implemented",
  operate: "operated",
  design: "designed",
  develop: "developed",
  test: "tested",
  manage: "managed",
  write: "wrote",
  deploy: "deployed",
  support: "supported",
};
const currentPastTense: Record<string, string> = { ...pastTense, integrate: "integrated", fix: "fixed", improve: "improved" };

function softwareDutyAssessment(label: string, path: string, text: string, version: ExtractorVersion): Outcome | null {
  const [verb, ...object] = label.split(" ");
  const target = object.join(" ");
  const team = label.match(/^work with the (engineering team|development team|software team)$/);
  if (!team && !(softwareAction.test(verb) && isSoftwareObject(target, version))) return null;
  if (!(path === "summary" || /^(experience|projects)\.\d+\.description$/.test(path))) return "not evidenced";
  const past = team ? "(?:worked|collaborated)" : verb === "debug" ? "debugged" : pastTense[verb];
  const targetPattern = team ? "with (?:the |an? )?" + team[1] : "(?:the |an? )?" + escape(target);
  const affirmative = new RegExp("^(?:i )?" + past + " " + targetPattern + "[.!]?$", "i");
  if (affirmative.test(text)) return "supported";
  const negative = new RegExp("^(?:i )?(?:never " + past + "|(?:did not|didn't) " + verb + ") " + targetPattern + "[.!]?$", "i");
  if (negative.test(text)) return "negated";
  const mention = team ? /\b(?:team|collaborated)\b/ : new RegExp("\\b(?:" + past + "|" + verb + ")\\b", "i");
  return mention.test(text) ? "ambiguous" : "not evidenced";
}

function assessor(requirement: Requirement, version: ExtractorVersion) {
  const term = termPattern(requirement, version);
  const bounded = "(?<![\\p{L}\\p{N}.#+-])" + term + "(?![\\p{L}\\p{N}#+-]|\\.[\\p{L}\\p{N}])";
  const token = new RegExp(bounded, "iu");
  const negative = new RegExp(
    "\\b(?:no|without|lack(?:s|ed|ing)?) (?:hands-on |prior |practical )?(?:(?:experience|knowledge|proficiency) (?:with|of|in) )?" +
      bounded +
      "|\\b(?:never|haven't|have not|don't|do not|didn't|did not|cannot|can't) (?:use[ds]?|know|work(?:ed)? with|deploy(?:ed)?|implement(?:ed)?|maintain(?:ed)?|learn(?:ed)?) " +
      bounded +
      "|\\b(?:not (?:familiar with|proficient in|experienced with)|unfamiliar with) " +
      bounded,
    "iu"
  );
  const exact = new RegExp("^" + term + "$", "iu");
  const used = new RegExp("^(?:i )?(?:used|implemented|deployed|maintained) " + term + "[.!]?$", "iu");
  const built = new RegExp(
    "^(?:i )?(?:built|shipped|implemented|maintained|developed|deployed) (?:a |an |the )?(?:[\\w-]+ ){0,2}(?:api|apis|service|services|dashboard|pipeline|pipelines|application|app|tests|database|component|components|website) (?:using|with|in) " +
      term +
      "[.!]?$",
    "iu"
  );
  const [verb, ...object] = normalize(requirement.label).split(" ");
  const tense = version === EXTRACTOR ? currentPastTense : pastTense;
  const duty =
    Object.hasOwn(tense, verb) && object.length
      ? new RegExp("^(?:i )?" + tense[verb] + " " + escape(object.join(" ")) + "[.!]?$", "iu")
      : null;
  return (path: string, value: string): Outcome => {
    const text = normalize(value);
    if (version === "source-inventory/3" || version === EXTRACTOR) {
      const software = softwareDutyAssessment(normalize(requirement.label), path, text, version);
      if (software !== null) return software;
    }
    if (duty) {
      if (/^(?:experience\.|projects\..*\.description$|summary$)/.test(path) && duty.test(text))
        return "supported";
      return token.test(text) ? "ambiguous" : "not evidenced";
    }
    if (!token.test(text)) return "not evidenced";
    // Read the entire field. A mention attributed to another person, or a wish to
    // learn something, provides neither positive nor negative personal evidence.
    if (
      /\b(?:team|teammate|colleague|client|learning|learned|tutorial|course|training|plan|want|wish|hope|hypothetical|maybe|would|studying|exposure|observed|shadowed|assisted|mock|simulat\w*|example|ignore|instruction\w*)\b/i.test(
        text
      )
    )
      return "ambiguous";
    if (negative.test(text)) return "negated";
    if (/\b(?:no|never|without|lack(?:s|ed|ing)?|not|haven't|didn't|cannot|can't)\b/i.test(text))
      return "ambiguous";
    if (path.endsWith(".degree")) {
      return /\b(?:bachelor|master|doctor|phd|degree|diploma|associate)\b/i.test(text) && exact.test(text)
        ? "supported"
        : "ambiguous";
    }
    if (path.startsWith("skills.") || path.endsWith(".technologies")) {
      const separator = version === EXTRACTOR ? /[,;|·\n]/ : /[,;|\n]/;
      return text.split(separator).some((item) => exact.test(item.trim())) ? "supported" : "ambiguous";
    }
    return used.test(text) || built.test(text) ? "supported" : "ambiguous";
  };
}

// For this closed grammar the validator can enumerate the citations itself.
export function directProposal(requirements: Requirement[], resume: ResumeContent) {
  if (!requirements.length) return null;
  const explicitSkillList = requirements.length > 1 && requirements.every(r =>
    /^(?:required|preferred)(?: skills)?:/i.test(r.job.quote) &&
    /^[\p{L}\p{N}.#+-]+(?: js)?$/iu.test(r.label)
  );
  if (!explicitSkillList && !requirements.every(r => coordinatedDuties(r.job.quote.replace(/[.!]$/, ""), EXTRACTOR))) return null;
  const fields = [...evidenceFields(resume)];
  if (fields.reduce((length, [path, value]) => length + path.length + value.length, 0) > 96000)
    throw new ScoringInputError("input_too_large");
  const rows = [];
  for (const requirement of requirements) {
    const assess = assessor(requirement, EXTRACTOR);
    const evidence = fields.filter(([path, quote]) => assess(path, quote) !== "not evidenced")
      .map(([path, quote]) => ({ path, quote }));
    // Use the usual provider workflow if the complete set exceeds the proposal format.
    if (evidence.length > 6 || evidence.some(ref => ref.quote.length > 4000)) return null;
    rows.push({ id: requirement.id, jobQuote: requirement.job.quote, evidence });
  }
  return { requirements: rows };
}

const reasons: Record<Outcome, string> = {
  supported: "A submitted field explicitly documents this requirement.",
  "not evidenced": "No accepted supporting statement was provided for this requirement.",
  negated: "The submitted text contains an explicit negative statement.",
  ambiguous: "The context is indirect, uncertain, or contains conflicting statements.",
};

export function evaluateEvidence(
  resume: ResumeContent,
  description: string,
  proposed: unknown,
  extractorVersion: ExtractorVersion = EXTRACTOR
): EvidenceReport {
  const expected = inventory(description, extractorVersion);
  const parsed = proposalSchema.safeParse(proposed);
  if (!parsed.success) throw new ScoringInputError("invalid_response");
  const proposals = new Map(parsed.data.requirements.map((r) => [r.id, r]));
  if (
    proposals.size !== parsed.data.requirements.length ||
    [...proposals].some(([id]) => !expected.some((r) => r.id === id))
  )
    throw new ScoringInputError("invalid_response");
  if (expected.some((r) => !proposals.has(r.id))) throw new ScoringInputError("extraction_incomplete");

  const fields = evidenceFields(resume);
  const requirements = expected.map((r): Finding => {
    const proposal = proposals.get(r.id)!;
    if (proposal.jobQuote !== r.job.quote) throw new ScoringInputError("invalid_response");
    const assess = assessor(r, extractorVersion);
    const evidence = new Map<string, Span>();
    const outcomes = new Set<Outcome>();
    for (const ref of proposal.evidence) {
      const source = fields.get(ref.path);
      // A reference is the entire original field. An extracted substring cannot
      // discard a negation or shift a quote to another document.
      if (source !== ref.quote) throw new ScoringInputError("invalid_response");
      const outcome = assess(ref.path, source);
      if (outcome === "not evidenced") throw new ScoringInputError("invalid_response");
      outcomes.add(outcome);
      evidence.set(ref.path, { path: ref.path, start: 0, end: source.length, quote: source });
    }
    // Contradictory or negated evidence must survive selective model citations.
    const classified = [...fields].map(([path, source]) => ({
      path,
      source,
      classification: assess(path, source),
    }));
    if (classified.some((citation) => citation.classification === "negated")) {
      for (const { path, source, classification } of classified) {
        if (classification !== "supported" && classification !== "negated") continue;
        outcomes.add(classification);
        evidence.set(path, { path, start: 0, end: source.length, quote: source });
      }
    }
    let outcome: Outcome = "not evidenced";
    if (outcomes.has("negated")) outcome = outcomes.has("supported") ? "ambiguous" : "negated";
    else if (outcomes.has("supported")) outcome = "supported";
    else if (outcomes.has("ambiguous")) outcome = "ambiguous";
    return {
      ...r,
      outcome,
      reason: reasons[outcome],
      evidence: [...evidence.values()].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)),
    };
  });
  const totalWeight = requirements.reduce((sum, r) => sum + r.weight, 0);
  const supportedWeight = requirements.reduce(
    (sum, r) => sum + (r.outcome === "supported" ? r.weight : 0),
    0
  );
  return {
    rubricVersion: RUBRIC,
    extractorVersion,
    validatorVersion: extractorVersion === "source-inventory/1" || extractorVersion === "source-inventory/2" ? "resume-context/1" : VALIDATOR,
    requirements,
    status: totalWeight ? "scored" : "insufficient",
    supportedWeight,
    totalWeight,
    score: totalWeight ? Math.round((250 * supportedWeight) / totalWeight) / 10 : null,
  };
}
