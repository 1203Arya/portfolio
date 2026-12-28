# How the question page works

`/ask` answers questions about Aryaman from a small, checked knowledge base. The site's setting quotes that knowledge directly: it calls no paid model and makes nothing up.

## A question, step by step

1. **API** (`src/app/api/ask/route.ts`): same-site check, 4 KB body limit, 12 questions a minute per visitor.
2. **Input guard** (`src/rag/guard/input.ts`): length, injection patterns, personal data, abuse, then a small injection classifier for questions using words foreign to the portfolio. It can only add a refusal, and if it is down the rules get stricter.
3. **Scope** (`guard/scope.ts`): private topics, things the record doesn't cover, and names it has never seen are declined.
4. **Router** (`agent/router.ts`): picks the kind of question, the tools and which strategies are worth running.
5. **Retrieval** (`agent/retrieve.ts`): vector search and keyword search in PostgreSQL (in-process, with pgvector), the knowledge graph, and rank fusion. Every query filters by visibility and status in SQL.
6. **Reflection** (`retrieve/reflect.ts`): weak evidence gets at most two wider searches, then "I don't know".
7. **Writer** (`answer/compose.ts`, `roles/assess.ts`): quotes claims, states graph relationships and lists reviewed gaps.
8. **Verifier** (`verify/verify.ts`): every sentence is checked against what it cites. Failures are removed.
9. **Output guard** (`guard/output.ts`): secrets, personal data, leaked instructions and broken citations replace the whole answer.

Only checked sentences are sent, one per line, then the sources and a short account of how the answer was found.

## Where things are

| Concern | Place |
|---|---|
| Source of truth | `knowledge/` (claims, sources, graph, roles) |
| Ingestion and document processing | `src/rag/ingest/` |
| Vector and graph storage | `src/rag/store/` |
| Retrieval strategies | `src/rag/retrieve/` |
| Agent | `src/rag/agent/` |
| Guardrails | `src/rag/guard/` |
| Evidence verification | `src/rag/verify/` |
| Evaluation | `src/rag/eval/`, `scripts/rag/evaluate.ts`, `knowledge/benchmark.json` |
| Chat API | `src/app/api/ask/` |
| Page | `src/app/ask/`, `src/components/ask/` |

## Choices

* **One database.** PGlite runs PostgreSQL with pgvector inside the server function, built from the index at start-up. The corpus is about 100 claims, so a hosted vector or graph database would add cost and another thing to secure for no gain. The graph is two tables and a recursive query. The schema is ordinary PostgreSQL, so moving to a hosted one later is straightforward.
* **A local embedding model.** all-MiniLM-L6-v2, 8-bit, 23 MB, run with WebAssembly. No question leaves the server.
* **The index is built, not edited.** `npm run build` rebuilds it from `knowledge/`. Private, unverified, outdated and disputed claims never enter it.

## Looking after the knowledge

```
npm run rag:admin -- list --status UNVERIFIED
npm run rag:admin -- show MET-012
npm run rag:admin -- correct MET-012 --text "..." --reason "..."
npm run rag:admin -- status MET-012 USER_CONFIRMED --reason "..."
npm run rag:admin -- remove MET-012 --reason "..."
npm run rag:index
```

Editing happens in the files on your own machine; the website cannot write to them. A change that would break the knowledge base is undone. After editing by hand or importing anything, run `npm run rag:approve`, read what it prints, then run it again naming each item with `-- --confirm`; the build refuses unapproved changes. A corrected claim drops to `UNVERIFIED` until its status is set again. History is kept in `knowledge/history.jsonl`.

**This repository is public.** Anything written in `knowledge/` can be read there, whatever its visibility setting. Keep private facts out of the folder altogether.

## Commands

| Command | Does |
|---|---|
| `npm test` | Unit, integration, adversarial and admin tests |
| `npm run rag:index` | Rebuild the index |
| `npm run rag:eval` | Run the benchmark |
| `npm run rag:verify` | Check claims' evidence against local checkouts (`RAG_EVIDENCE_DIR`) |

## Optional language-model writer

Off. It needs `RAG_LLM=on`, `ANTHROPIC_API_KEY` and `RAG_LLM_MODEL`, and it costs money per question. Its sentences go through the same verifier, and one unsupported sentence throws the whole model answer away. It has been tested with stand-ins only, never against a real model.

## Running it in production

* Measured locally: about 3 s to start a new server instance, then under 100 ms a question. Memory use was about 860 MB.
* The traced function is about 70 MB.
* The rate limit is per server instance, so it slows abuse without being a hard cap.
* Not yet tried on the real host.

## Checklist

- [x] Repository audit
- [x] Claim-level knowledge base with sources, statuses and visibility
- [x] Admin tool
- [x] Vector index and knowledge graph
- [x] All 11 strategies implemented and measured ([matrix](STRATEGY_IMPLEMENTATION_MATRIX.md))
- [x] Role-fit analysis
- [x] Input, retrieval, generation and output guardrails, with adversarial tests
- [x] Page, navigation item and streaming API, tested locally
- [x] Trained injection classifier added; cross-encoder measured and left off
- [ ] Language-model writer tried against a real model (needs a key)
- [ ] Aryaman's CV added as a source
- [ ] Deployed and checked on the host
