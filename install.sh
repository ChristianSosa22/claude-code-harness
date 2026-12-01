#!/usr/bin/env bash
# Links every file under user/ into ~/.claude at the same relative path, and every tool into ~/.local/bin. Idempotent.
# On Windows (Git Bash), see "Install on Windows" in README.md: without the right to make symbolic links, it copies.
# Usage: ./install.sh
set -euo pipefail

harness="$(cd "$(dirname "$0")" && pwd)"
target="$HOME/.claude"
backup="$target/backups/harness-$(date +%Y%m%d-%H%M%S)"

# HARNESS_PLATFORM: auto (default), unix, or windows. auto reads uname.
case "${HARNESS_PLATFORM:-auto}" in
  auto)
    case "$(uname -s)" in
      MINGW* | MSYS* | CYGWIN*) platform=windows ;;
      *) platform=unix ;;
    esac
    ;;
  unix | windows) platform="$HARNESS_PLATFORM" ;;
  *)
    echo "ERROR: HARNESS_PLATFORM must be auto, unix, or windows (got '$HARNESS_PLATFORM')" >&2
    exit 1
    ;;
esac

# Git Bash's default `ln -s` copies, and its "native" mode falls back to junctions that Claude Code, Node.js and
# Python cannot read. nativestrict makes a real symbolic link or fails, so a failure means: copy instead.
mode=link
if [ "$platform" = windows ]; then
  export MSYS=winsymlinks:nativestrict
  probe="$harness/.link-probe"
  rm -f "$probe"
  if ! ln -s "$harness/install.sh" "$probe" 2> /dev/null; then
    mode=copy
    echo "NOTE: Windows does not allow symbolic links for this user, so the files are copied."
    echo "      Run ./install.sh again after each edit of the clone, or turn on Developer Mode"
    echo "      (Settings > System > For developers) and run it again to get links."
  fi
  rm -f "$probe"
fi

# place <source> <destination> <label>: links or copies, backing up anything else at the destination.
place() {
  local source_file="$1" dest="$2" label="$3"
  if [ "$mode" = link ] && [ -L "$dest" ] && [ "$(readlink "$dest")" = "$source_file" ]; then
    echo "ok       $label"
    return
  fi
  if [ "$mode" = copy ] && [ -f "$dest" ] && [ ! -L "$dest" ] && cmp -s "$source_file" "$dest"; then
    echo "ok       $label"
    return
  fi
  mkdir -p "$(dirname "$dest")"
  if [ -e "$dest" ] || [ -L "$dest" ]; then
    mkdir -p "$backup/$(dirname "$label")"
    mv "$dest" "$backup/$label"
    echo "backup   $label -> $backup/$label"
  fi
  if [ "$mode" = link ]; then
    ln -s "$source_file" "$dest"
    echo "linked   $label"
  else
    cp "$source_file" "$dest"
    echo "copied   $label"
  fi
}

cd "$harness/user"
find . -type f ! -name '.DS_Store' ! -path '*/__pycache__/*' | sed 's#^\./##' | sort | while IFS= read -r file; do
  place "$harness/user/$file" "$target/$file" "$file"
done

bin_dir="${HARNESS_BIN_DIR:-$HOME/.local/bin}"
mkdir -p "$bin_dir"
for tool in "$harness"/tools/*; do
  [ -f "$tool" ] && [ -x "$tool" ] || continue
  name="$(basename "$tool")"
  name="${name%.*}"
  dest="$bin_dir/$name"
  if [ "$platform" = windows ]; then
    # Windows Node.js does not read a shebang, and a copy would lose its imports' folder. A bash wrapper runs the
    # clone's file with node, so an edit of the clone needs no new install.
    marker="# harness wrapper for $tool"
    if [ -f "$dest" ] && grep -qxF "$marker" "$dest"; then
      echo "ok       bin/$name"
      continue
    fi
    if [ -e "$dest" ] || [ -L "$dest" ]; then
      echo "SKIP     bin/$name: $dest exists and is not a harness wrapper"
      continue
    fi
    printf '#!/usr/bin/env bash\n%s\nexec node "%s" "$@"\n' "$marker" "$(cygpath -w "$tool")" > "$dest"
    chmod +x "$dest"
    echo "wrapped  bin/$name -> $dest"
    continue
  fi
  if [ -L "$dest" ] && [ "$(readlink "$dest")" = "$tool" ]; then
    echo "ok       bin/$name"
    continue
  fi
  if [ -e "$dest" ] || [ -L "$dest" ]; then
    echo "SKIP     bin/$name: $dest exists and is not a link to the harness"
    continue
  fi
  ln -s "$tool" "$dest"
  echo "linked   bin/$name -> $dest"
done
case ":$PATH:" in
  *":$bin_dir:"*) ;;
  *) echo "WARNING: $bin_dir is not on PATH; add it to your shell profile to run the tools by name." ;;
esac
