import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Clock3,
  FileSearch,
  ShieldCheck,
  Bot,
  LoaderCircle,
  X,
  RefreshCw,
} from 'lucide-react'
import { clock, engine, preview, registered, short, verified, type Miner, type Task } from './api'
import { Checks, Draft, statusText, Warning, type Connection } from './shared'
import type { Query } from './Identity'
import { working, type Attempt } from './useAttempt'

type Props = {
  task: Task
  attempt: Attempt
  link: Connection
  miner: Query<Miner>
  identity: () => void
  close: () => void
  badges: string[]
}
function Quote({ text, highlight }: { text: string; highlight: boolean }) {
  const parts = highlight ? text.split(/(预计发布|尚未确认|传闻|计划发布)/) : [text]
  return <>{parts.map((v, i) => (i % 2 ? <mark key={i}>{v}</mark> : v))}</>
}
export function Station({ task, attempt, link, miner, identity, close, badges }: Props) {
  const { s, status, remaining, busy, uncertain, error, code, sync, act } = attempt
  const [source, pick] = useState(''),
    [changing, change] = useState(false)
  const [confirmation, setConfirmation] = useState('')
  const dialog = useRef<HTMLDialogElement>(null),
    scroll = useRef<HTMLDivElement>(null)
  const m = miner.data
  const ok = registered(m) && !miner.error && !!m?.hotkey
  const canAct = link.ready && !busy && !uncertain
  const ready = canAct && ok && !!link.net?.genesisHash
  const fingerprint = JSON.stringify([
    s?.attemptId,
    s?.runId,
    s?.draftHash,
    link.net?.genesisHash,
    link.net?.netuid,
    m?.uid,
    m?.hotkey,
  ])
  const review = status === 'review' && !changing && !!s
  const passed = status === 'passed'
  const choosing =
    !!s &&
    (changing || ['accepted', 'no_evidence', 'failed', 'rejected'].includes(status)) &&
    !passed &&
    status !== 'expired'
  const take = status === 'available' || status === 'expired'
  const dispatching = working(status)
  const bad = status === 'no_evidence'
  const confirmed = !!confirmation && confirmation === fingerprint && ready && review
  const draftReady = !!s?.draft && /^[a-f0-9]{64}$/.test(s.draftHash ?? '') && !!s.runId && !!s.attemptId
  const blocked = !!task.attemptId && !s && !take
  useEffect(() => {
    if (confirmed) dialog.current?.showModal()
    else {
      dialog.current?.close()
      setConfirmation('')
    }
  }, [confirmed])
  useEffect(() => {
    scroll.current?.scrollTo(0, 0)
  }, [status, changing])
  useEffect(() => {
    pick('')
    change(false)
  }, [s?.attemptId, s?.runId])
  function execute() {
    if (!source || !ready) return
    change(false)
    void act('execute', source)
  }
  function submit() {
    if (!confirmed || !draftReady) return
    setConfirmation('')
    void act('submit')
  }
  const security = (
    <div className="summary">
      <div className="spread">
        <b>目标 SN {link.net?.netuid ?? '—'}</b>
        <span>Miner UID {m?.uid ?? '—'}</span>
      </div>
      <div className="spread">
        <span>Miner Hotkey</span>
        <code title={m?.hotkey ?? ''}>{short(m?.hotkey)}</code>
      </div>
      <span>draftHash · SHA-256</span>
      <code>{s?.draftHash || '摘要缺失，请重新查证'}</code>
    </div>
  )
  return (
    <>
      <div className="stationTitle">
        <div className="spread">
          <em>{statusText(status)}</em>
          {remaining != null && !passed && (
            <strong className={'line ' + (remaining < 25 ? 'bad' : '')}>
              <Clock3 size={16} />
              {remaining} 秒
            </strong>
          )}
        </div>
        <h3>{task.title}</h3>
        <small>
          {task.taskId}　·　{task.rewardXp} XP {preview ? '（预览不发放）' : '（首次通过）'}
        </small>
      </div>
      <div className="scroll" ref={scroll}>
        <Warning
          text={error || (bad ? '' : s?.error?.message)}
          retry={uncertain || code === 'STALE_DRAFT' ? sync : undefined}
        />
        {!!miner.error && <Warning text="无法查询链上身份" retry={miner.refresh} />}
        {take && (
          <>
            {status === 'expired' && (
              <div className="warning">本次委托已过期，旧草稿已失效。重新领取将开始新的倒计时。</div>
            )}
            <p>{task.description}</p>
            <div className="instructions">
              <FileSearch size={32} />
              <h3>交付要求</h3>
              <p>从两条材料中选出一条可信来源，由 Agent 提取发布信息和证据原句。</p>
              <dl>
                <dt>领取后限时</dt>
                <dd>{task.ttlSeconds} 秒</dd>
                <dt>材料</dt>
                <dd>新品前瞻 / 新闻公告</dd>
                <dt>交付方式</dt>
                <dd>{preview ? '模拟确认' : '本人确认签名'}</dd>
              </dl>
            </div>
            {!ok && <p>请先检查 Miner 的注册状态。</p>}
          </>
        )}
        {blocked && !error && <p>正在同步最新进度…</p>}
        {choosing && (
          <>
            {bad && (
              <div className="warning">“预计发布”仅代表计划，不能证明事件已经发生。请换一条来源。</div>
            )}
            {status === 'rejected' && (
              <>
                <h3>链下评分 {s.score ?? '—'} / 100</h3>
                <Checks snap={s} />
              </>
            )}
            <h4>选择一条材料交给 Agent</h4>
            {s.sources.map((item) => (
              <button
                key={item.id}
                aria-pressed={source === item.id}
                className={'source ' + (source === item.id ? 'selected' : '')}
                onClick={() => pick(item.id)}
              >
                <b>{item.label}</b>
                <span>
                  <Quote text={item.text} highlight={bad && s.sourceId === item.id} />
                </span>
              </button>
            ))}
          </>
        )}
        {dispatching && (
          <div className="progress">
            <Bot size={60} />
            <h3>{status === 'running' ? 'Agent 正在查证材料' : '交付已送出，等待验收'}</h3>
            <p>{status === 'running' ? '正在等待提取结果' : '等待验签、核对 UID 与链下评分'}</p>
          </div>
        )}
        {review && (
          <>
            <div className="line">
              <ShieldCheck className="mint" />
              逐项复核 · {engine(s.engine)}
            </div>
            <Draft snap={s} />
            {security}
            {!draftReady && <Warning text="草稿不完整，请重新查证" />}
          </>
        )}
        {passed && s && (
          <>
            <Checks snap={s} />
            {verified(s) && badges.length > 0 && (
              <div className="notice">徽章 · {badges.join('、')}</div>
            )}
            {preview && <p>仅演练交付流程，未签名、未验签、未发放 XP。</p>}
            <Draft snap={s} />
          </>
        )}
        {s && s.events.length > 0 && status !== 'expired' && (
          <details open={dispatching}>
            <summary>执行记录 · {engine(s.engine)}</summary>
            {s.events.map((ev, i) => (
              <p className="log" key={i}>
                {clock(ev.at)}　{ev.message}
              </p>
            ))}
          </details>
        )}
      </div>
      <footer>
        {uncertain ? (
          <button className="secondary full" onClick={sync}>
            <RefreshCw />
            重新同步结果
          </button>
        ) : passed ? (
          <button className="primary full" onClick={close}>
            回到城市
          </button>
        ) : dispatching || blocked ? (
          <button className="secondary full" disabled>
            <LoaderCircle className="spin" />
            等待结果
          </button>
        ) : !ok || (code === 'NOT_REGISTERED' && !m?.registered) ? (
          <button className="primary full" onClick={identity}>
            检查 Miner 身份
          </button>
        ) : take ? (
          <button className="primary full" disabled={!canAct} onClick={() => act('accept')}>
            {status === 'expired' ? '重新领取' : '领取委托'}
            <ArrowRight />
          </button>
        ) : review ? (
          <>
            <button
              className="secondary"
              disabled={busy}
              onClick={() => {
                change(true)
                pick('')
              }}
            >
              换来源
            </button>
            <button
              className="primary"
              disabled={!ready || !draftReady}
              onClick={() => setConfirmation(fingerprint)}
            >
              <ShieldCheck />
              {preview ? '复核模拟交付' : '复核签名'}
            </button>
          </>
        ) : choosing ? (
          <>
            {changing && (
              <button className="secondary" onClick={() => change(false)}>
                返回
              </button>
            )}
            <button className="primary" disabled={!source || !ready} onClick={execute}>
              <Bot />派 Agent 查证
            </button>
          </>
        ) : null}
      </footer>
      <dialog
        ref={dialog}
        onCancel={() => setConfirmation('')}
        className="box confirm"
        aria-label="确认交付"
      >
        <div className="spread">
          <h3>{preview ? '确认模拟交付' : '授权本次签名'}</h3>
          <button className="icon" aria-label="关闭确认" onClick={() => setConfirmation('')}>
            <X />
          </button>
        </div>
        {confirmed && s && (
          <>
            <Draft snap={s} />
            {security}
            <p>{preview ? '预览不会调用钱包或发放 XP。' : '只授权本机 Miner 对以上草稿签名一次。'}</p>
            <button className="primary full" disabled={busy || !ready} onClick={submit}>
              <ShieldCheck />
              {preview ? '确认模拟交付' : '确认签名并交付'}
            </button>
          </>
        )}
      </dialog>
    </>
  )
}
