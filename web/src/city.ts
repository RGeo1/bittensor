import { brush, skyline, train, type Ink } from './art'

const dark = '#100e2e',
  mint = '#5fffdc',
  amber = '#ffc078'
export function town(c: Ink) {
  const { rect, line, oval, glow, rand } = brush(c)
  function block(x: number, y: number, w: number, h: number, top: string, left: string, right: string) {
    const d = w / 2
    for (let i = -w; i <= w; i++) {
      const rise = Math.floor(Math.abs(i) / 2)
      rect(x + i, y - d + rise, 1, 2 * (d - rise) + 1, top)
      rect(x + i, y + d - rise, 1, h, i < 0 ? left : right)
    }
    line(x - w, y, x, y + d, '#cdb6ff66')
    line(x, y + d, x + w, y, '#f3d4ff70')
  }
  function lamp(x: number, y: number) {
    oval(x, y, 7, 2, '#100e37aa')
    rect(x - 3, y - 6, 7, 7, dark)
    rect(x - 1, y - 35, 3, 33, dark)
    rect(x, y - 33, 1, 27, '#675fb3')
    rect(x - 4, y - 39, 9, 11, dark)
    rect(x - 2, y - 37, 5, 7, '#ff995c')
    rect(x - 1, y - 36, 3, 5, '#fffeca')
    glow(x, y - 33, 22, '#ffa450ad')
    glow(x, y, 21, '#ff9b672e')
  }
  function tree(x: number, y: number) {
    block(x, y - 4, 10, 5, '#434675', '#282440', dark)
    rect(x - 1, y - 18, 3, 15, dark)
    for (const [dx, dy] of [
      [0, 0],
      [-4, -5],
      [4, -6],
      [0, -11],
    ]) {
      oval(x + dx, y + dy - 13, 7, 7, '#10213d')
      oval(x + dx - 1, y + dy - 15, 6, 5, '#12526a')
      oval(x + dx - 2, y + dy - 17, 4, 3, '#288586')
      rect(x + dx - 4, y + dy - 18, 4, 1, '#51bea6')
    }
  }
  function building(x: number, y: number, factory: boolean) {
    const neon = factory ? mint : '#ffc172'
    block(x, y + 64, 114, 9, '#535389', '#393969', '#2c284f')
    block(x, y + 64, 106, 3, '#454477', '#6a5486', dark)
    block(x, y + 55, 98, 10, '#524384', '#201e4c', '#18153e')
    block(x, y, 92, 59, '#595696', '#34316b', '#272359')
    for (const dir of [1, -1]) {
      for (let i = 5; i < 91; i += 7) {
        const a = x + i * dir,
          b = y + 46 - i / 2
        for (let k = 0; k < 3; k++) {
          const v = b + k * 15 + 7
          rect(a - 2, v, 5, 12, dark)
          const col = rand(6) ? (k === 0 ? neon : rand(3) ? amber : '#ec8263') : '#48477a'
          rect(a - 1, v + 1, 3, 8, col)
          rect(a - 1, v + 5, 3, 1, '#53294477')
          glow(a, v + 4, 8, col + '40')
        }
      }
      for (let i = 0; i < 92; i += 23) {
        const a = x + i * dir,
          b = y + 46 - i / 2
        rect(a - 2, b, 5, 58, dark)
        rect(a - 1, b, 2, 57, '#524b84')
      }
      for (const k of [2, 20, 51]) {
        line(x, y + 46 + k, x + dir * 92, y + k, dark, 3)
        line(x, y + 46 + k, x + dir * 92, y + k, k === 2 ? neon : '#625391')
      }
    }
    block(x, y - 6, 96, 6, '#7870b0', '#3f397c', '#363265')
    block(x, y - 5, 87, 1, '#454579', '#595096', '#49437f')
    const f = factory ? -1 : 1
    for (let i = 0; i < 3; i++) {
      const a = x + f * (33 + i * 4)
      block(a, y + 74 + i * 2, 19, 4, '#7671ac', '#434076', '#30265d')
    }
    const door = x + f * 30
    block(door, y + 33, 19, 33, '#8b7ccc', '#191438', '#282048')
    rect(door - 11, y + 45, 23, 28, dark)
    rect(door - 9, y + 47, 19, 25, neon)
    rect(door - 8, y + 48, 17, 24, '#976080')
    rect(door - 7, y + 49, 15, 22, '#ffd990')
    rect(door, y + 48, 1, 24, '#a2586c')
    block(door, y + 37, 23, 4, neon, '#336587', '#464372')
    glow(door, y + 61, 26, '#ffb66488')
    for (let k = 0; k < 2; k++) {
      const a = x - f * (20 + 22 * k)
      block(a, y - 12, 14, 12, '#8c7bb0', '#393662', '#282747')
      oval(a, y - 12, 8, 4, dark)
      oval(a, y - 12, 6, 3, '#575887')
      rect(a - 2, y - 13, 5, 3, dark)
    }
    if (factory) {
      for (let k = 0; k < 2; k++) {
        const a = x + 30 + k * 20,
          b = y - 58 + k * 10
        rect(a - 8, b, 16, 58, dark)
        rect(a - 6, b, 11, 57, '#575284')
        rect(a - 5, b, 3, 56, '#847eba')
        for (let j = 0; j < 3; j++)
          block(
            a,
            b + j * 15,
            10,
            5,
            '#8c83b4',
            j === 1 ? neon : '#b15074',
            j === 1 ? '#4cafa5' : '#703959',
          )
        oval(a, b, 7, 3, dark)
        glow(a, b + 18, 15, '#59ffda55')
      }
      for (let j = 0; j < 3; j++) block(x - 25, y - 21 + j * 7, 29, 5, '#645d96', '#302956', '#231e49')
      for (const a of [x - 65, x - 57, x - 49]) {
        rect(a, y + 37, 5, 35, dark)
        rect(a + 1, y + 37, 3, 34, '#8b719d')
        rect(a, y + 54, 5, 3, neon)
      }
    } else {
      block(x, y - 27, 42, 24, '#ae89bf', '#363063', '#443772')
      for (let i = -36; i <= 36; i += 6) rect(x + i, y - 3 - Math.abs(i) / 2, 3, 13, amber)
      block(x, y - 33, 46, 6, '#7060aa', '#654f87', '#4f4071')
      block(x, y - 39, 34, 6, '#9175bf', '#4a4587', '#393771')
      block(x, y - 44, 20, 5, '#bba3da', '#857aba', '#7969b7')
      rect(x, y - 71, 2, 25, dark)
      rect(x, y - 71, 17, 9, neon)
      rect(x + 14, y - 68, 6, 6, '#ec775f')
      glow(x, y - 56, 22, '#ffbc7644')
    }
    for (const a of [-1, 1]) {
      tree(x + a * 88, y + 80)
      lamp(x + a * 65, y + 98)
    }
  }
  function backdrop() {
    skyline(c, false)
    train(c, 119)
    rect(0, 147, 640, 220, '#2d2a5a')
    for (let i = -680; i < 690; i += 36) {
      line(i, 147, i + 430, 362, '#423b73')
      line(i + 430, 147, i, 362, '#423b73')
    }
    for (const d of [1, -1]) {
      const sx = 320 - d * 220
      for (let j = -32; j <= 32; j++) line(sx, 131 + j, sx + 440 * d, 351 + j, '#211f49')
      for (const j of [-31, 31]) {
        line(sx, 131 + j, sx + 440 * d, 351 + j, '#666295', 2)
        line(sx, 131 + j + 4, sx + 440 * d, 355 + j, '#110f31')
      }
      for (let i = 0; i < 430; i += 17)
        line(sx + i * d, 131 + i / 2, sx + (i + 8) * d, 135 + i / 2, '#9586b7', 2)
      for (let i = 0; i < 8; i++)
        line(320 + d * (35 + i * 5), 239 + i * 2.5, 320 + d * (70 + i * 5), 222 + i * 2.5, '#958abc', 3)
    }
    for (let i = 0; i < 820; i++)
      rect(rand(640), rand(207) + 149, rand(7), 1, rand(2) ? '#cd9cff20' : '#0b0d292b')
    for (let x = 10; x < 640; x += 28) tree(x, 161 + rand(5))
    building(148, 127, false)
    building(492, 127, true)
    for (const x of [39, 280, 360, 601]) lamp(x, x === 39 || x === 601 ? 264 : 194)
    for (const x of [15, 64, 576, 625]) tree(x, 273)
    block(320, 245, 56, 2, '#54528a', '#211d45', '#151634')
    block(320, 245, 53, 1, '#353764', '#353764', '#353764')
    for (const d of [1, -1])
      for (const k of [-1, 1]) {
        line(320 + 33 * d, 245 + 7 * k, 320 + d * 45, 245 + 1 * k, '#75b4d8', 2)
      }
  }
  function foreground() {
    for (const x of [61, 579]) {
      block(x, 308, 115, 78, '#26284f', '#15112f', '#211d43')
      block(x, 308, 109, 2, '#1c1b3d', '#413870', '#373063')
      for (const offset of [-24, 18]) {
        const a = x + offset
        block(a, 290, 26, 21, '#393666', '#282449', '#0f102d')
        oval(a, 290, 15, 8, dark)
        oval(a, 290, 12, 6, '#272349')
      }
      lamp(x + (x < 320 ? 76 : -76), 322)
    }
    for (const x of [160, 190, 450, 480]) tree(x, 351)
    for (const x of [228, 412]) lamp(x, 368)
  }
  return { backdrop, foreground }
}
