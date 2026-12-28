# Repository audit

Read on 27 December 2026, before any implementation code was written. Everything below comes from the source files, not from the repositories' own summaries.

| | Repository A | Repository B |
|---|---|---|
| Name | `coleam00/ottomator-agents`, folder `all-rag-strategies` | `ScuolaNormaleSuperiore/rag-guardrails` |
| Commit read | `2be20d5` | `5e53829` (version 1.0.6) |
| Licence | MIT | GPL-3.0-only |
| Built for | Teaching, with PostgreSQL and a hosted model | The Cheshire Cat AI plugin system |
| Used here as | Reference architecture | Source of ideas only. No code, patterns or tables were copied |

---

## Repository A: retrieval strategies

### What is really implemented

The catalogue lists 11 strategies. The `implementation` folder codes seven of them. Knowledge graphs, late chunking, hierarchical retrieval and fine-tuned embeddings exist only as documentation and pseudocode. The README says the code is educational, may not fully work, and that one codebase should not normally hold every strategy.

### Faults found in the code

These are the reasons it was not copied.

| Where | What happens | What this project does instead |
|---|---|---|
| Multi-query search | Runs several `fetch` calls at once on one asyncpg connection. asyncpg allows one operation per connection, so the calls fail, and the error is turned into a "Search error" string that the model reads as a result | One store interface with ordered queries. Errors are raised, not returned as text |
| Self-reflection | If the grader fails, the score becomes 3, which counts as relevant. It reads only the first 200 characters of each result, retries once and never grades the second attempt | The grader is deterministic, reads the whole result, grades every attempt and stops with "not enough evidence" |
| Embedder | A failed embedding is stored as a vector of zeros | A failed embedding stops the build |
| Chunker | Markdown and text files never reach the hybrid chunker, although the docs say it is the default. The chunk size is 512 tokens and the tokenizer's model reads 256 | Chunk size is checked against the real model limit with the real tokenizer |
| Ingestion | Deletes the whole database on every run. Unreadable files are indexed as the text "[Error: ...]" | The index is built from scratch into a versioned file, and a bad source stops the build |
| Schema | No visibility, provenance, dates or access control | All four are columns, and a filter on visibility and status is part of every query |
| Query expansion | The README describes one enriched query. The code makes three variations and only feeds multi-query | Two separate modules, measured separately |
| Hierarchical example | Parent ids restart at 0 for each document, so two documents collide | Ids contain the document id |
| Late chunking example | Splits on words but indexes token vectors, so the boundaries don't match | Uses character offsets from the tokenizer |
| Tests | None | Unit, integration, adversarial and benchmark runs |

Published gains quoted in its docs (for example 35 to 49% fewer failed retrievals) come from other people's data. They are not used as evidence here. Only this project's own benchmark is, in [STRATEGY_IMPLEMENTATION_MATRIX.md](STRATEGY_IMPLEMENTATION_MATRIX.md).

### The 11 strategies

"Expected" figures were estimates made at audit time, for a corpus of a few hundred short passages. Measured figures are in the matrix.

#### 1. Re-ranking
- **How it works:** fetch a wide candidate set cheaply, then score each query and passage pair with a stronger model.
- **Useful here for:** questions where several projects look alike, such as "strongest evidence of database experience".
- **Dependencies:** a cross-encoder, or token vectors from the embedding model.
- **Approach:** late-interaction scoring (each question token is matched to its best passage token) with the model already loaded, plus an adapter that accepts a cross-encoder file.
- **Expected latency and cost:** tens of milliseconds for 20 candidates, no fee.
- **Tests:** order changes for the right reason, never adds a passage, stable on ties.
- **Production or experimental:** production, only on routes that need it, if the benchmark supports it.

