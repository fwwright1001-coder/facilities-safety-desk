# Tags in comments and test names

Many comments in the code and many test names carry a short tag, for example `gate-18`, `[plat-05]` or `wiring-608`. A tag is the number of one finding from a review of the app. The review lists are kept outside this repository. The comment or the test beside a tag says what the finding was. So a tag is needed for one thing only: search the repository for it to find the places that belong together.

The word "guard" after a tag, as in `[gate-09 guard]`, marks a test for something a repair must not change.

The first word of a tag names the part of the app.

## Tags with two digits

Rows of the review list of November 28, 2026.

| Tag | Part of the app |
| --- | --- |
| `gate-` | The assistant's rules before any search: guides, refusals and the order of the steps |
| `check-` | The check of the model's answer |
| `search-` | Search by keyword and by meaning |
| `source-` | The Source library: upload, and cutting a document into passages |
| `auth-` | Sign-in, roles, sessions and accounts |
| `rec-` | Incident reports: form, import, register, charts, export |
| `priv-` | Privacy and data handling |
| `plat-` | The platform: database, settings, errors, backup, deployment |
| `page-` | The pages: accessibility, messages, states |
| `docs-` | The tests, and whether the documents match the code |

## Tags with three digits

Findings of the audit of November 29 and 30, 2026.

| Tag | Part of the app |
| --- | --- |
| `answers-` | How a reply is chosen: the rules before the model, the answer check after it, the prepared guides, and what is sent to the model |
| `rag-` | Search by keyword and by meaning, the stored embeddings, and how documents are cut into passages |
| `database-` | Migrations, queries and transactions, record storage, backup and restore |
| `wiring-` | The request routes, sign-in and access rules, and the settings and documents that must match the code |
| `efficiency-` | The work done for each question, caching, page weight, import and export speed |
| `cost-` | How model use and its cost are recorded, what a manager sees of them, and the settings that limit spending |
| `robustness-` | Bad or very large input, failed requests, and whether the tests and checks prove what they claim |
| `safety-` | Attacks on the assistant's rules, the emergency sentence, hidden characters and request limits, and who sees question logs |
| `ux-` | The screens: layout, keyboard use, forms, charts, sign-in pages, contrast and sizes |

## Other tags

| Tag | Meaning |
| --- | --- |
| `ws3-` | The planned safety tasks, for example `ws3-2a` |
| `wave2-` | Late findings of the same audit (November 30, 2026) |
| `org-` | Findings on the documents (December 1, 2026): `org-05` is the README, `org-06` the deployment guide |
| `ux-01` | One finding of December 1, 2026, on the New report page, like `org-`. It has two digits and is not a row of the November 28 list |
| `slow-path` | Slow answers: one deadline for every outside wait of a question (November 30, 2026) |
| `hidden-marks` | Invisible and look-alike characters are removed before every fixed rule (night of November 30 to December 1, 2026) |
| `home-` | The Safety assistant as the first page after sign-in (the same night) |

A few tags have no number. `[guard]` alone marks a test for something that must not change; the top of its file names the finding or the task. `[home guard]` belongs to `home-`. `[priv-embed]` belongs to one privacy repair: a question about one person is not sent to the embeddings service.

## Tests for findings that are still open

Most tests for these findings are in the scripts `test:backlog`, `test:backlog-ui` and `test:backlog-db`. A test for a finding that is still open fails until the finding is repaired. The root `README.md` gives the counts under "Checks".
