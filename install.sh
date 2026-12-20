#!/usr/bin/env bash
# Installs what GrowDouble needs in Termux. Safe to run more than once. On a computer, install Node 18+ and ffmpeg yourself.
cd "$(dirname "$0")" || exit 1
stop() { echo; echo "Not finished: $1"; echo "Copy the last lines above if you ask for help."; exit 1; }
if command -v pkg >/dev/null; then
  echo "Updating Termux and installing Node and ffmpeg. This can take 5 to 10 minutes."
  # Updating everything first matters: a new ffmpeg with old libraries won't start. Your own settings files are kept.
  apt-get update -y || stop "Termux could not reach its download servers. Check your internet, run  termux-change-repo  and try again."
  apt-get full-upgrade -y -o Dpkg::Options::=--force-confold || { dpkg --configure -a --force-confold; apt-get full-upgrade -y -o Dpkg::Options::=--force-confold; } || stop "Termux could not update itself."
  apt-get install -y -o Dpkg::Options::=--force-confold nodejs ffmpeg || stop "Node or ffmpeg could not be installed."
fi
for t in node ffmpeg; do command -v $t >/dev/null || stop "$t is missing."; done
node -e 'process.exit(+process.versions.node.split(".")[0] < 18 ? 1 : 0)' || stop "Node 18 or later is needed."
if ! ffmpeg -hide_banner -version >/dev/null 2>&1; then
  # Seen on real phones: one image library gets left behind.
  command -v pkg >/dev/null && apt-get install -y libjxl
  ffmpeg -hide_banner -version >/dev/null || stop "ffmpeg is installed but does not start."
fi
# With the free Termux:Boot app, GrowDouble also starts when the phone restarts.
if [ -n "${TERMUX_VERSION:-}" ]; then
  mkdir -p "$HOME/.termux/boot"
  printf '#!%s\nexec bash "%s/start.sh" >> "$HOME/growdouble-boot.log" 2>&1\n' "$(command -v bash)" "$(pwd)" > "$HOME/.termux/boot/growdouble"
  chmod +x "$HOME/.termux/boot/growdouble"
fi
echo; echo "All set. Start it with:  bash $(pwd)/start.sh"
