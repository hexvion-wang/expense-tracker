import { fetchBackupData } from './api'
import { makeBackup, saveFile, stamp } from './export'
import { markBackedUp } from './backupReminder'

/** 完整備份（分類、帳戶、規則、所有紀錄）→ 分享／存檔；沒有取消就記下備份時間 */
export async function runFullBackup(): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const backup = makeBackup(await fetchBackupData())
  const r = await saveFile(`記帳備份_${stamp()}.json`, JSON.stringify(backup, null, 2), 'application/json')
  if (r !== 'cancelled') markBackedUp()
  return r
}
