// Original pixel scenery. All geometry uses a 640 × 360 logical canvas.
export type Ink = CanvasRenderingContext2D
export function brush(c: Ink) {
  let seed = 831
  const rand = (n: number) => {
    seed = (seed * 16807) % 2147483647
    return Math.floor((n * seed) / 2147483647)
  }
  function rect(x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color
    c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }
  function line(x: number, y: number, a: number, b: number, color: string, width = 1) {
    const n = Math.max(Math.abs(x - a), Math.abs(y - b), 1)
    for (let i = 0; i <= n; i++) rect(x + ((a - x) * i) / n, y + ((b - y) * i) / n, width, width, color)
  }
  function oval(x: number, y: number, w: number, h: number, color: string) {
    for (let i = -h; i <= h; i++) {
      const d = Math.round(w * Math.sqrt(1 - (i * i) / (h * h)))
      rect(x - d, y + i, 2 * d + 1, 1, color)
    }
  }
  function glow(x: number, y: number, r: number, col: string) {
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, col)
    g.addColorStop(1, col.slice(0, 7) + '00')
    c.fillStyle = g
    c.fillRect(x - r, y - r, r * 2, r * 2)
  }
  function star(x: number, y: number, col: string, n = 2) {
    rect(x - n, y, n * 2 + 1, 1, col)
    rect(x, y - n, 1, n * 2 + 1, col)
    rect(x, y, 1, 1, '#fff')
  }
  return { rect, line, oval, glow, star, rand }
}
const light = '#76ffed',
  ink = '#100f2c',
  lilac = '#ae86ff',
  orange = '#ffad75'
const glyphs: Record<string, string> = {
  T: '11111001000010000100001000010000100',
  A: '01110100011000111111100011000110001',
  O: '01110100011000110001100011000101110',
  X: '10001100010101000100010101000110001',
}
function sign(c: Ink, x: number, y: number, text: string, col: string, n = 1) {
  const { rect } = brush(c)
  for (const letter of text) {
    glyphs[letter].split('').forEach((v, i) => {
      if (+v) rect(x + (i % 5) * n, y + Math.floor(i / 5) * n, n, n, col)
    })
    x += 6 * n
  }
}

