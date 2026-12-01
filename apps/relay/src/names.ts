// Relay-side name concern: the case-insensitive key for NAME_TAKEN clash checks (US-014-AC2).
// Cleaning and the 1-80 length rule live in packages/shared (cleanItemName, itemName schema).

/** Case-insensitive name key used for NAME_TAKEN comparisons (Unicode-aware). */
export const nameKey = (name: string) => name.toLowerCase();
