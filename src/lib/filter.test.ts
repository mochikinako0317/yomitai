import { describe, expect, it } from 'vitest';
import type { Item } from '../types';
import { mergeEntries } from './entries';
import { DEFAULT_FILTERS, applyFilters, filtersToParams, paramsToFilters } from './filter';

const catalog: Item[] = [
  { id: 'b001', kind: 'book', title: '罪と罰', creator: 'ドストエフスキー', genres: ['ロシア文学'],
    difficulty: { level: 4, basis: '' },
    access: [{ type: 'aozora', label: '青空文庫', free: true }] },
  { id: 'b002', kind: 'book', title: '純粋理性批判', creator: 'カント', genres: ['哲学'],
    difficulty: { level: 5, basis: '' }, access: [] },
  { id: 'a001', kind: 'anime', title: 'serial experiments lain', creator: '', genres: ['SF'],
    access: [{ type: 'streaming', label: 'Netflix', free: false }] },
];

describe('mergeEntries', () => {
  it('個人の記録・上書き・自作・削除を反映する', () => {
    const entries = mergeEntries(catalog, {
      b001: { status: 'done', rating: 5, review: null },
      b002: { deleted: true },
      a001: { overrides: { title: 'lain' } },
      u1: { custom: { id: 'x', kind: 'game', title: 'Ever17', creator: '', genres: [], access: [] } },
    });
    expect(entries.map((e) => e.id)).toEqual(['b001', 'a001', 'u1']);
    expect(entries[0]).toMatchObject({ status: 'done', rating: 5, review: undefined, isCustom: false });
    expect(entries[1].title).toBe('lain');
    expect(entries[2]).toMatchObject({ id: 'u1', status: 'unread', isCustom: true });
  });
});

describe('applyFilters', () => {
  const entries = mergeEntries(catalog, { b002: { status: 'reading' } });

  it('題名・作者を表記ゆれを吸収して検索する', () => {
    expect(applyFilters(entries, { ...DEFAULT_FILTERS, q: 'ドストエフ' }).map((e) => e.id)).toEqual(['b001']);
    expect(applyFilters(entries, { ...DEFAULT_FILTERS, q: 'ＬＡＩＮ' }).map((e) => e.id)).toEqual(['a001']);
  });

  it('無料・状態・種類・難易度で絞り込む', () => {
    const ids = (f: Partial<typeof DEFAULT_FILTERS>) =>
      applyFilters(entries, { ...DEFAULT_FILTERS, ...f }).map((e) => e.id);
    expect(ids({ free: true })).toEqual(['b001']); // サブスク配信は無料に含めない
    expect(ids({ status: 'reading' })).toEqual(['b002']);
    expect(ids({ kind: 'anime' })).toEqual(['a001']);
    expect(ids({ level: 5 })).toEqual(['b002']);
    expect(ids({ genre: '哲学' })).toEqual(['b002']);
  });

  it('難易度順では未設定が最後になる', () => {
    expect(applyFilters(entries, { ...DEFAULT_FILTERS, sort: 'difficulty' }).map((e) => e.id))
      .toEqual(['b001', 'b002', 'a001']);
  });
});

describe('URL パラメータ', () => {
  it('既定値は書かず、往復で元に戻る', () => {
    const f = { ...DEFAULT_FILTERS, q: '哲学', free: true, level: 3 };
    const p = filtersToParams(f);
    expect(p.toString()).toBe('q=%E5%93%B2%E5%AD%A6&free=1&level=3');
    expect(paramsToFilters(p)).toEqual(f);
  });
});
