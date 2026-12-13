// SQLite can return the API's UTC timestamps without an offset.
export function apiDate(value) {
  return new Date(/(Z|[+-]\d\d:\d\d)$/i.test(value) ? value : value + 'Z')
}

export function localMinute(value) {
  const date = apiDate(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
