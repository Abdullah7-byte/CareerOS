# Product decisions

## Application match measures documented coverage

CareerOS stores up to 25 points and displays a whole percentage using `100 × score / 25`. The `documented-coverage/1` rubric gives each explicitly required item weight 2, each preferred item weight 1, and each other stated requirement weight 1. A canonical item appears once at its strongest stated priority. Absent categories contribute no weight. A scored report can legitimately contain zero points. Insufficient job detail has a null score.

The provider proposes citations. Application code validates the job inventory, each complete résumé field and the surrounding context. Only supported evidence earns weight. An omitted source requirement withholds the entire score. Hiring decisions remain with the employer.

## Submission and analysis have separate outcomes

The application, job description, selected résumé and pending work commit together. Candidates can leave after confirmation. PostgreSQL tracks bounded attempts and reserves quota before the worker contacts the provider. A current claim is required to write the score and its audit event. This reuses the existing database and avoids a second queue service.

Each new result belongs to its submitted documents. Historical values keep their original meaning. When a historical application has no snapshot, the résumé viewer identifies its current linked copy. [Architecture and migration details](docs/engineering-lab.md)
