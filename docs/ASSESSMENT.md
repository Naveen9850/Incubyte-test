# Incubyte submission review

Review of the original Event Ticket Booking System assessment on 13 December 2026. This records readiness before submission. The assessment PDF remains the authority.

| Mandatory item | Evidence or action |
| --- | --- |
| Approved stack and persistent storage | Python, FastAPI, SQLAlchemy and file-backed SQLite. Confirmed stored paise and booking status from the isolated live file. |
| Authentication and authorization | Registration, JWT login, role enforcement and ownership checks passed. |
| Event management | All required fields, normalized unique codes, upcoming listing and five search dimensions are supported. Admin create, full update, seat addition and unbooked deletion passed. The [API notes](../README.md#api) explain inventory concurrency and history conflicts. |
| Booking rules | Positive integers, inventory bounds, event timing, owner-only cancellation, one-time restoration and historical pricing are covered in the [test report](TEST_REPORT.md). |
| React, HTML5, Tailwind and CSS | Customer and admin workflows, disabled booking, cancellation eligibility, mobile and desktop layouts checked. The start-time transition is covered by an automated test. |
| Craftsmanship and Git | Separate test, fix and refactor commits are visible. Some earlier commits lack separate RED steps. Preserve the original evidence and be ready to explain those exceptions. |
| README, setup, screenshots and test report | [README](../README.md) links seven live captures and the verification results. |
| AI disclosure and interview | Review the README's **My AI Usage** for accuracy, add any other tools and personal observations, and be ready to explain one suggestion, its risks and the checks performed. |
| Raw AI history | Incomplete. Follow the export checks below before committing records. |
| Fresh, original submission | First commit `cd1e9ea` is dated 12 December 2026 at 17:54:08 IST. The author must establish that this followed receipt and confirm the repository was created for this assessment. Git dates alone cannot establish originality. |
| Delivery | Pending. Choose a public GitHub repository link or a verified Git bundle after final approval. A deployed application is optional. |

## Export checks

Three local GitHub Copilot JSON exports contain 33, 37 and 45 requests. Their request IDs are cumulative, with 45 distinct IDs in total. Retain the original exports. The latest request timestamp is 13 December at 12:13:07 IST, earlier than `37085d2`, `5fae74a`, `ecc4eca` and `e408210`. Check for later sessions or another tool covering this work. A timestamp alone does not establish whether a particular commit used AI.

No ChatGPT or OpenAI Codex transcripts or public share links were found under `prompts/`. Include this complete Codex conversation through final submission preparation and all other assessment sessions from any tool used. Verify whether separate ChatGPT sessions contributed. If a tool cannot store or export history, save a complete verbatim conversation and identify the tool. Do not summarize, reformat, merge or reconstruct conversations.

Local paths and JWT configuration assignments appear in the Copilot exports. Review privately before staging. The PDF allows redaction only of credentials, personal information and local paths. A matching assignment may be a test value or a placeholder. Never publish actual secrets. Git line-ending conversion is disabled for `prompts/**`.

## Attribution audit

At application revision `b041f71` there were 52 commits.

- 20 OpenAI Codex commits had recognized trailers with the PDF's two blank lines.
- 25 earlier GitHub Copilot trailers were recognized by Git but had one blank line. The PDF specifies two.
- `c18e6f6`, `6eb44fe` and `88a362c` mention Copilot in the subject rather than a separate trailer.
- `37085d2`, `5fae74a`, `ecc4eca` and `e408210` have no trailer. Confirm tool use for each before assigning credit.

For strict formatting compliance, confirm actual contributors against the exports, obtain explicit approval for a history change, preserve a private backup and correct only message formatting and verified attribution. Retain authorship, dates, chronology and file trees. Recheck trailers, compare the resulting source tree and refresh documentation references to changed hashes. An explanatory note alone cannot supply missing per-commit trailers. No existing commit was rewritten in this review.

## Delivery after approval

Confirm every intended file, including exports, is tracked. Review every branch and tag before creating a bundle because `--all` includes their histories. From the repository root, replace the example filename with the applicant's full name.

```sh
git status --short
git ls-files prompts screenshots
git bundle create "Your Full Name.bundle" --all
git bundle verify "Your Full Name.bundle"
```

Use the assessment submission channel for the selected option. The PDF text shows a placeholder for the bundle upload link. Obtain the actual destination from the invitation if choosing that route.
