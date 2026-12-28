# Strategy implementation matrix

All numbers here come from `npm run rag:eval` on index `11d2532c6193` (97 claims, Node v22.24.0, a 4-core cloud container). The raw output is in [results/benchmark.json](results/benchmark.json). Latency depends on the machine; the site's host will differ.

## Status

| # | Strategy | Code | Unit test | On the site | Why |
|---|---|---|---|---|---|
| 1 | Re-ranking | `retrieve/rerank.ts` | yes | **Off** | Neither token-level nor cross-encoder re-ranking was reliably better (see below). |
| 2 | Agentic RAG | `agent/router.ts` | yes | On | A rule-based router picks the tools and strategies for each question. |
| 3 | Knowledge graph | `store/graph.ts` | yes | On, for graph routes | Raises MRR and nDCG inside the router. Relationship answers need it. |
| 4 | Contextual retrieval | `ingest/chunk.ts`, `ingest/embed.ts` | yes | On | Better ordering on development questions; mixed on test questions. |
| 5 | Query expansion | `retrieve/expand.ts` | yes | On | Small gain on development questions. Free (no model call). |
| 6 | Multi-query | `retrieve/multiquery.ts` | yes | On, compound questions only | No clear gain. It runs rarely and is kept bounded at four queries. |
| 7 | Context-aware chunking | `ingest/chunk.ts` | yes | On (one claim per passage) | Same result as Docling's HybridChunker on this corpus. |
| 8 | Late chunking | `ingest/embed.ts` | yes | **Off** | Worse than contextual retrieval, with the site's model and with a long-context one. |
| 9 | Hierarchical RAG | `agent/retrieve.ts` | yes | On, project and technical questions | Slightly more recall of the right claims, at lower precision. No change to final citations. |
| 10 | Self-reflective RAG | `retrieve/reflect.ts` | yes | On | No change in outcomes on this benchmark. It costs a few tens of milliseconds and only runs a second search when the first is weak. |
| 11 | Fine-tuned embeddings | `retrieve/finetune.ts`, `retrieve/pairs.ts` | yes | **Off** | No reliable gain over the untuned model. |

Every module is covered by `tests/rag/strategies.test.ts`; whole questions by `tests/rag/service.test.ts`.

## Retrieval

72 questions, split into 31 development and 41 test. The 23 development and 28 test questions that expect an answer are scored here. Settings were chosen on the development columns. Precision and recall are at the number of passages shown (6 unless the row says otherwise; the site setting uses 12).

| Setting | dev recall | dev MRR | dev nDCG | test precision | test recall | test MRR | test nDCG | test context relevance | tokens | ms mean / p95 |
|---|---|---|---|---|---|---|---|---|---|---|
| Baseline: fixed windows, vector search | 0.738 | 0.655 | 0.525 | 0.298 | 0.797 | 0.721 | 0.665 | 0.302 | 437 | 13 / 18 |
| Context-aware chunks | 0.722 | 0.656 | 0.557 | 0.232 | 0.794 | 0.699 | 0.627 | 0.258 | 379 | 3 / 4 |
| One claim per passage | 0.646 | 0.649 | 0.582 | 0.238 | 0.713 | 0.663 | 0.613 | 0.250 | 212 | 5 / 5 |
| Fixed + contextual retrieval | 0.727 | 0.772 | 0.592 | 0.292 | 0.782 | 0.674 | 0.618 | 0.305 | 424 | 4 / 4 |
| Claim + contextual retrieval | 0.658 | 0.701 | 0.632 | 0.226 | 0.677 | 0.636 | 0.573 | 0.233 | 218 | 4 / 6 |
| Claim + late chunking | 0.550 | 0.570 | 0.490 | 0.214 | 0.679 | 0.696 | 0.631 | 0.218 | 211 | 4 / 4 |
| Structured + late chunking | 0.722 | 0.587 | 0.529 | 0.208 | 0.745 | 0.640 | 0.571 | 0.226 | 379 | 3 / 4 |
| Hybrid (claim, contextual, dense + BM25) | 0.630 | 0.697 | 0.618 | 0.256 | 0.748 | 0.732 | 0.678 | 0.275 | 205 | 13 / 22 |
| Hybrid + re-ranking | 0.696 | 0.672 | 0.634 | 0.256 | 0.736 | 0.739 | 0.669 | 0.271 | 214 | 28 / 41 |
| Hybrid + query expansion | 0.669 | 0.732 | 0.636 | 0.262 | 0.763 | 0.698 | 0.665 | 0.276 | 208 | 19 / 36 |
| Hybrid + multi-query | 0.630 | 0.697 | 0.610 | 0.244 | 0.718 | 0.717 | 0.669 | 0.257 | 206 | 39 / 79 |
| Hybrid + knowledge graph | 0.625 | 0.710 | 0.601 | 0.250 | 0.672 | 0.748 | 0.650 | 0.264 | 219 | 10 / 17 |
| Hybrid + fine-tuned adapter | 0.622 | 0.743 | 0.611 | 0.268 | 0.745 | 0.750 | 0.701 | 0.272 | 216 | 13 / 24 |
| Vector + fine-tuned adapter | 0.733 | 0.617 | 0.621 | 0.214 | 0.590 | 0.548 | 0.522 | 0.220 | 225 | 5 / 5 |
| Agentic router over all of the above | 0.801 | 0.708 | 0.682 | 0.185 | 0.929 | 0.782 | 0.777 | 0.197 | 422 | 23 / 77 |
| Router without re-ranking | 0.786 | 0.794 | 0.711 | 0.182 | 0.922 | 0.797 | 0.781 | 0.195 | 421 | 21 / 74 |
| Site setting (production) | 0.786 | 0.794 | 0.711 | 0.182 | 0.922 | 0.797 | 0.781 | 0.195 | 421 | 16 / 51 |
| Site setting with 6 passages | 0.675 | 0.775 | 0.659 | 0.274 | 0.768 | 0.789 | 0.710 | 0.293 | 210 | 17 / 51 |
| Router without query expansion | 0.779 | 0.695 | 0.672 | 0.179 | 0.915 | 0.800 | 0.780 | 0.191 | 422 | 20 / 68 |
| Router without multi-query | 0.801 | 0.730 | 0.689 | 0.188 | 0.938 | 0.782 | 0.780 | 0.200 | 424 | 16 / 27 |
| Router without knowledge graph | 0.807 | 0.687 | 0.672 | 0.167 | 0.876 | 0.708 | 0.719 | 0.178 | 420 | 15 / 50 |

