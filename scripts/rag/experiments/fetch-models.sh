#!/bin/sh
# Models used only by experiments, so they are not kept in the repository.
set -e
mkdir -p .models
get() { curl -fsSL -o ".models/$1" "https://huggingface.co/$2"; }
get ce.onnx Xenova/ms-marco-MiniLM-L-6-v2/resolve/main/onnx/model_quantized.onnx
get ce-vocab.txt Xenova/ms-marco-MiniLM-L-6-v2/resolve/main/vocab.txt
get jina.onnx Xenova/jina-embeddings-v2-small-en/resolve/main/onnx/model_quantized.onnx
get jina-vocab.txt Xenova/jina-embeddings-v2-small-en/resolve/main/vocab.txt
