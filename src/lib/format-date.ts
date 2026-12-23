const dateTimeFormat = new Intl.DateTimeFormat("pl-PL", {
  dateStyle: "medium",
  timeStyle: "short",
  // Workers run in UTC, so the organizer's time zone has to be explicit.
  timeZone: "Europe/Warsaw",
});

export function formatDateTime(isoDate: string) {
  return dateTimeFormat.format(new Date(isoDate));
}
