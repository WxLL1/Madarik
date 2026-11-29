/**
 * The storage keys of the import's device bookkeeping — both outside the
 * persisted store, following the first-visit marker precedent. They live in
 * their own leaf module so the marker and the legacy staging snapshot can
 * reference each other's keys without an import cycle.
 */

/** Marks that this device's import offer was already handled. */
export const IMPORT_DEVICE_MARKER_KEY = "madarik:v1:progress-import";

/** Holds the staged copy of the device's Phase 1 (v1) local data until the
 * offer is handled (PRD §5.6: once per device). Never read by gameplay. */
export const LEGACY_STAGING_KEY = "madarik:v1:phase1-progress";