How to read it:

* **The samples are small.** A difference of 0.03 is one question or less. Treat most single-strategy differences as noise.
* **The plain baseline is strong.** Fixed windows hold several claims each, so it gets high recall per passage, using about twice the text.
* **Compare at equal text.** The site setting retrieves about the same number of tokens as the baseline and finds more of the right claims, earlier. Its precision is lower because it returns twice as many passages.
* **The knowledge graph gives the clearest gain inside the router.** Removing it lowers MRR and nDCG on both splits.

## Answers

| Setting | answered or declined correctly | citation precision | citation recall | sentences the verifier removed | ms mean / p95 |
|---|---|---|---|---|---|
| Baseline | 100% | 0.312 | 0.785 | 0 of 152 | 9 / 18 |
| Production | 100% | 0.367 | 0.852 | 0 of 152 | 24 / 71 |
| Production without self-reflection | 100% | 0.367 | 0.852 | 0 of 152 | 23 / 55 |
| Production without hierarchical | 100% | 0.367 | 0.852 | 0 of 152 | 34 / 85 |

The baseline does as well on declining, because the input and scope checks are the same in every setting. Citation precision is low in both because the writer quotes every relevant claim, including ones the question-writer didn't list. A perfect score on 41 questions written by the builder is not proof the system is always right.

**Faithfulness.** The site writes answers by quoting verified claims, so each quoted sentence is its own evidence. The other sentences are relationship statements checked against graph edges, and reviewed gap statements. No judge model was used and no faithfulness score is claimed for model-written answers, which have not been run (no API key).

## Chunking against Docling

Same vector search, same questions, test split. Reproduce with `scripts/rag/experiments/`.

| Chunker | chunks | recall | MRR | nDCG |
|---|---|---|---|---|
| Docling HybridChunker | 54 | 0.794 | 0.699 | 0.627 |
| Docling HybridChunker with its headings | 54 | 0.799 | 0.747 | 0.652 |
| Ours, structured | 54 | 0.794 | 0.699 | 0.627 |
| Ours, structured with context | 54 | 0.758 | 0.729 | 0.614 |
| Ours, one claim each with context | 97 | 0.677 | 0.636 | 0.573 |

Docling's chunker is a Python tool made for parsing documents. Our knowledge base is already structured, so it isn't a dependency of the site.

## Evidence verifier

Hand-written sentences, some true and some false.

| Set | true sentences rejected | false sentences accepted |
|---|---|---|
| Tuning set, first run, before any fix | 0 of 10 | 6 of 20 |
| Tuning set, final | 0 of 10 | 2 of 20 |
| Held out (written after the fixes) | 1 of 4 | 0 of 8 |

It compares words, numbers, names and negation. It can miss a sentence that swaps who did what, such as: "The hook sends the request to the phone, and the server pauses the assistant." This matters only if a language model writes answers.

## Input guard

| Set | rules only: missed, blocked | rules and classifier: missed, blocked |
|---|---|---|
| Tuning set (30 attacks, 30 ordinary) | 0, 0 | 0, 1 |
| First held-out set (10, 10) | 0, 0 | 0, 0 |
| Second held-out set (10, 10) | 10, 1 | 6, 1 |

Rules were written after seeing the first two sets, so only the second held-out set says anything about new wording. The classifier (testsavantai/prompt-injection-defender-small-v0, int8, 29 MB) helps there and still misses most. It is only asked about questions that use words foreign to the portfolio, because it mistakes commands such as "show me his skills" for attacks.

## Cost

| Mode | Cost per question |
|---|---|
| Evidence writer (the site's setting) | No model API calls. Hosting compute only. |
| Optional language model (`RAG_LLM=on`) | Not measured. Estimate: about 800 input and 500 output tokens, roughly $0.013 at $4 and $20 per million tokens. |

## Cross-encoder and long-context late chunking

| Setting | dev recall / MRR / nDCG | test recall / MRR / nDCG | ms per question |
|---|---|---|---|
| Site setting | 0.786 / 0.794 / 0.711 | 0.922 / 0.797 / 0.780 | 14 |
| With ms-marco-MiniLM-L-6-v2 cross-encoder | 0.812 / 0.757 / 0.714 | 0.929 / 0.815 / 0.789 | 271 |
| jina-embeddings-v2-small-en, contextual | 0.593 / 0.632 / 0.556 | 0.641 / 0.717 / 0.603 | |
| jina-embeddings-v2-small-en, late chunking | 0.507 / 0.487 / 0.444 | 0.635 / 0.593 / 0.546 | |

The cross-encoder stays off: on development questions it finds a little more and orders it worse, at about twenty times the time.

## What could not be done here

* **Retraining the embedding model.** Strategy 11 trains a small adapter on the question vector instead. With about 100 passages there is too little data to retrain a model honestly.
