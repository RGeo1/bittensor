import { useEffect, useState, useRef, useCallback } from 'react'
import {
  AlertCircle,
  Check,
  ChevronDown,
  Copy,
  RefreshCw,
  X,
  RadioTower,
  ShieldCheck,
  ShieldAlert,
} from 'lucide-react'
import {
  api,
  preview,
  active,
  clock,
  engine,
  message,
  onChange,
  short,
  states,
  verified,
  type Snapshot,
  type Status,
  type Network,
  type Receipt,
} from './api'

export function usePoll<T>(load: () => Promise<T>, delay: number, enabled = true, key = '') {
  const [data, setData] = useState<T>(),
    [error, setError] = useState('')
  const fn = useRef(load)
  fn.current = load
  const revision = useRef(0)
  const refresh = useCallback(async () => {
    const i = ++revision.current
    try {
      const next = await fn.current()
      if (i === revision.current) {
        setData(next)
        setError('')
      }
    } catch (e) {
      if (i === revision.current) setError(message(e))
    }
  }, [])
  useEffect(() => {
    setData(undefined)
    setError('')
    if (!enabled) return
    let stopped = false,
      timer: number
    async function tick() {
      if (!document.hidden || !delay) await refresh()
      if (!stopped && delay) timer = window.setTimeout(tick, delay)
    }
    void tick()
    const visible = () => {
      if (!document.hidden) void refresh()
    }
    if (delay) document.addEventListener('visibilitychange', visible)
    const off = delay ? onChange(visible) : undefined
    return () => {
      document.removeEventListener('visibilitychange', visible)
      revision.current++
      stopped = true
      clearTimeout(timer)
      off?.()
    }
  }, [enabled, key, delay, refresh])
  return { data, error, refresh }
}
export function useNetwork() {
  const query = usePoll(api.network, 3000)
  const net = query.data
  return {
    ...query,
    net,
    ready: !!active(net) && !query.error,
    detail:
      query.error || (net && !active(net) ? (net.connected ? '子网尚未激活' : '本地链已断开') : ''),
  }
}
export type Connection = ReturnType<typeof useNetwork>
export function Brand() {
  return (
    <a className="brand" href="/">
      <img src="/mark.svg" alt="" />
      TAO <span>WORLD</span>
    </a>
  )
}
export function Warning({ text, retry }: { text?: string; retry?: () => void }) {
  return text ? (
    <div className="warning" role="alert">
      <AlertCircle size={17} />
      <span>{text}</span>
      {retry && (
        <button type="button" onClick={retry}>
          <RefreshCw size={14} />
          重试
        </button>
      )}
    </div>
  ) : null
}
export function NetworkPanel({ net }: { net?: Network }) {
  return (
    <dl>
      <dt>网络</dt>
      <dd>{preview ? '开发预览' : 'Bittensor Localnet'}</dd>
      <dt>子网</dt>
      <dd>
        SN {net?.netuid ?? '—'} · {net?.active ? '已激活' : '未激活'}
      </dd>
      <dt>Owner</dt>
      <dd title={net?.owner ?? ''}>{short(net?.owner)}</dd>
      <dt>区块高度</dt>
      <dd>#{net?.block ?? '—'}</dd>
      <dt>创世区块</dt>
      <dd title={net?.genesisHash ?? ''}>{short(net?.genesisHash)}</dd>
      <dt>最近同步</dt>
      <dd>{clock(net?.lastSyncAt)}</dd>
    </dl>
  )
}
export function NetworkButton({ link }: { link: Connection }) {
  const [open, toggle] = useState(false)
  const { net, ready, detail, refresh } = link
  return (
    <div className="net">
      <button type="button" className="pill" onClick={() => toggle(!open)} aria-expanded={open}>
        <i className={ready ? 'dot' : 'dot off'} />
        {preview ? '预览网络' : 'Localnet'}
        <span>
          {detail
            ? '未连接'
            : net
              ? 'SN ' + (net.netuid ?? '—') + '  ·  #' + (net.block ?? '—')
              : '同步中'}
        </span>
        <ChevronDown size={15} />
      </button>
      {open && (
        <section className="popover box">
          <div className="line">
            <RadioTower />
            子网信息
            <button className="icon end" aria-label="关闭网络面板" onClick={() => toggle(false)}>
              <X />
            </button>
          </div>
          <NetworkPanel net={net} />
          <Warning text={detail} />
          <button className="secondary full" onClick={refresh}>
            <RefreshCw />
            刷新状态
          </button>
        </section>
      )}
    </div>
  )
}
export function CopyId({ value }: { value: string }) {
  const [hint, set] = useState('')
  return (
    <button
      title="复制编号"
      className="copy"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          set('已复制')
        } catch {
          set('请手动选择编号')
        }
        setTimeout(() => set(''), 2000)
      }}
    >
      {value} <Copy size={14} />
      {hint}
    </button>
  )
}
export const statusText = (s: Status) => (s === 'passed' && preview ? '预览完成' : states[s])
export function Draft({ snap: s }: { snap: Snapshot }) {
  const d = s.draft
  if (!d) return null
  const src = s.sources.find((x) => x.id === d.sourceId)
  const index = src?.text.indexOf(d.quote) ?? -1
  return (
    <>
      <h4>证据原文 · {src?.label || d.sourceId}</h4>
      <blockquote>
        {index >= 0 && src ? (
          <>
            {src.text.slice(0, index)}
            <mark>{d.quote}</mark>
            {src.text.slice(index + d.quote.length)}
          </>
        ) : (
          d.quote
        )}
      </blockquote>
      <dl>
        <dt>公司</dt>
        <dd>{d.company}</dd>
        <dt>产品</dt>
        <dd>{d.product}</dd>
        <dt>发布日期</dt>
        <dd>{d.eventDate}</dd>
        <dt>来源 ID</dt>
        <dd>{d.sourceId}</dd>
      </dl>
    </>
  )
}
export function ReceiptView({ r }: { r: Receipt }) {
  const ok = !preview && r.signatureVerified && r.passed
  return (
    <div className={'receipt ' + (ok ? 'ok' : '')}>
      <div className="line">
        {ok ? <ShieldCheck /> : <ShieldAlert />}
        <strong>
          {preview
            ? '模拟回执 · 未验签'
            : ok
              ? '签名已验证 · 已通过'
              : r.signatureVerified
                ? '签名已验证 · 退回'
                : '未验证签名'}
        </strong>
      </div>
      <dl>
        <dt>应用回执</dt>
        <dd>
          <CopyId value={r.receiptId} />
        </dd>
        <dt>任务编号</dt>
        <dd>{r.taskId}</dd>
        <dt>子网 / Miner</dt>
        <dd>
          SN {r.netuid} / UID {r.minerUid}
        </dd>
        <dt>成员核验区块</dt>
        <dd>{r.membershipCheckedAtBlock ?? '—'}</dd>
        <dt>{preview ? '模拟评分' : '链下评分'}</dt>
        <dd>
          {r.score} / 100 · {engine(r.engine)}
        </dd>
        <dt>应用内奖励</dt>
        <dd>+{ok ? r.xpGranted : 0} XP</dd>
      </dl>
    </div>
  )
}
export function Checks({ snap: s }: { snap: Snapshot }) {
  return (
    <>
      {s.receipt && s.status === 'passed' && (preview || verified(s)) ? (
        <ReceiptView r={s.receipt} />
      ) : s.status === 'passed' ? (
        <Warning text="等待匹配的验签回执" />
      ) : null}
      {s.checks.map((c) => (
        <div className={'line check ' + (c.passed ? '' : 'bad')} key={c.key}>
          {c.passed ? <Check /> : <X />}
          {c.message || c.key}
          <b className="end">{c.points} 分</b>
        </div>
      ))}
    </>
  )
}
export function TaskList({
  items,
  choose,
  selected,
}: {
  items: import('./api').Task[]
  choose: (id: string) => void
  selected?: string
}) {
  return (
    <div className="tasklist">
      {items.length === 0 && <p className="muted">暂无委托，等待 Owner 发布。</p>}
      {items.map((t) => (
        <button
          className={selected === t.taskId ? 'row selected' : 'row'}
          key={t.taskId}
          onClick={() => choose(t.taskId)}
        >
          <span>
            <strong>{t.title}</strong>
            <small>
              {t.taskId} · {clock(t.publishedAt)}
            </small>
          </span>
          <em>{statusText(t.status)}</em>
        </button>
      ))}
    </div>
  )
}
