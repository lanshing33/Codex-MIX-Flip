cd "$(dirname "$0")/.." || exit 1
python tests/test_manager.py >test.log 2>&1 || exit 1
[ "$1" = "--live" ] || exit 0
# Stage a private copy away from the live app
mkdir -p tmp/work
cp manager.py bridge.py tmp/
CODEX_HOME="$HOME/.codex" HOME="$PWD/tmp" python tests/live.py >>test.log 2>&1
