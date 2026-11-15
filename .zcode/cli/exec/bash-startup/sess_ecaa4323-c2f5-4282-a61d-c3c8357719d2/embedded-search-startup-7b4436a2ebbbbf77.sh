unalias grep 2>/dev/null || true
grep() {
  local _zcode_grep_arg
  for _zcode_grep_arg in "$@"; do
    case "$_zcode_grep_arg" in -*-filter*|-*-pager*|-*-view*|-*-format-open*|-*-config*|---*|-@*|-*-save-config*|-[Zz]*|-[!-]*[Zz]*|--null|--null-data) command grep "$@"; return ;; esac
  done
  command -v /c/Users/SHREEHARSHA/AppData/Local/Programs/ZCode/resources/tools/ugrep/ugrep.exe >/dev/null 2>&1 || { command grep "$@"; return; }
  command /c/Users/SHREEHARSHA/AppData/Local/Programs/ZCode/resources/tools/ugrep/ugrep.exe -G --ignore-files --hidden -I --exclude-dir=.git --exclude-dir=.svn --exclude-dir=.hg --exclude-dir=.bzr --exclude-dir=.jj --exclude-dir=.sl "$@"
}
if ! (unalias rg 2>/dev/null; command -v rg) >/dev/null 2>&1; then
  unalias rg 2>/dev/null || true
  rg() {
    command -v /c/Users/SHREEHARSHA/AppData/Local/Programs/ZCode/resources/tools/ripgrep/rg.exe >/dev/null 2>&1 || { command rg "$@"; return; }
    command /c/Users/SHREEHARSHA/AppData/Local/Programs/ZCode/resources/tools/ripgrep/rg.exe "$@"
  }
fi