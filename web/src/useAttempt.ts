import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ApiError, message, now, type Snapshot, type Task } from './api'

export const working = (status: string) => status === 'running' || status === 'validating'
type Action = 'accept' | 'execute' | 'submit'

// Only the active task owns a result poll. Closing the drawer keeps this hook mounted.
export function useAttempt(task: Task | undefined, refresh: () => void) {
  const id = task?.taskId
  const [snap, setSnap] = useState<Snapshot>(),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const [code, setCode] = useState(''),
    [time, setTime] = useState(now),
    [uncertain, setUncertain] = useState(false)
  const epoch = useRef(0),
    lock = useRef(false),
    expected = useRef<{ attempt?: string; run?: string }>({})
  const changed = useRef(refresh)
  changed.current = refresh
  const install = useCallback(
    (s: Snapshot, version: number) => {
      if (version !== epoch.current || s.taskId !== id) return false
      const { attempt, run } = expected.current
      if ((attempt && attempt !== s.attemptId) || (run && run !== s.runId && s.status !== 'expired'))
        return false
      setSnap(s)
      setUncertain(false)
      setTime(now())
      return true
    },
    [id],
  )
  const read = useCallback(async () => {
    if (!id || lock.current) return
    const version = ++epoch.current
    try {
      const result = await api.result(id)
      if (install(result, version)) {
        setError('')
        setCode('')
        if (!working(result.status)) changed.current()
      } else if (version === epoch.current) {
        setUncertain(true)
        setError('收到的结果版本已过时，请重新同步')
      }
    } catch (e) {
      if (version === epoch.current) {
        setUncertain(true)
        setError(message(e))
      }
    }
  }, [id, install])
  const attempt = task?.attemptId
  useEffect(() => {
    epoch.current++
    lock.current = false
    expected.current = {}
    setSnap(undefined)
    setError('')
    setCode('')
    setBusy(false)
    setUncertain(false)
    return () => {
      epoch.current++
    }
  }, [id])
  useEffect(() => {
    if (
      attempt &&
      !lock.current &&
      attempt !== expected.current.attempt &&
      snap?.attemptId !== attempt
    ) {
      expected.current = { attempt }
      void read()
    }
  }, [id, attempt, read])
  const s = snap?.taskId === id ? snap : undefined
  const remaining = s?.expiresAt ? Math.max(0, Math.ceil((Date.parse(s.expiresAt) - time) / 1000)) : null
  const expired =
    code === 'EXPIRED' || (remaining === 0 && s?.status !== 'passed' && s?.status !== 'validating')
  const status = expired ? 'expired' : (s?.status ?? task?.status ?? 'available')
  useEffect(() => {
    if (!s?.expiresAt || status === 'passed' || status === 'expired') return
    const timer = setInterval(() => setTime(now()), 250)
    return () => clearInterval(timer)
  }, [s?.expiresAt, status])
  useEffect(() => {
    if (!working(status) || busy) return
    let stopped = false,
      timer: number
    async function tick() {
      await read()
      if (!stopped) timer = window.setTimeout(tick, 1000)
    }
    timer = window.setTimeout(tick, 1000)
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [status, busy, read])

  async function act(action: Action, source?: string) {
    if (!id || lock.current || uncertain || working(status)) return
    const version = ++epoch.current
    lock.current = true
    setBusy(true)
    setError('')
    setCode('')
    try {
      if (action === 'accept') {
        const accepted = await api.accept(id)
        if (version !== epoch.current) return
        expected.current = { attempt: accepted.attemptId ?? undefined }
        if (accepted.status === 'accepted') {
          install(
            {
              taskId: id,
              runId: null,
              engine: null,
              events: [],
              checks: [],
              sourceId: null,
              draft: null,
              draftHash: null,
              score: null,
              receipt: null,
              error: null,
              ...accepted,
            },
            version,
          )
        } else if (!install(await api.result(id), version)) throw new Error('领取记录已变化，请同步')
      } else if (s?.attemptId && !expired) {
        if (action === 'execute' && source) {
          const run = await api.execute(id, s.attemptId, source)
          if (version !== epoch.current) return
          expected.current = { attempt: s.attemptId, run: run.runId }
          install(
            {
              ...s,
              sourceId: source,
              status: 'running',
              runId: run.runId,
              engine: null,
              error: null,
              events: [],
              draft: null,
              draftHash: null,
              score: null,
              checks: [],
              receipt: null,
            },
            version,
          )
          if (run.status !== 'running') install(await api.result(id), version)
        } else if (action === 'submit' && s.runId && s.draftHash && s.status === 'review') {
          expected.current = { attempt: s.attemptId, run: s.runId }
          const result = await api.submit(id, s.attemptId, s.runId, s.draftHash)
          if (!install(result, version)) throw new Error('响应与当前提交不符，请重新同步')
        }
      }
    } catch (e) {
      if (version !== epoch.current) return
      const reason = e instanceof ApiError ? e.code : 'OFFLINE'
      setCode(reason)
      setError(message(e))
      // Never retry a write implicitly, even if its response was lost.
      if (['OFFLINE', 'STALE_DRAFT', 'INTERNAL', 'CHAIN_UNAVAILABLE'].includes(reason)) {
        expected.current = {}
        setUncertain(true)
        try {
          const result = await api.result(id)
          if (install(result, version) && reason === 'OFFLINE') setError('已重新同步，请核对当前进度')
        } catch (err) {
          if (
            version === epoch.current &&
            err instanceof ApiError &&
            err.code === 'NOT_FOUND' &&
            action === 'accept'
          )
            setUncertain(false)
        }
      }
    } finally {
      if (version === epoch.current) {
        lock.current = false
        setBusy(false)
        changed.current()
      }
    }
  }
  function sync() {
    expected.current = {}
    void read()
  }
  return { s, status, remaining, busy, uncertain, error, code, sync, act }
}
export type Attempt = ReturnType<typeof useAttempt>
