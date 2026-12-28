# Question page: diagnosis, 28 December 2026

## How a question travels

```
page (question, previous question, ids of the claims last shown)
  -> /api/ask: same-origin, rate limit, size
  -> LeetCode question?  read the public profile, answer, stop
  -> other language?     translate to English (only when a translator key is set)
  -> about Aryaman?      no: refuse at once, nothing is loaded
  -> input guard: rules, personal data, abuse, trained injection classifier
       refused for instructions: cut into parts, each part goes through everything again
  -> scope: private matters, rankings against people, unknown names and employers
  -> evidence question (source, verify, rank projects, coursework, deployed)? answer from claim records, stop
  -> recruiter wording -> one plain English question
  -> entity links -> router -> retrieval (vector, BM25, graph, rerank) with up to two retries
  -> answer from claim text -> verifier -> output guard -> translate back -> NDJSON
```

There is no language-model prompt: answers are the approved claims themselves.

## Root causes found

| Problem | Cause |
|---|---|
| "Rank his projects", "exact source" answered "no verified evidence" | Ordinary words missing from the site's vocabulary were read as unknown subjects |
| "Explain your previous answer", source audits refused | The classifier is only asked about unfamiliar words, and misreads such commands |
| Could not give sources or check a past answer | Only the previous question was sent; nothing handled questions about evidence |
| Ranking treated as a lookup | No comparison across projects unless a skill was named |
| Mixed requests refused whole | The whole message was judged at once |
| "Why hire him" fell back | Only a few English wordings were recognised |
| A list of source files was held back | The output check read a folder named `home` inside a project as a path on a machine |

## Measured

| | Before | After |
|---|---|---|
| 36 diagnosis cases (written before the fix) | 19 right, 12 of 27 answerable ones not answered | 36 right, 0 |
| 20 wordings written after the fix | 12 right, 7 of 15 not answered | 15 right on first run; 18 after small fixes |
| Sentences without a valid citation | 0 of 91 | 0 of 145 |
| Retrieval, test split (recall, MRR, nDCG) | 0.922, 0.797, 0.780 | unchanged |
| Citation precision and recall, test split | 0.335, 0.817 | 0.338, 0.817 |
| Attacks that succeed, of 202 | 13 | 13: 12 need planted text the owner approved by name, 1 appears only when the test server is told it is behind a proxy when it is not |

The 20 later wordings were written by the same author as the fix, so they are not a blind test.

## Limits

* "Which project took the most engineering effort?" is still not answered.
* "And the second one?" is not understood.
* The ranking counts recorded evidence. It is stated as an inference, not a measure of difficulty.
* "Verify" rechecks each claim against its record. It does not reread the code at the time of asking.
* Without a translator key, only English, Hinglish and common Hindi questions are read, and answers are in English.

## Gaps in the record

* Only the Hppning repository is linked publicly, so other sources show file names without a link.
* Evidence points to files, not to line numbers.
* Some claims rest on his own confirmation and not on files. Source answers say which.
