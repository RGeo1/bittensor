import { brush, type Ink } from './art'

const hero = [
  '........###......#.....',
  '......##www##..##w#....',
  '....##wwwwwww##wws#....',
  '...#wwwwwwwwwwwwss#....',
  '..#wwwwwwwwwwwwwww##...',
  '..#wwwwwwwwwwwwwwwsw#..',
  '.#wwwwwwwwswwwswwwsss#.',
  '.#wwswwwsswwwsswsssss#.',
  '#wwsswwswwwwssssssoos#.',
  '##sswwwswwsspssos#kkk#.',
  '.#sswsspssspptoo#kuuk#.',
  '.#osso#pso#pppto#kcck#.',
  '..#oo#bppo#bpppt#kcck#.',
  '..#to#bppp#bppptt#kk#..',
  '..#ptppppppppttttt#o#..',
  '...#ttppppppppttt#o#...',
  '....##ttttttttt##do#...',
  '.....#cc######ccccd#...',
  '....#ldcccllcccdlld##..',
  '...#llddcccdddlldddl#..',
  '...#ldd#dkkk#lddl#dd#..',
  '...#cck#lkck#llld#kk#..',
  '...#kkk#lkuk#llcd#tt#..',
  '....#t#llkck#lldd#pp#..',
  '.....##ddkkk#dddd###...',
  '......#kkkkkkkkk#......',
  '......#kkuk#kkuk#......',
  '.....#uuukk#uuukk#.....',
  '.....#ccckk#ccckk#.....',
  '.....######.#####......',
]
const bot = [
  '.......cc......',
  '.......#.......',
  '....#######....',
  '..##wwwwwww##..',
  '.#wsssssssss#..',
  '##s#########s##',
  '#c#kkckkkckk#c#',
  '#c#kkckkkckk#c#',
  '##s#kkkkkkk#s##',
  '..#sswwwwwss#..',
  '...##sssss##...',
  '..#s#######s#..',
  '..##.ucccu.##..',
  '......ccc......',
]
function palette(s: string, hair: boolean) {
  const choices: [RegExp, string, string, string][] = [
    [/红|red/i, '#ff988a', '#e44962', '#9e335c'],
    [/紫|violet|purple/i, '#dbc3ff', '#a06bf6', '#6648ae'],
    [/黄|金|gold|yellow/i, '#ffea89', '#f8ab52', '#c76a4e'],
    [/黑|black/i, '#5b5c8a', '#363357', '#262043'],
    [/绿|green|青/i, '#9affda', '#40cdaf', '#297883'],
    [/粉|pink/i, '#ffc4f0', '#fb87bf', '#aa4c87'],
    [/蓝|blue/i, '#8ee4ff', '#438aff', '#2449aa'],
    [/白|white|银/i, '#fffaff', '#d6daff', '#9198d6'],
  ]
  const m = choices.find((t) => t[0].test(s)) ?? choices[hair ? 7 : 6]
  return m.slice(1) as string[]
}
export function colors(hair: string, coat = hair) {
  const [w, s, o] = palette(hair.split(/[发髮、,，]/)[0], true)
  const [u, l, d] = palette(coat.split(/[发髮、,，]/).at(-1)!, false)
  return {
    '#': '#100f29',
    w,
    s,
    o,
    u,
    l,
    d,
    t: '#ed997a',
    p: '#ffcea0',
    k: '#242647',
    b: '#332140',
    c: '#6affed',
  }
}
type Colors = ReturnType<typeof colors>
function sprite(c: Ink, rows: string[], x: number, y: number, n: number, p: Colors, step = 0) {
  const { rect } = brush(c)
  rows.forEach((str, i) =>
    str.split('').forEach((ch, j) => {
      if (ch !== '.')
        rect(
          x + j * n,
          y + i * n - (i >= 26 && (j < 11 ? step === 1 : step === -1) ? n : 0),
          n,
          n,
          p[ch as keyof Colors],
        )
    }),
  )
}
export function portrait(c: Ink, p: Colors) {
  c.clearRect(0, 0, 24, 20)
  sprite(c, hero, 0, 0, 1, p)
}
export function actors(
  c: Ink,
  p: Colors,
  x: number,
  y: number,
  n: number,
  time: number,
  walk: boolean,
  bx: number,
  by: number,
) {
  const { glow, oval, star } = brush(c)
  const bob = Math.round(Math.sin(time / 400) * n)
  oval(x, y, 10 * n, 2 * n, '#090d2f99')
  oval(bx, by, 5 * n, n, '#090d2f77')
  const step = walk ? (Math.floor(time / 115) % 2 ? 1 : -1) : 0
  sprite(c, hero, x - 11 * n, y - 30 * n + (walk ? 0 : Math.min(0, bob)), n, p, step)
  const m = n === 3 ? 2 : n
  glow(bx, by - 14 * n, 13 * n, '#50fff046')
  sprite(c, bot, bx - 7 * m, by - 18 * n + bob, m, p)
  star(bx + 9 * m, by - 17 * n + bob, '#ffffcc', m)
  star(bx - 8 * m, by - 8 * n + bob, '#82fff2', m)
}
