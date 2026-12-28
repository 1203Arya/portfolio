import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { chunkings, unpackVector, variants, type Index } from "../ingest/build";

export const literal = (v: ArrayLike<number>) => `[${Array.from(v).join(",")}]`;

const schema = `
create extension if not exists vector;
create table claims (id text primary key, visibility text not null, status text not null, subject text not null, kind text not null, category text not null, valid_from text not null, valid_to text);
create table passages (
  chunking text not null, id text not null, document_id text not null, parent_id text not null, subject text not null, claim_ids text[] not null, text text not null,
  plain vector(384) not null, contextual vector(384) not null, late vector(384) not null,
  search tsvector not null, search_context tsvector not null,
  primary key (chunking, id)
);
create table terms (chunking text not null, contextual boolean not null, passage_id text not null, term text not null, tf int not null, length int not null);
create index on terms (chunking, contextual, term);
create table nodes (id text primary key, type text not null, name text not null);
create table edges (source text not null references nodes, target text not null references nodes, relation text not null, claim_ids text[] not null, valid_from text not null, valid_to text);
create index on edges (source, relation);
create index on edges (target, relation);
`;

export async function openDatabase(index: Index) {
  const db = await PGlite.create({ extensions: { vector } });
  await db.exec(schema);
  await db.transaction(async (tx) => {
    const claims = new Map(index.claims.map((c) => [c.id, c]));
    for (const c of index.claims) {
      await tx.query("insert into claims values ($1,$2,$3,$4,$5,$6,$7,$8)", [c.id, c.visibility, c.status, c.subject, c.kind, c.category, c.validFrom, c.validTo ?? null]);
    }
    for (const chunking of chunkings) {
      const set = index.sets[chunking];
      for (const [i, p] of set.passages.entries()) {
        const claim = claims.get(p.claimIds[0])!;
        const context = `${claim.documentTitle} ${claim.sectionTitle} ${claim.date} ${p.text}`;
        await tx.query(
          "insert into passages values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,to_tsvector('english',$11),to_tsvector('english',$12))",
          [chunking, p.id, p.documentId, p.parentId, claim.subject, p.claimIds, p.text, ...variants.map((v) => literal(unpackVector(set.vectors[v][i]))), p.text, context],
        );
      }
    }
    for (const contextual of [false, true]) {
      const column = contextual ? "search_context" : "search";
      await tx.query(`
        insert into terms
        select chunking, ${contextual}, id, t.lexeme, coalesce(array_length(t.positions, 1), 1),
               sum(coalesce(array_length(t.positions, 1), 1)) over (partition by chunking, id)
        from passages, unnest(${column}) as t`);
    }
    for (const n of index.nodes) await tx.query("insert into nodes values ($1,$2,$3)", [n.id, n.type, n.name]);
    for (const e of index.edges) {
      await tx.query("insert into edges values ($1,$2,$3,$4,$5,$6)", [e.from, e.to, e.relation, e.claimIds, e.validFrom, e.validTo ?? null]);
    }
  });
  return db;
}
