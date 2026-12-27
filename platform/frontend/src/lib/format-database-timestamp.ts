const localDateTime = new Intl.DateTimeFormat(undefined, {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
  timeZoneName: "short",
});

export function formatDatabaseTimestamp(value: string | null) {
  if (
    !value ||
    !/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?$/i.test(
      value,
    )
  ) {
    return "—";
  }

  // SQLite's timezone-free current_timestamp values are UTC.
  const timestamp = value.replace(" ", "T");
  const instant = new Date(
    /(?:Z|[+-]\d{2}:\d{2})$/i.test(timestamp) ? timestamp : `${timestamp}Z`,
  );
  return Number.isNaN(instant.getTime()) ? "—" : localDateTime.format(instant);
}