#### 2. Agentic retrieval
- **How it works:** a controller picks the retrieval tool instead of always running the same search.
- **Useful here for:** the whole question range, from "who is he" to multi-step role questions.
- **Dependencies:** none for a rule-based controller. A language model is optional.
- **Approach:** a router chooses between semantic, keyword, hybrid, graph and full-document tools, with a fixed step limit.
- **Expected latency and cost:** under 5 ms for the routing itself.
- **Tests:** a labelled set of questions with the expected route, and a hard limit on steps.
- **Production or experimental:** production.

#### 3. Knowledge graphs
- **How it works:** entities and typed relationships are searched by traversal.
- **Useful here for:** "which projects show backend skills", and role fit.
- **Dependencies:** a graph store. Compared below.
- **Approach:** node and edge tables with recursive queries. Every edge points to claims.
- **Expected latency and cost:** a few milliseconds, no fee.
- **Tests:** no edge without a visible claim, traversal limits, dates respected.
- **Production or experimental:** production.

#### 4. Contextual retrieval
- **How it works:** a short description of where a passage comes from is added before it is embedded.
- **Useful here for:** passages such as "It has no sign-in", which mean nothing without the project's name.
- **Dependencies:** none if the context comes from structured metadata. The published version uses a language model per passage.
- **Approach:** build the prefix from the document title, section, date and kind of work. The displayed text stays unchanged.
- **Expected latency and cost:** build time only.
- **Tests:** the prefix never appears in an answer or as evidence.
- **Production or experimental:** production candidate.

#### 5. Query expansion
- **How it works:** a short question becomes one fuller query.
- **Useful here for:** "backend?" or "DB work".
- **Dependencies:** none with a curated vocabulary. A language model is optional.
- **Approach:** add known aliases for terms already in the question. Never add a new subject.
- **Expected latency and cost:** under 1 ms.
- **Tests:** intent is kept, and unknown subjects are not replaced by known ones.
- **Production or experimental:** production for short or ambiguous questions.

#### 6. Multi-query
- **How it works:** several versions of the question are searched and the results merged.
- **Useful here for:** questions with several parts.
- **Dependencies:** none for splitting and templates. A language model is optional.
- **Approach:** split compound questions, search each part, merge by rank and remove duplicates.
- **Expected latency and cost:** the search cost times the number of versions.
- **Tests:** deduplication, a maximum of four versions, the original always included.
- **Production or experimental:** production on compound and comparison routes only.

#### 7. Context-aware chunking
- **How it works:** passages follow headings and paragraphs, within a token limit.
- **Useful here for:** keeping a claim whole.
- **Dependencies:** the tokenizer. Docling's HybridChunker is the reference.
- **Approach:** a structure-aware chunker in TypeScript. Docling is compared in an experiment: it is a Python tool for parsing documents such as PDFs and Office files, which this knowledge base doesn't contain.
- **Expected latency and cost:** build time only.
- **Tests:** no passage over the limit, no claim cut in half, offsets match the source.
- **Production or experimental:** production. Docling stays experimental.

#### 8. Late chunking
- **How it works:** embed the whole document first, then average the token vectors that belong to each passage, so each passage vector has seen its surroundings.
- **Useful here for:** passages that depend on earlier sentences.
- **Dependencies:** a model that returns token vectors, ideally one that reads thousands of tokens.
- **Approach:** implemented with the available model, using overlapping windows for longer documents.
- **Expected latency and cost:** build time only.
- **Tests:** pooled ranges match passage offsets, windows cover every token.
- **Production or experimental:** experimental. The available model was trained on 256 tokens, which limits the benefit.

#### 9. Hierarchical retrieval
- **How it works:** search small passages, answer with the larger section around them.
- **Useful here for:** technical explanations that need the surrounding facts.
- **Dependencies:** none.
- **Approach:** one claim per child, one section per parent, with ids that can't collide.
- **Expected latency and cost:** one extra lookup.
- **Tests:** every child has one parent, parents are not repeated, visibility is checked again on the parent.
- **Production or experimental:** production.

