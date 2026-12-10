/*
 * Backup file validation (pure, no DOM; tested in tests/).
 */

export const BACKUP_FORMAT = 1;
const KEY_PATTERN = /^[A-Za-z0-9_\-/.]{1,200}$/;

/** Returns an error message, or null if the payload looks like a valid backup. */
export function validateBackup(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return 'Not a backup file.';
  if (payload.format !== BACKUP_FORMAT) return 'Unsupported backup format.';
  if (typeof payload.app !== 'string') return 'Backup is missing its app id.';
  const { data } = payload;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return 'Backup has no data.';
  const entries = Object.entries(data);
  if (entries.length > 10000) return 'Backup has too many entries.';
  for (const [key, env] of entries) {
    if (!KEY_PATTERN.test(key)) return `Invalid key in backup: ${key.slice(0, 40)}`;
    if (!env || typeof env !== 'object' || typeof env.v !== 'number' || !('data' in env)) return `Invalid entry in backup: ${key}`;
  }
  if (data.layout && !Array.isArray(data.layout.data?.widgets)) return 'Backup layout is malformed.';
  return null;
}
