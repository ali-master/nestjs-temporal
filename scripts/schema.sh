#!/bin/sh
set -eu
for db in temporal temporal_visibility; do
  sql() { temporal-sql-tool --plugin postgres12 --ep db -u temporal -p 5432 --db "$db" "$@"; }
  schema=temporal
  if [ "$db" = temporal_visibility ]; then schema=visibility; fi
  sql create
  sql setup-schema -v 0.0
  sql update-schema -d "/etc/temporal/schema/postgresql/v12/$schema/versioned"
done
