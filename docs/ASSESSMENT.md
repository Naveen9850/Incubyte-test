# Incubyte submission review

Review of the original Event Ticket Booking System assessment on 13 December 2026. This records readiness before submission. The assessment PDF remains the authority.

| Mandatory item | Evidence or action |
| --- | --- |
| Approved stack and persistent storage | Python, FastAPI, SQLAlchemy and file-backed SQLite. Confirmed stored paise and booking status from the isolated live file. |
| Authentication and authorization | Registration, JWT login, role enforcement and ownership checks passed. |
| Event management | All required fields, normalized unique codes, upcoming listing and five search dimensions are supported. Admin create, full update, seat addition and unbooked deletion passed. The [API notes](../README.md#api) explain inventory concurrency and history conflicts. |
| Booking rules | Positive integers, inventory bounds, event timing, owner-only cancellation, one-time restoration and historical pricing are covered in the [test report](TEST_REPORT.md). |
| React, HTML5, Tailwind and CSS | Customer and admin workflows, disabled booking, cancellation eligibility, mobile and desktop layouts checked. The start-time transition is covered by an automated test. |
| Craftsmanship and Git | Separate test, fix and refactor commits are visible. Some earlier commits lack separate RED steps. The test report identifies those exceptions. |
| README, setup, screenshots and test report | [README](../README.md) links seven live captures and the verification results. |
| AI disclosure and interview | The author approved the personal reflection in [My AI Usage](../README.md#my-ai-usage). It describes Copilot, ChatGPT and Codex contributions. Be ready to explain these decisions during the interview. |
| Raw AI history | Every assessment session must be included. Check completeness and privacy before packaging. |
| Fresh, original submission | The developer confirms this repository was created exclusively for this assessment and the assessment was received before the first commit, `fb76580`, on 12 December 2026 at 17:54:08 IST. |
| Delivery | Private Git bundle selected. A public repository and live deployment are unnecessary for this route. |

## Attribution verification

The 54 historical commits through `43d7e62` have 55 Git-recognized co-author trailers. GitHub Copilot appears on 29 commits, ChatGPT on four and OpenAI Codex on 22. Each trailer block follows two blank lines.

- The correction retained existing Copilot credit, adjusting whitespace on 25 commits and moving inline credits into trailers on `a66b039`, `f16c173` and `c29ae1f`.
- The developer confirmed Copilot generated the characterization tests in `db440cd` and ChatGPT assisted with review and verification. Both are credited.
- ChatGPT contributed the database constraint in `622f000`, the migration and regression test in `e0578bb`, and connection cleanup in `feedc43`.
- Each corrected commit was compared with its original. File trees, author and committer identities, timestamps, order and corresponding parent relationships matched. No test or implementation was moved to another commit. Later submission documents have their own attribution.

## Conversation and delivery checks

The three Copilot exports have 33, 37 and 45 requests with cumulative IDs, representing 45 distinct requests. Overlap alone cannot demonstrate that every session was exported. Preserve each tool's native records. Redactions are limited to credentials, personal information and local file paths. If a tool cannot export or store a conversation, the assessment permits a complete verbatim copy that identifies the tool.

Before packaging, verify that the final commit includes the reviewed Copilot, ChatGPT and Codex records under `prompts/`. Keep the original private backups separate. Use a fresh submission checkout with only the intended local branch, since `--all` includes other references in a development repository. Run these commands **only in that isolated checkout** after the export review.

```sh
git status --short
git for-each-ref --format="%(refname)"
git ls-files prompts screenshots
git bundle create Naveen-Mustipalli.bundle --all
git bundle verify Naveen-Mustipalli.bundle
git bundle list-heads Naveen-Mustipalli.bundle
```

Confirm the bundle contains only the intended master branch and its HEAD, restore it into an empty directory and compare its tip, file tree and conversation files against the approved checkout. Submit through the private channel in the invitation. The supplied PDF contains a placeholder for the upload destination.
