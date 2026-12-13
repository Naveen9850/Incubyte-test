// SQLite can return the API's UTC timestamps without an offset.
export function apiDate(value) {
  return new Date(/(Z|[+-]\d\d:\d\d)$/i.test(value) ? value : value + 'Z')
}
