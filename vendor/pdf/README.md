# Browser PDF dependencies

- pdfmake **0.2.20**, MIT license (`pdfmake-LICENSE.txt`). Official project: https://github.com/bpampuch/pdfmake
- Nanum Gothic Regular and Bold, SIL Open Font License (`NanumGothic-OFL.txt`). Unmodified TTF files from https://github.com/google/fonts/tree/main/ofl/nanumgothic
- `manifest.json` records download locations and SHA-256 hashes.

These public files must be committed with the app. PDF creation loads them only when needed, from the same site. Teacher content is processed in browser memory and is not transmitted for PDF generation. The generated PDF embeds subsets of the bundled fonts for Korean text.
