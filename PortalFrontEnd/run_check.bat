@echo off
cd /d "%~dp0"
npx eslint src/pages/Staff/LessonPlanner src/api/staff\lessons.js > lint_out.txt 2>&1
echo LINT_EXIT=%ERRORLEVEL% >> lint_out.txt
call npm run build > build_out.txt 2>&1
echo BUILD_EXIT=%ERRORLEVEL% >> build_out.txt
