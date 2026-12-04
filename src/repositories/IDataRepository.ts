export type { IDataRepository } from '../types/storage';

export const ATTACHMENT_LIMITS = {
  MAX_FILE_BYTES: 5 * 1024 * 1024, // 5 MB per file
  MAX_TASK_BYTES: 25 * 1024 * 1024, // 25 MB per task
  ADVISORY_TOTAL_BYTES: 100 * 1024 * 1024, // 100 MB local advisory quota
};
