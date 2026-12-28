`minilm-q8.onnx` is sentence-transformers/all-MiniLM-L6-v2 (Apache-2.0), taken from the public Chroma ONNX archive
(sha256 of the archive: 913d7300ceae3b2dbc2c50d1de4baacab4be7b9380491c27fab7418616a16ec3) and quantised to 8 bits.
`vocab.txt` comes from the same archive.

`injection-q8.onnx` is testsavantai/prompt-injection-defender-small-v0 (Apache License 2.0), quantized to 8 bits here with `scripts/rag/experiments/quantize-classifier.py`. It uses the same vocabulary.
