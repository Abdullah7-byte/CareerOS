import { documented, documentedReport } from "@/app/engineering-lab/example";
import { evidenceOutcomeLabels } from "@/components/dashboard/application-evidence";
import { formatMatchScore } from "@/lib/utils";

const supported = documentedReport.requirements.find(row => row.outcome === "supported");
const matchPercent = formatMatchScore(documentedReport.score);

const previews = [
  {
    title: "Build your resume", caption: "Edit your experience and projects alongside a live document preview.",
    label: "Example resume for Abdullah, including his reporting service project",
    content: <><h4 className="text-center text-lg font-semibold">Abdullah</h4><p className="text-center text-text-secondary">Backend resume</p><hr className="my-4 border-border" /><p className="font-semibold">Reporting service</p><p>{documented.resume.summary}</p></>,
  },
  {
    title: "Review your match", caption: "After applying, see which job requirements your submitted resume supports.",
    label: `Platform Engineer example with ${matchPercent} requirement coverage. ${documented.resume.summary}`,
    content: <><h4 className="font-semibold">Platform Engineer</h4><div className="my-3 flex flex-wrap items-baseline justify-between gap-2 border-y border-border py-2">Requirement coverage <strong className="text-xl">{matchPercent}</strong></div>{supported && <p className="font-semibold">{supported.label} · {evidenceOutcomeLabels[supported.outcome]}</p>}<p>{documented.resume.summary}</p></>,
  },
  {
    title: "Review a submission", caption: "Open the resume version the candidate sent and decide the next hiring stage.",
    label: "Example submission from Abdullah for the Platform Engineer role",
    content: <><p className="text-text-secondary">Submitted resume</p><h4 className="text-lg font-semibold">Abdullah</h4><p>Backend resume</p><hr className="my-4 border-border" /><p className="font-semibold">Platform Engineer</p><p>Required: PostgreSQL and TypeScript.</p></>,
  },
];

export default function Features() {
  return (
    <section className="px-5 py-10 sm:px-10 lg:px-16">
      <div className="mx-auto max-w-6xl">
        <h2 className="text-3xl font-semibold tracking-tight sm:text-5xl">One system. Two clear paths.</h2>
        <div className="mt-6 grid divide-y divide-border border-y border-border sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          <div className="py-5 sm:pr-8"><h3 className="text-lg font-semibold">For candidates</h3><p className="mt-1 text-text-secondary">Build a resume, explore roles and track your applications.</p></div>
          <div className="py-5 sm:pl-8"><h3 className="text-lg font-semibold">For employers</h3><p className="mt-1 text-text-secondary">Publish openings, review submitted resumes and manage hiring stages.</p></div>
        </div>
        <p className="mt-8 text-sm font-medium text-text-secondary">Product previews · Example data</p>
        <div className="mt-3 grid gap-6 lg:grid-cols-3">
          {previews.map(story => <article key={story.title} className="min-w-0">
            <div role="img" aria-label={story.label} className="grid min-h-56 place-items-center rounded-lg border border-border bg-surface-elevated p-4 lg:min-h-60">
              <div className="w-full max-w-xs rounded-md border border-border bg-surface p-4 text-sm leading-5">{story.content}</div>
            </div>
            <h3 className="mt-4 text-lg font-semibold">{story.title}</h3>
            <p className="mt-1 max-w-prose text-sm leading-6 text-text-secondary">{story.caption}</p>
          </article>)}
        </div>
      </div>
    </section>
  );
}
