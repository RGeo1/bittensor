import { useEffect, useState } from 'react'
import { Bot, ChevronRight, Factory, Landmark, ListChecks, LogOut, X } from 'lucide-react'
import { Face, Scene } from './Scene'
import { api, clock, preview, registered, verified, type Agent, type Miner } from './api'
import { NetworkButton, ReceiptView, TaskList, usePoll, Warning, type Connection } from './shared'
import { Identity, type Query } from './Identity'
import { Station } from './Station'
import { useAttempt, working } from './useAttempt'
import './world.css'

type Panel = 'hall' | 'factory' | 'profile' | ''
type Props = { agent: Agent; miner: Query<Miner>; link: Connection }
export default function World({ agent, miner, link }: Props) {
  const tasks = usePoll(api.tasks, 2000)
  const rewards = usePoll(api.rewards, 0)
  const [selected, select] = useState(sessionStorage.taskId || '')
  const [panel, show] = useState<Panel>(sessionStorage.panel === 'factory' ? 'factory' : '')
  const [target, move] = useState({ x: 320, y: 246 })
  const items = tasks.data?.items ?? []
  const available = items.filter((t) => t.status === 'available')
  const active = items.find((t) => !['available', 'expired', 'passed'].includes(t.status))
  const chosen = items.find((t) => t.taskId === selected)
  const task = panel === 'factory' && chosen ? chosen : (active ?? available[0] ?? chosen ?? items[0])
  const attempt = useAttempt(task, () => {
    void tasks.refresh()
    void rewards.refresh()
  })
  const { s, status, code } = attempt
  const success = verified(s)
  useEffect(() => {
    if (code === 'CHAIN_UNAVAILABLE') void link.refresh()
    if (code === 'NOT_REGISTERED') void miner.refresh()
  }, [code, link.refresh, miner.refresh])
  useEffect(() => {
    sessionStorage.panel = panel
    function esc(e: KeyboardEvent) {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) show('')
    }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [panel])
  function open(id?: string) {
    if (id) {
      sessionStorage.taskId = id
      select(id)
    }
    move({ x: 366, y: 251 })
    show(id ? 'factory' : 'hall')
  }
  function profile() {
    void miner.refresh()
    void rewards.refresh()
    show('profile')
  }
  function close() {
    show('')
    move({ x: 320, y: 246 })
  }
  const hints = {
    available: '点击情报工厂，领取一份委托',
    accepted: '选择一条材料，派我查证',
    running: '正在查证你选择的材料',
    no_evidence: '证据不足，请更换来源',
    review: '请复核原句和发布信息',
    validating: '正在等待验收结果',
    rejected: '请核对退回原因后重试',
    passed: preview ? '模拟交付已完成' : success ? '交付已通过，可查看回执' : '等待验签回执',
    expired: '委托已过期，可重新领取',
    failed: '查证失败，请打开工厂重试',
  }
  const hint = !task ? '暂无委托，等待 Owner 发布' : hints[status]
  const m = miner.data
  const light = working(status) ? 'working' : success ? 'verified' : available.length ? 'new' : ''
  return (
    <div className="world">
      <Scene avatar={agent.avatar} target={target} move={move} working={status === 'running'} />
      <header>
        <button className="profile" onClick={profile}>
          <Face avatar={agent.avatar} />
          <span>
            {agent.avatar.name}
            <small>
              {!link.ready || miner.error
                ? '身份待查询'
                : registered(m)
                  ? '链上 UID ' + m?.uid
                  : '未注册'}
              　<b>应用 {rewards.data?.totalXp ?? '—'} XP</b>
            </small>
          </span>
          <ChevronRight />
        </button>
        <NetworkButton link={link} />
      </header>
      <button
        className="building hall"
        aria-label="任务大厅"
        onClick={() => {
          move({ x: 231, y: 243 })
          show('hall')
        }}
      >
        <span>
          <Landmark />
          任务大厅 <b>{available.length}</b>
        </span>
      </button>
      <button
        className={'building factory ' + light}
        aria-label="情报工厂"
        onClick={() => open(task?.taskId)}
      >
        <span>
          <Factory />
          情报工厂
          <i />
        </span>
      </button>
      <button className="ticker" onClick={() => open(task?.taskId)}>
        <Bot />
        <span>
          <b>Agent</b>　{hint}
          {s?.events.at(-1) && <small>{s.events.at(-1)?.message}</small>}
        </span>
        <ChevronRight className="end" />
      </button>
      {!panel && (
        <div className="offline">
          <Warning
            text={
              link.detail
                ? link.detail + ' · 最近同步 ' + clock(link.net?.lastSyncAt)
                : tasks.error || miner.error
            }
            retry={() => {
              void link.refresh()
              void tasks.refresh()
              void miner.refresh()
            }}
          />
        </div>
      )}
      {panel && (
        <>
          <div className="scrim" />
          <aside className="drawer" aria-label="任务侧栏">
            <div className="drawerHead">
              <div className="line">
                {panel === 'hall' ? (
                  <ListChecks />
                ) : panel === 'factory' ? (
                  <Factory />
                ) : (
                  <Face avatar={agent.avatar} />
                )}
                <h3>
                  {panel === 'hall' ? '任务大厅' : panel === 'profile' ? 'Miner 身份' : '情报工厂'}
                </h3>
              </div>
              {panel !== 'hall' && (
                <button className="quiet end" onClick={() => show('hall')}>
                  任务大厅
                </button>
              )}
              <button className="icon" onClick={close} aria-label="关闭侧栏">
                <X />
              </button>
            </div>
            {link.detail && (
              <Warning
                text={link.detail + ' · 最近同步 ' + clock(link.net?.lastSyncAt)}
                retry={() => {
                  void link.refresh()
                  void miner.refresh()
                  if (s) attempt.sync()
                }}
              />
            )}
            <Warning text={tasks.error} retry={tasks.refresh} />
            {panel === 'profile' ? (
              <div className="scroll">
                <Identity link={link} miner={miner} agent={agent} />
                <h4>
                  应用内 XP · {rewards.data?.totalXp ?? '—'}　{rewards.data?.badges.join('、')}
                </h4>
                <Warning text={rewards.error} retry={rewards.refresh} />
                <h3>历史回执</h3>
                {rewards.data?.receipts.length ? (
                  rewards.data.receipts.map((r) => <ReceiptView r={r} key={r.receiptId} />)
                ) : (
                  <p>暂时没有回执</p>
                )}
                <a className="line" href="/">
                  <LogOut />
                  返回角色入口
                </a>
              </div>
            ) : panel === 'hall' ? (
              <div className="scroll">
                <p>
                  可领委托 {available.length}　·　我的记录 {items.length - available.length}
                </p>
                <TaskList items={items} choose={open} selected={task?.taskId} />
              </div>
            ) : task ? (
              <Station
                key={task.taskId}
                attempt={attempt}
                task={task}
                link={link}
                miner={miner}
                identity={profile}
                close={close}
                badges={rewards.data?.badges ?? []}
              />
            ) : (
              <p className="pad">正在同步委托…</p>
            )}
          </aside>
        </>
      )}
    </div>
  )
}
