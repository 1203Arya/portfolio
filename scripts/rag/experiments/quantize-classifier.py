"""Rebuilds src/rag/model/injection-q8.onnx from the published model.

    pip install onnxruntime onnx
    python scripts/rag/experiments/quantize-classifier.py
"""
import urllib.request, tempfile, os
from onnxruntime.quantization import quantize_dynamic, QuantType

url = "https://huggingface.co/testsavantai/prompt-injection-defender-small-v0-onnx/resolve/main/model.onnx"
with tempfile.TemporaryDirectory() as folder:
    source = os.path.join(folder, "model.onnx")
    urllib.request.urlretrieve(url, source)
    quantize_dynamic(source, "src/rag/model/injection-q8.onnx", weight_type=QuantType.QInt8)
