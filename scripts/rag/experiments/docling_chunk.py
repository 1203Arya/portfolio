"""Chunks the public knowledge base with Docling's HybridChunker, for comparison with ours.

    pip install "docling-core[chunking]" transformers
    npm run rag:index
    python scripts/rag/experiments/docling_chunk.py <folder with tokenizer.json> out.json
    npx tsx scripts/rag/experiments/docling-eval.ts out.json
"""
import json, sys
from docling_core.transforms.chunker.hybrid_chunker import HybridChunker
from docling_core.transforms.chunker.tokenizer.huggingface import HuggingFaceTokenizer
from docling_core.types.doc import DoclingDocument, DocItemLabel
from transformers import PreTrainedTokenizerFast

tokenizer = HuggingFaceTokenizer(
    tokenizer=PreTrainedTokenizerFast(tokenizer_file=f"{sys.argv[1]}/tokenizer.json"), max_tokens=96
)
chunker = HybridChunker(tokenizer=tokenizer, merge_peers=True)
index = json.load(open("src/rag/generated/index.json"))
documents = {}
for claim in index["claims"]:
    documents.setdefault(claim["documentTitle"], {}).setdefault(claim["sectionTitle"], []).append(claim)

out = []
for title, sections in documents.items():
    doc = DoclingDocument(name=title)
    doc.add_title(title)
    for heading, claims in sections.items():
        doc.add_heading(heading)
        for claim in claims:
            doc.add_text(label=DocItemLabel.PARAGRAPH, text=claim["text"])
    for chunk in chunker.chunk(doc):
        out.append({"text": chunk.text, "indexText": chunker.contextualize(chunk)})
json.dump(out, open(sys.argv[2], "w"), indent=1)
print(len(out), "chunks")
