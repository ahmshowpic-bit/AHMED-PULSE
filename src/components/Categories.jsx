import React, { useEffect, useMemo, useState } from 'react';
import { ProductRow } from './Products';
import { CAT_ICONS } from './Products';
import { usePaged } from '../progressive';

export default function Categories({ products, initialCat, onOrder, onOpen, hasMore = false, onLoadMore = null }) {
  const [cat, setCat] = useState(initialCat || 'الكل');

  const catNames = useMemo(() => {
    const set = new Set(products.map((p) => p.category).filter(Boolean));
    return ['الكل', ...Array.from(set)];
  }, [products]);

  const filtered = useMemo(
    () => (cat === 'الكل' ? products : products.filter((p) => p.category === cat)),
    [products, cat]
  );

  // تحميل تدريجي من السيرفر: أول 12 منتج بس بتنزل، والباقي لما ينزل لآخر القايمة
  const paged = usePaged(filtered, 12, cat);
  const serverPaged = typeof onLoadMore === 'function';
  const items = serverPaged ? filtered : paged.items;
  const more = serverPaged ? hasMore : paged.hasMore;
  const sentinelRef = paged.sentinelRef;
  // في وضع السيرفر: أول ما سطر «المزيد» يبان في الشاشة بنطلب الدفعة اللي بعدها
  useEffect(() => {
    if (!serverPaged || !more) return undefined;
    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) onLoadMore(); }, { rootMargin: '240px' });
    io.observe(el);
    return () => io.disconnect();
  }, [serverPaged, more, onLoadMore, filtered.length]);

  return (
    <>
      <div className="phead">
        <div className="backbtn" style={{ visibility: 'hidden' }}>‹</div>
        <h3>{cat === 'الكل' ? 'كل المنتجات' : cat}</h3>
      </div>

      <div className="chips">
        {catNames.map((c) => (
          <button key={c} className={`chip ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>{c}</button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="empty">مفيش منتجات في القسم ده دلوقتي
          <br />تابعنا، منتجات جديدة بتوصل قريب</div>
      ) : (
        <div className="rows">
          {items.map((p) => <ProductRow key={p.id} p={p} onOrder={onOrder} onOpen={onOpen} />)}
          {more && <div ref={sentinelRef} className="morelbl">جاري تحميل المزيد…</div>}
        </div>
      )}
    </>
  );
}