#### 10. Self-reflective retrieval
- **How it works:** check whether the results are good enough, and search again differently if not.
- **Useful here for:** vague questions, and for knowing when to say "I don't know".
- **Dependencies:** none for a deterministic grader. A language model is optional.
- **Approach:** grade by similarity, term coverage and subject match. At most two retries, then stop.
- **Expected latency and cost:** nothing on good results, one or two more searches on weak ones.
- **Tests:** the limit holds, failures count as "not enough", retries can't lower the evidence bar.
- **Production or experimental:** production.

#### 11. Fine-tuned embeddings
- **How it works:** train the embedding on question and evidence pairs from the domain.
- **Useful here for:** possibly, his project vocabulary.
- **Dependencies:** training pairs and a held-out test set.
- **Approach:** train a small matrix on top of the fixed model, using pairs made from verified claims and graph edges. Test on questions that were not used in training.
- **Expected latency and cost:** under 1 ms per query, minutes to train.
- **Tests:** no overlap between training and test questions, compared with the untrained model.
- **Production or experimental:** experimental unless the held-out result clearly improves.

---

## Repository B: guardrails

### How it works

It checks a message in a fixed order: length, injection patterns, personal data, an optional injection classifier, then an optional offensive-language classifier. It checks the reply only for personal data. Each decision has a stage, a category and a verdict, and refused text is never logged.

### Ideas adapted, in this project's own code

- One ordered pipeline with named verdicts, cheapest check first.
- Text is normalised before matching, including removal of invisible characters.
- Numbers such as card numbers are confirmed with their checksum, which lowers false alarms.
- An allowlist for contact details that are meant to be public, applied to each match, so a private address next to a public one is still caught.
- Logs hold the verdict and the time taken, never the message.

### Changed on purpose

| Their behaviour | Why it doesn't fit | Behaviour here |
|---|---|---|
| A missing or failing classifier lets the message through | Unavailable is not the same as safe | Deterministic checks always run. A classifier can only add a refusal, and a failure puts the system in a stricter mode |
| A settings error falls back to defaults | A silent change in protection | A bad setting stops the service |
| A reply with no text passes | An unchecked path | Anything unchecked is blocked |
| No checks on retrieved documents | Listed as reserved for later | Visibility, status, poisoning and conflict checks |
| No groundedness or citation checks, which its README says plainly | This project's main requirement | A separate verifier for every sentence |
| Italian tax codes and IBANs | A different audience | Indian identity and phone formats, cards, emails, keys and tokens |
| No rate limit | Left to the host | A limit per visitor |

### Classifiers

It supports Llama Prompt Guard 2 (gated download) and `deepset/deberta-v3-base-injection`, both off by default, with a threshold of 0.85 and about half a second per 1,000 characters on a CPU. Those files are larger than the hosting plan's function limit allows next to the embedding model, so this project keeps an adapter and does not ship one.

### Licence

GPL-3.0-only code combined with this site would require the combined work to be offered under the GPL. No code, regular expressions or lookup tables were copied. General ideas such as "normalise before matching" are not covered by the licence. This is an engineering reading, not legal advice.

---

## Choice of stores

| Option | For | Against | Decision |
|---|---|---|---|
| Neo4j with Graphiti | A strong graph language and good time handling | A second service to run, and Graphiti needs a language model to build the graph, which could add relationships nobody checked | Not used |
| Qdrant | Fast filtered search at millions of vectors | A service for a few hundred vectors | Not used |
| Hosted PostgreSQL with pgvector | Vectors, text search and graph tables in one place | An account and a network hop | Supported by the same schema when it is needed |
| **PostgreSQL inside the app (PGlite) with pgvector** | The same database engine and SQL, no server, no fee, private to the server process | In memory, so content changes need a rebuild | **Used** |

One engine holds two structures: a vector index with full-text search, and a graph of nodes and typed edges. They share claim ids, so a graph result can be used as evidence and a passage can lead into the graph. If the knowledge base outgrows this, the same tables load into a hosted PostgreSQL.
