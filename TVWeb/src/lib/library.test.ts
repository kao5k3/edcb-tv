import { describe, expect, it } from 'vitest'
import { joinPath, libraryHref, parentPath, sortEntries, startPath } from './library'
import { fileUrl } from './launcher'

const entry = (name: string, time: number) => ({ name, time, dir: false })
const names = (list: { name: string }[]) => list.map((e) => e.name)

describe('sortEntries', () => {
  const list = [entry('a #10', 100), entry('b', 300), entry('a #9', 100), entry('c', 200)]

  it('新しい順。時刻が同じものは名前順（数字は数として比べる）', () => {
    expect(names(sortEntries(list, 'new'))).toEqual(['b', 'c', 'a #9', 'a #10'])
  })

  it('古い順。時刻が同じものは名前順', () => {
    expect(names(sortEntries(list, 'old'))).toEqual(['a #9', 'a #10', 'c', 'b'])
  })

  it('名前順', () => {
    expect(names(sortEntries(list, 'name'))).toEqual(['a #9', 'a #10', 'b', 'c'])
  })

  it('名前逆順', () => {
    expect(names(sortEntries(list, 'nameDesc'))).toEqual(['c', 'b', 'a #10', 'a #9'])
  })
})

describe('パス', () => {
  it('フォルダをたどる', () => {
    expect(joinPath('', 'テレビ')).toBe('テレビ')
    expect(joinPath('テレビ', '教養')).toBe('テレビ/教養')
    expect(parentPath('テレビ/教養')).toBe('テレビ')
    expect(parentPath('テレビ')).toBe('')
  })

  it('一番上へのリンクは、メニューから開く #library と区別できる', () => {
    expect(libraryHref('')).toBe('#library?path=')
  })

  it('メニューから開くと「テレビ」フォルダ。なければ一番上', () => {
    const folder = (name: string) => ({ name, time: 0, dir: true })
    expect(startPath([folder('映画'), folder('テレビ')])).toBe('テレビ')
    expect(startPath([folder('映画'), entry('テレビ', 0)])).toBe('')
    expect(startPath([])).toBe('')
  })

  it('記号を含む名前も、リンクで壊れない', () => {
    expect(new URLSearchParams(libraryHref('a & b/#1?').split('?').slice(1).join('?')).get('path')).toBe('a & b/#1?')
    expect(fileUrl('テレビ/#1 a.ts')).toBe('tvlauncher://file/%E3%83%86%E3%83%AC%E3%83%93%2F%231%20a.ts')
  })
})
