import { useEffect, useState } from 'react'
import { apiDate } from './eventTime'

export function useUpcoming(value) {
  const start = apiDate(value).getTime()
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    if (!(start > now)) return
    // Browser timers overflow beyond about 24 days.
    const timer = setTimeout(() => setNow(Date.now()), Math.min(start - Date.now(), 2147483647))
    return () => clearTimeout(timer)
  }, [start, now])

  return start > now
}
