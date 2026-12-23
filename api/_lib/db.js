import { neon } from '@neondatabase/serverless';

let _sql = null;

/** Neon HTTP query function (one round-trip per query / transaction). */
export function db() {
  if (!_sql) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is not set');
    _sql = neon(url);
  }
  return _sql;
}
