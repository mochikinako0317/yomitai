import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FilterPanel } from './components/FilterPanel';
import { ItemDetail } from './components/ItemDetail';
import { ItemForm } from './components/ItemForm';
import { ItemList } from './components/ItemList';
import { ItemTable } from './components/ItemTable';
import { ListToolbar, type View } from './components/ListToolbar';
import { mergeEntries } from './lib/entries';
import { decodeImport } from './lib/importLink';
import { applyFilters, filtersToParams, genresOf, paramsToFilters, type Filters } from './lib/filter';
import { useHashParams } from './lib/useHashParams';
import { usePref } from './lib/usePref';
import { createStore, type Records, type Store, type User } from './store';
import type { Item, UserRecord } from './types';

export function App() {
  const [catalog, setCatalog] = useState<Item[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [store, setStore] = useState<Store | null>(null);
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [records, setRecords] = useState<Records>({});
  const [params, setParams] = useHashParams();
  const [view, setView] = usePref<View>('view', 'list');
  const [panelOpen, setPanelOpen] = usePref<boolean>('panel', true); // PC の絞り込みパネル
  const [sheetOpen, setSheetOpen] = useState(false); // スマホの絞り込みシート
  const isWide = () => window.matchMedia('(min-width: 900px)').matches;
  const togglePanel = () => (isWide() ? setPanelOpen(!panelOpen) : setSheetOpen(true));

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}catalog.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(setCatalog)
      .catch(() => setLoadError(true));
    createStore().then(setStore);
  }, []);

  useEffect(() => {
    if (!store) return;
    const a = store.onUser(setUser);
    const b = store.onRecords(setRecords);
    return () => {
      a();
      b();
    };
  }, [store]);

  const entries = useMemo(() => (catalog ? mergeEntries(catalog, records) : []), [catalog, records]);
  const filters = paramsToFilters(params);
  const shown = useMemo(() => applyFilters(entries, filters), [entries, params]); // eslint-disable-line react-hooks/exhaustive-deps
  const genres = useMemo(() => genresOf(entries), [entries]);

  const openId = params.get('id');
  const mode = params.get('edit'); // 'new' | 'item'
  const selected = openId ? entries.find((e) => e.id === openId) : undefined;

  const setFilters = (f: Filters) => {
    const p = filtersToParams(f, new URLSearchParams(params));
    setParams(p);
  };
  const open = (id: string | null, edit?: 'new' | 'item', push = true) => {
    const p = new URLSearchParams(params);
    if (id) p.set('id', id);
    else p.delete('id');
    if (edit) p.set('edit', edit);
    else p.delete('edit');
    setParams(p, push);
  };
  // アプリ内で開いた画面なら「戻る」と同じ動き、URL 直開きなら一覧に置き換える。
  const close = () => (history.state?.yomitai ? history.back() : open(null, undefined, false));

  const canEdit = !!user;
  const save = useCallback(
    (id: string, patch: Partial<UserRecord>) => {
      if (!store || !user) return;
      store.save(id, patch).catch(() => alert('保存できませんでした。通信状態を確認して、もう一度お試しください。'));
    },
    [store, user],
  );

  // 記録の取り込みリンク（#/?import=...）。ログインしてから一度だけ取り込む。
  const importing = useRef(false);
  const importParam = params.get('import');
  useEffect(() => {
    if (!importParam || !store || !user || importing.current) return;
    importing.current = true;
    const records = decodeImport(importParam);
    const p = new URLSearchParams(params);
    p.delete('import');
    setParams(p, false);
    if (!records) return alert('取り込みリンクを読み取れませんでした。');
    const ids = Object.keys(records);
    if (!confirm(`${ids.length}件の記録を取り込みますか？`)) return;
    Promise.all(ids.map((id) => store.save(id, records[id])))
      .then(() => alert(`${ids.length}件の記録を取り込みました。`))
      .catch(() => alert('取り込めませんでした。通信状態を確認して、もう一度リンクを開いてください。'));
  }, [importParam, store, user]); // eslint-disable-line react-hooks/exhaustive-deps

  const pane = mode ? (
    <ItemForm
      entry={mode === 'item' ? selected : undefined}
      genres={genres}
      onCancel={close}
      onSave={(id, patch) => {
        save(id, patch);
        open(id, undefined, false);
      }}
    />
  ) : selected ? (
    <ItemDetail entry={selected} canEdit={canEdit} onSave={save} onEdit={() => open(selected.id, 'item')} onClose={close} />
  ) : null;

  return (
    <div className={`app ${pane ? 'has-pane' : ''} ${panelOpen ? 'panel-open' : ''} ${sheetOpen ? 'sheet-open' : ''}`}>
      <header className="topbar">
        <h1>よみたい</h1>
        {store?.mode === 'local' && <span className="badge">この端末に保存</span>}
        <div className="spacer" />
        {store?.mode === 'cloud' && user === null && (
          <button className="primary" onClick={() => store.signIn()}>
            Googleでログイン
          </button>
        )}
        {store?.mode === 'cloud' && user && (
          <button className="link" onClick={() => store.signOut()} title={user.email}>
            ログアウト
          </button>
        )}
      </header>
      <main className="layout">
        <aside className="panel-pane" aria-label="絞り込み">
          <FilterPanel
            entries={entries}
            filters={filters}
            shownCount={shown.length}
            onChange={setFilters}
            onClose={() => (isWide() ? setPanelOpen(false) : setSheetOpen(false))}
          />
        </aside>
        <div className="sheet-back" onClick={() => setSheetOpen(false)} />
        <section className="list-pane">
          <ListToolbar
            filters={filters}
            count={shown.length}
            view={view}
            panelOpen={panelOpen}
            onChange={setFilters}
            onView={setView}
            onTogglePanel={togglePanel}
          />
          {loadError ? (
            <p className="empty">一覧を読み込めませんでした。ページを再読み込みしてください。</p>
          ) : !catalog ? (
            <p className="empty">読み込み中…</p>
          ) : view === 'table' ? (
            <ItemTable entries={shown} filters={filters} selectedId={openId} onOpen={(id) => open(id)} onSort={setFilters} />
          ) : (
            <ItemList entries={shown} selectedId={openId} onOpen={(id) => open(id)} />
          )}
          <p className="quotes">
            読書は人間を深くするが広げない。人生の成功においては深度よりも幅が重要だ。しかし自分を知るためには深く掘っていくしかない。
          </p>
          {canEdit && (
            <button className="fab" onClick={() => open(null, 'new')} aria-label="作品を追加">
              ＋
            </button>
          )}
        </section>
        {pane && <section className="detail-pane">{pane}</section>}
      </main>
    </div>
  );
}
