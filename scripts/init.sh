#!/bin/sh
set -eu
rm -f /tmp/initialized
for namespace in default second; do
  temporal operator namespace describe -n "$namespace" >/dev/null 2>&1 ||
    temporal operator namespace create -n "$namespace" --retention 3d
done
attempts=30
until attrs=$(temporal operator search-attribute list -n default); do
  attempts=$((attempts-1))
  [ "$attempts" -gt 0 ] || exit 1
  sleep 2
done
if ! echo "$attrs" | grep -qw OrderRef; then
  temporal operator search-attribute create -n default --name OrderRef --type Keyword
fi
temporal operator search-attribute list -n default | grep -E 'OrderRef +Keyword'
touch /tmp/initialized
exec tail -f /dev/null
