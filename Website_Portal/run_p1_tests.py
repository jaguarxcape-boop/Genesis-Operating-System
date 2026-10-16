"""Throwaway runner: writes the pass-1 test summary to a file (console capture is flaky)."""
import subprocess
import sys
import traceback
from pathlib import Path

out_path = Path(__file__).with_name('p1_summary.txt')


def write(text):
    out_path.write_text(text, encoding='utf-8')


try:
    write('STARTED\n')
    proc = subprocess.run(
        [sys.executable, 'manage.py', 'test',
         'lessons.tests.RichTextEditSanitizerTests',
         'lessons.tests.GeneratedLessonPlanEditEndpointTests',
         '--verbosity=0'],
        capture_output=True, text=True, cwd=str(Path(__file__).parent),
    )

    output = (proc.stdout or '') + (proc.stderr or '')
    keep = [
        line for line in output.splitlines()
        if line.startswith(('Ran ', 'OK', 'FAILED'))
        or line.startswith('ERROR:')
        or line.startswith('FAIL:')
        or 'Error' in line
    ]
    write('\n'.join(keep) or f'NO SUMMARY LINES (exit {proc.returncode})\n--- TAIL ---\n' + output[-3000:])
except Exception:
    write('EXCEPTION\n' + traceback.format_exc())
