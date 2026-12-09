import React, { useMemo, useState } from 'react';
import { ProductRow } from './Products';
import { CAT_ICONS } from './Products';
import { usePaged } from '../progressive';

export default function Categories({ products, initialCat, onOrder, onOpen }) {
  const [cat, setCat] = useState(initialCat || 'الكل');

  const catNames = useMemo(() => {
    const set = new Set(products.map((p) => p.category).filter(Boolean));
    return ['الكل', ...Array.from(set)];
  }, [products]);

  const filtered = useMemo(
    () => (cat === 'الكل' ? products : products.filter((p) => p.category === cat)),
    [products, cat]
  );

  // تحميل تدريجي: أول 12 منتج، والباقي لما العميل ينزل لآخر القايمة
  const { items, hasMore, sentinelRef } = usePaged(filtered, 12, cat);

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
          {hasMore && <div ref={sentinelRef} className="morelbl">جاري تحميل المزيد…</div>}
        </div>
      )}
    </>
  );
}