export function skyline(c: Ink, home: boolean) {
  const { rect, line, oval, glow, star, rand } = brush(c)
  const sky = c.createLinearGradient(0, 0, 0, home ? 225 : 137)
  ;['#100f32', '#272060', '#52349a', '#9b54bf', '#fa8fa8'].forEach((v, i) => sky.addColorStop(i / 4, v))
  c.fillStyle = sky
  c.fillRect(0, 0, 640, 360)
  for (let i = 0; i < 400; i++) {
    const x = rand(640),
      y = rand(155)
    if (i % 18 === 0) star(x, y, i % 3 ? '#ffdeff' : light, rand(2) + 1)
    else rect(x, y, 1, 1, ['#ae9dff', '#ffdeff', '#7462bc'][i % 3])
  }
  const mx = home ? 522 : 353,
    my = home ? 69 : 45,
    r = home ? 22 : 15
  glow(mx, my, 78, '#f6b8fe55')
  glow(mx, my, r * 1.5, '#ffcfff66')
  oval(mx, my, r, r, '#ffe5cc')
  oval(mx - 2, my - 3, r - 3, r - 3, '#fff1d7')
  for (let i = 0; i < 17; i++)
    rect(mx + rand(r) - r / 2, my + rand(r) - r / 2, rand(4) + 2, 2, '#ffddcc')
  for (let i = 0; i < 17; i++) {
    const x = rand(640),
      y = rand(home ? 100 : 50) + 42
    for (let j = 0; j < 7; j++) {
      const w = rand(53) + 6,
        h = rand(6) + 1
      rect(x + rand(40), y + h * 2, w, h, '#db83ff24')
    }
    rect(x - 17, y + 10, rand(68), 1, '#ffbcdf66')
  }
  for (const [x, y] of [
    [307, 65],
    [426, 36],
    [582, 78],
    [228, 26],
  ]) {
    line(x, y, x + 24, y - 10, '#b0e7ff66')
    line(x, y, x + 7, y - 3, '#edfeff')
  }
  // Multiple layers of windows, rooftop machinery, radio masts and lit façades.
  function tower(x: number, y: number, w: number, l: number) {
    const face = ['#744d9e', '#553e90', '#342d72', '#201e51', '#151532'][l]
    const side = ['#895fb4', '#674ba2', '#473891', '#383072', '#28235c'][l]
    const accent = [light, '#ff6cac', lilac, '#71adff', orange][rand(5)]
    const edge = Math.floor(w * 0.26)
    rect(x, y, w, 280, face)
    rect(x, y, edge, 280, side)
    rect(x, y, w, 1, l < 2 ? '#ca8de6' : '#895fda')
    rect(x + edge + 2, y - 4, w / 3, 4, face)
    if (rand(3)) {
      const k = x + rand(w - 4) + 2,
        h = rand(18) + 8
      rect(k, y - h, 1, h, face)
      rect(k - 1, y - 7, 3, 7, face)
      rect(k, y - h, 1, 2, '#ff7899')
      if (l >= 3) glow(k, y - h, 5, '#ff579a80')
    }
    const pitch = l + 3
    for (let u = x + 2; u < x + w - 2; u += pitch) {
      const col = rand(2) ? accent : orange
      for (let v = y + 4; v < (home ? 275 : 165); v += pitch + 1) {
        const lit = rand(10)
        rect(
          u,
          v,
          l < 2 ? 1 : pitch - 3,
          rand(2) + 1,
          lit < 3 ? col + (l < 2 ? '77' : 'ee') : lit < 6 ? '#b394ff44' : '#100d3026',
        )
      }
    }
    if (l >= 2) {
      for (let v = y + 10; v < 235; v += 18) rect(x + edge, v, w - edge, 2, '#100c2a70')
      rect(x + edge, y + 2, 1, rand(46) + 10, accent)
      rect(x + 1, y + 2, w - 2, 1, accent)
      glow(x + edge, y + 2, 17, accent + '55')
    }
  }
  for (let l = 0; l < 4; l++) {
    for (let x = -8; x < 640;) {
      const w = rand(11 + l * 8) + 8 + l * 4
      tower(x, (home ? 130 : 72) + l * (home ? 21 : 12) - rand(home ? 39 : 27), w, l)
      x += w + rand(4)
    }
  }
  if (home) {
    tower(369, 92, 22, 2)
    tower(355, 109, 48, 3)
    tower(333, 145, 45, 4)
    tower(570, 96, 30, 3)
    tower(562, 125, 64, 4)
    tower(615, 82, 55, 4)
    for (const [x, y] of [
      [369, 96],
      [573, 101],
      [618, 91],
    ]) {
      for (let i = 0; i < 4; i++) rect(x, y + i * 4, 18, 2, '#cda0ff')
    }
    rect(571, 139, 47, 26, ink)
    rect(573, 141, 43, 22, '#513465')
    sign(c, 577, 145, 'TAO', '#ffb599', 2)
    glow(594, 153, 33, '#ff778746')
    rect(361, 117, 16, 40, ink)
    rect(363, 119, 12, 36, '#2b3472')
    ;['T', 'A', 'O'].forEach((t, i) => sign(c, 367, 123 + i * 10, t, light))
    glow(368, 136, 26, '#38ffd738')
  }
}
export function train(c: Ink, y: number) {
  const { rect, line, glow } = brush(c)
  for (let x = 4; x < 660; x += 83) {
    rect(x, y, 10, 74, ink)
    rect(x + 1, y, 2, 74, '#433479')
    line(x - 12, y, x + 3, y + 14, ink, 4)
    line(x + 19, y, x + 4, y + 14, ink, 4)
  }
  rect(0, y - 3, 640, 9, ink)
  rect(0, y - 2, 640, 2, '#6254a1')
  rect(0, y + 1, 640, 1, '#a87bed')
  for (let x = 0; x < 640; x += 26) {
    rect(x, y + 4, 10, 1, orange)
    glow(x + 5, y + 4, 13, '#ffbf8738')
  }
  for (let x = 170; x < 522; x += 59) {
    rect(x, y - 17, 58, 13, '#7878c8')
    rect(x + 1, y - 18, 56, 2, '#d7bbff')
    rect(x, y - 15, 58, 7, '#22205a')
    rect(x, y - 7, 58, 2, '#ff7aa7')
    for (let i = 3; i < 55; i += 9) rect(x + i, y - 14, 7, 4, i % 2 ? '#ffca91' : '#fba477')
    rect(x + 43, y - 16, 6, 12, '#423d81')
    rect(x + 44, y - 14, 4, 4, light)
  }
  for (let i = 0; i < 10; i++) rect(524 + i, y - 17 + i, 1, 13 - i, '#aca3f2')
  rect(528, y - 7, 6, 2, '#ffe99f')
  glow(536, y - 7, 14, '#ffdd8588')
}
export function terrace(c: Ink) {
  const { rect, line, oval, glow, rand } = brush(c)
  const y = 242
  rect(0, y, 640, 120, '#282356')
  for (let x = -60; x < 680; x += 31) line(x, y, x + (x - 465) * 0.47, 360, '#171537', 2)
  for (let i = 0; i < 7; i++) {
    const v = y + i * 10 + i * i * 2
    rect(0, v, 640, 2, '#171537')
    rect(0, v + 2, 640, 1, '#474070')
  }
  for (let i = 0; i < 290; i++)
    rect(rand(640), y + rand(118), rand(18), 1, rand(2) ? '#8971e531' : '#090c271f')
  for (let x = 1; x < 660; x += 32) {
    rect(x, 221, 3, 23, ink)
    rect(x, 221, 1, 23, '#9a88e1')
    rect(x - 2, 219, 7, 4, ink)
    rect(x - 1, 219, 5, 2, '#8fffe7')
  }
  for (const v of [222, 232, 241]) {
    rect(0, v, 640, 3, '#14132e')
    rect(0, v, 640, 1, '#8666b3')
  }
  // Raised illuminated landing pad.
  const cx = 466
  glow(cx, 264, 127, '#7057f166')
  for (const [w, h, dy, col] of [
    [100, 30, 8, ink],
    [97, 28, 5, '#454080'],
    [96, 28, 3, '#6f6eb2'],
    [95, 28, 0, '#151b40'],
    [89, 25, 0, '#4cdccd'],
    [86, 24, 0, '#2e3566'],
    [78, 21, 0, '#6668aa'],
    [77, 20, 0, '#262956'],
  ] as const)
    oval(cx, 267 + dy, w, h, col)
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8,
      x = cx + Math.round(93 * Math.cos(a)),
      v = 267 + Math.round(26 * Math.sin(a))
    rect(x - 3, v, 7, 2, light)
    glow(x, v, 10, '#52ffdc66')
  }
  for (const x of [306, 557, 627]) {
    const v = x === 557 ? 314 : 284
    rect(x, v, 49, 57, ink)
    rect(x + 2, v + 2, 45, 53, '#353166')
    rect(x, v, 49, 3, '#796cb4')
    for (let i = 0; i < 6; i++) rect(x + 7, v + 8 + i * 4, 34, 2, '#1a1943')
    rect(x + 5, v + 33, 5, 2, orange)
    rect(x + 13, v + 33, 3, 2, light)
  }
  for (const x of [341, 595]) {
    rect(x, 189, 4, 70, ink)
    rect(x + 1, 190, 1, 68, '#6357a7')
    rect(x - 2, 245, 8, 13, ink)
    rect(x - 3, 187, 10, 23, ink)
    rect(x - 1, 189, 6, 18, '#ff926f')
    rect(x, 190, 4, 16, '#ffdd99')
    glow(x + 2, 198, 30, '#ff775380')
  }
  for (let i = 0; i < 40; i++) {
    const x = 366 + rand(200),
      v = 160 + rand(100)
    rect(x, v, 1, rand(3) + 1, light + '99')
  }
}
