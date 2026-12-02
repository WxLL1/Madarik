import { z } from "zod";

import { addCivilDays } from "./riyadh-date";

/**
 * The zod contract for any persisted or transmitted civil date (store schema,
 * API contracts): the string shape plus a real calendar date, validated through
 * the same parser the date helpers use.
 */
export const civilDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Must use YYYY-MM-DD format")
  .refine((value) => {
    try {
      addCivilDays(value, 0);
      return true;
    } catch {
      return false;
    }
  }, "Must be a valid calendar date");
