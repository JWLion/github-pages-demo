"""Compatibility entry point: rebuild from Rag/RAG 형식수정, not old originals."""
import runpy
from pathlib import Path

runpy.run_path(str(Path(__file__).with_name('build_cases_v2.py')),run_name='__main__')
