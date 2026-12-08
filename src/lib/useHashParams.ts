import { useCallback, useEffect, useState } from 'react';

const read = () => new URLSearchParams(location.hash.replace(/^#\/?\??/, ''));

/**
 * 絞り込み条件と開いている作品を URL の # 以降に置く。
 * push=true は履歴を積む（戻るで閉じられる）、false は置き換える。
 */
export function useHashParams(): [URLSearchParams, (p: URLSearchParams, push?: boolean) => void] {
  const [params, setParams] = useState(read);
  useEffect(() => {
    const onPop = () => setParams(read());
    window.addEventListener('popstate', onPop);
    window.addEventListener('hashchange', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('hashchange', onPop);
    };
  }, []);
  const update = useCallback((p: URLSearchParams, push = false) => {
    const s = p.toString();
    const url = `${location.pathname}${location.search}${s ? `#/?${s}` : ''}`;
    if (push) history.pushState({ yomitai: true }, '', url);
    else history.replaceState(history.state, '', url);
    setParams(new URLSearchParams(s));
  }, []);
  return [params, update];
}
