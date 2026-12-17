# Optional local speech model notice

Sophie can optionally use NVIDIA Parakeet TDT 0.6B v3, converted to ONNX and quantized to int8 by the sherpa-onnx project. It is a general multilingual model that supports 25 European languages, including English, French, Dutch and Portuguese; it is not tuned only to the owner's voice. This is a candidate engine; local recordings from different speakers are needed before claiming better recognition broadly. The model weights are licensed under Creative Commons Attribution 4.0 International (CC BY 4.0); sherpa-onnx is Apache-2.0. Sophie downloads the model only when the separate `install-parakeet.ps1` script is run, and keeps its files under `%LOCALAPPDATA%\Moon\speech`.

- Upstream model: [NVIDIA Parakeet TDT 0.6B v3](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3)
- Pinned ONNX model revision: `47ae16ffe8296c615b38407145d645adf5f9e8c0`
- ONNX conversion and runtime: [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx)
- Model license: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- Runtime license: [Apache-2.0](https://github.com/k2-fsa/sherpa-onnx/blob/master/LICENSE)

The model archive is SHA-256 checked before extraction against the current published GitHub release digest `a2bc508667e1016024d4a335627c1f3d866a0b9e70a2279fed299b18e756e3d1`. The matching sherpa-onnx 1.13.8 Windows runtime is also hash-checked. The model is not bundled into the Moon installer.
