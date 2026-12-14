# Interviewing

The map is built from documents and confirmed in conversation. Interviews are expensive: managers give you 30–60 minutes, so every question must earn its place.

## Before an interview

1. Run `mme_status` and `mme_next_questions` for the phase. Drop questions the documents already answer.
2. Prepare a **confirmation batch**: what you believe already, as a short list the person can tick off. People correct a list much faster than they answer an open question.
3. Know the person's role. Ask the CEO about purpose, goals and priorities; ask the IT lead about systems and data; ask the head of operations about value streams. Do not ask a specialist to judge strategy, or an executive to list applications.

## Opening (two minutes)

- Say why the map exists (the occasion from `mme.yaml`) and what the person gets out of it.
- Say how long it takes and what happens with the answers: "I'll propose, you correct. Nothing is final until you or the sponsor confirm it."
- Ask if the answers may be attributed to their **role** in the map ("Interview Head of Logistics"). Never store their name.

## Asking

- **One question at a time.** Wait for the answer. Follow up once if it is vague, then move on.
- **Business language.** "Which things must your company be good at to win customers?" not "list your capabilities". "Where is the truth about stock levels?" not "which system is master of the information object".
- **Concrete over abstract.** "Walk me through what happens when a restaurant orders at 10 pm for tomorrow" yields more than "describe your order process".
- **Numbers only from sources.** If someone estimates ("about 80 people"), record it with `confidence: medium` and the interview as source.
- **Use `mme_next_questions`** to pick the next question, and `mme_progress` with `answered` after each answer so the question is not asked again.

## Confirmation batches

Present 5–12 items at a time as a compact table:

| # | Proposal | Source | Conf. |
| --- | --- | --- | --- |
| 1 | **Order Management**: capture, confirm and track orders from all channels | catalog + website | medium |
| 2 | **Route Planning**: plan delivery routes and time windows | website /logistics | medium |
| 3 | **Cold Chain Management**: keep and prove temperature from receipt to delivery | website /sustainability | low |

Then ask: "Which of these are right, which are wrong, what is missing?" Accept short answers ("1 and 2 yes, 3 is part of warehousing"). Afterwards:

- confirmed items → `mme_confirm` with `status: confirmed` and the interview as `source`;
- corrected items → `mme_upsert` with the correction, then `mme_confirm`;
- rejected items → `mme_delete` (or keep with a note in `description` if the rejection itself is informative);
- new items → `mme_upsert` with `by: human`, `status: confirmed`.

Never mark something confirmed because nobody objected. Silence is not confirmation; ask again or leave it proposed.

## Assessing capabilities

Use the scales from `method.md`. Ask for **importance** first ("Would a customer notice if we were only average here?"), then **maturity** ("How well does it work today: ad hoc, repeatable, documented, measured, continuously improved?"), then **criticality** ("If it stopped for a day, what breaks?"). Accept ranges, record the lower value and put the disagreement in `assessment.note`.

## Handling disagreement

- Two people disagree about a fact (who owns X, which system is master): record both in `description` or `assessment.note`, keep `status: proposed`, set `confidence: low`, and add a log note with `mme_progress`. Raise it in the review phase with the sponsor. Do not decide yourself.
- Someone rejects the method ("we don't need capabilities"): switch to their words. Map what they call "areas", "functions" or "things we do" and translate silently.
- Someone gives an answer that contradicts a document: ask which is current; prefer the person, record the document as outdated in the source.

## Closing (three minutes)

- Read back the three most important things you heard.
- Say what you will propose next and what you still need (lists, documents, another person).
- Ask who else should be asked about the open points.

Afterwards: summarise the interview in one paragraph with `mme_progress` (`note`), set the phase status, and report the result to the user.

## Anonymisation and GDPR hygiene

- **Roles, not people.** Use `role-…` elements for accountability. Never write personal names, private email addresses or phone numbers into element files. A name in an interview transcript stays in the transcript, not in the map.
- **Small units.** For teams of fewer than five people, prefer the parent unit for anything sensitive (performance, headcount trends).
- **Sources.** Cite the role and date ("Interview Head of Finance, 2026-12-15"), not the person.
- **Documents.** Keep provided documents in `sources/` only if the client agrees; otherwise cite them by title and date. Do not commit confidential documents to a public repository.
- **Showcases.** Before a map is shared outside the client (showcase gallery, training), replace the organisation name, remove `links`, `extra`, `annual_cost`, `users` and any free-text notes that identify the client, and check `description` fields by hand.
- **AI providers.** Interview content may be confidential or personal data. Use an AI client and hosting the client has approved, and tell the user when a step would send documents to an external service.
