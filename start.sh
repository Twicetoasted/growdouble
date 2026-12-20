#!/usr/bin/env bash
# Starts GrowDouble and keeps it running. Press Ctrl+C to stop.
cd "$(dirname "$0")" || exit 1
for t in node ffmpeg; do command -v $t >/dev/null || { echo "Missing $t. Run this first:  bash install.sh"; exit 1; }; done
command -v termux-wake-lock >/dev/null && termux-wake-lock   # stops Android from putting Termux to sleep
trap 'command -v termux-wake-unlock >/dev/null && termux-wake-unlock; exit 0' INT TERM
while true; do
  node server.js; code=$?
  [ $code -eq 0 ] && break
  [ $code -eq 3 ] && exit 3
  echo "GrowDouble stopped unexpectedly. Starting it again in 10 seconds."; sleep 10
done
