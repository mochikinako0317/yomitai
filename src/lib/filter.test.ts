import { describe, expect, it } from 'vitest';
import type { Item, Kind } from '../types';
import { mergeEntries } from './entries';
import { DEFAULT_FILTERS, applyFilters, facetCounts, filtersToParams, paramsToFilters } from './filter';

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
    expect(ids({ statuses: ['reading'] })).toEqual(['b002']);
    expect(ids({ kinds: ['anime', 'book'] })).toEqual(['b001', 'b002', 'a001']);
    expect(ids({ lvMin: 5 })).toEqual(['b002']);
    expect(ids({ lvMin: 3, lvMax: 4 })).toEqual(['b001']);
    expect(ids({ genres: ['哲学', 'SF'] })).toEqual(['b002', 'a001']);
  });

  it('値のない作品は昇順でも降順でも最後になる', () => {
    const sorted = (desc: boolean) =>
      applyFilters(entries, { ...DEFAULT_FILTERS, sort: 'difficulty', desc }).map((e) => e.id);
    expect(sorted(false)).toEqual(['b001', 'b002', 'a001']);
    expect(sorted(true)).toEqual(['b002', 'b001', 'a001']);
  });
});

describe('URL パラメータ', () => {
  it('既定値は書かず、往復で元に戻る', () => {
    const f = { ...DEFAULT_FILTERS, q: '哲学', free: true, kinds: ['book', 'manga'] as Kind[], lvMin: 3, sort: 'rating' as const, desc: true };
    const p = filtersToParams(f);
    expect(p.toString()).toBe('q=%E5%93%B2%E5%AD%A6&kinds=book%2Cmanga&lvMin=3&free=1&desc=1&sort=rating');
    expect(paramsToFilters(p)).toEqual(f);
    expect(filtersToParams(DEFAULT_FILTERS).toString()).toBe('');
  });
});

describe('手元に置きたい・小数の評価', () => {
  it('手元フラグで絞り込み、小数の評価で並べる', () => {
    const entries = mergeEntries(catalog, {
      b001: { rating: 3.5, keep: true },
      b002: { rating: 3.6 },
    });
    const ids = (f: Partial<typeof DEFAULT_FILTERS>) =>
      applyFilters(entries, { ...DEFAULT_FILTERS, ...f }).map((e) => e.id);
    expect(ids({ keep: true })).toEqual(['b001']);
    expect(ids({ sort: 'rating', desc: true })).toEqual(['b002', 'b001', 'a001']);
    expect(paramsToFilters(filtersToParams({ ...DEFAULT_FILTERS, keep: true })).keep).toBe(true);
  });
});

describe('取り込みリンク', () => {
  it('日本語を含む記録を往復でき、許可外の項目は落とす', async () => {
    const { encodeImport, decodeImport } = await import('./importLink');
    const link = encodeImport({ b100: { status: 'done', rating: 3, review: '日本の古文みたい' } });
    expect(decodeImport(link)).toEqual({ b100: { status: 'done', rating: 3, review: '日本の古文みたい' } });
    const bad = encodeImport({ b1: { status: 'done', deleted: true } as never });
    expect(decodeImport(bad)).toEqual({ b1: { status: 'done' } });
    expect(decodeImport('壊れた')).toBeNull();
  });
});

describe('選択肢ごとの件数', () => {
  const entries = mergeEntries(catalog, { b002: { status: 'reading' } });
  it('他のグループの条件を掛けて数え、同じグループの選択は数に影響しない', () => {
    const f = { ...DEFAULT_FILTERS, kinds: ['book' as Kind], genres: ['哲学'] };
    const c = facetCounts(entries, f, [0, 3]);
    // ジャンルの件数は「種類=本」の条件だけを掛けて数える（ジャンル同士は OR なので、選んだジャンルで減らさない）
    expect(Object.fromEntries(c.genres)).toEqual({ ロシア文学: 1, 哲学: 1 });
    // 種類の件数は「ジャンル=哲学」を掛けて数える。アニメは 0 件
    expect(c.kinds.get('book')).toBe(1);
    expect(c.kinds.get('anime') ?? 0).toBe(0);
    expect(c.statuses.get('reading')).toBe(1);
    expect(c.statuses.get('unread') ?? 0).toBe(0);
    expect(c.hasLv).toBe(true);
  });
});
