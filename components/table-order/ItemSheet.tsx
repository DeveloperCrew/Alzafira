"use client";
import { useEffect, useState } from "react";
import { formatINR, type MenuItem } from "../../lib/menu";
import { useCart } from "./CartContext";
import FoodArt from "./FoodArt";
import VegBadge from "./VegBadge";
import { CheckIcon, CloseIcon, MinusIcon, PlusIcon, StarIcon } from "./Icons";

export default function ItemSheet({ item, onClose }: { item: MenuItem; onClose: () => void }) {
  const { addLine } = useCart();
  const [sizeId, setSizeId] = useState<string | undefined>(item.sizes?.[0]?.id);
  const [extraIds, setExtraIds] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [qty, setQty] = useState(1);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const size = item.sizes?.find((s) => s.id === sizeId);
  const unit = (size?.price ?? item.price) + (item.extras ?? []).filter((e) => extraIds.includes(e.id)).reduce((a, e) => a + e.price, 0);

  const toggle = (id: string) => setExtraIds((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const submit = () => {
    addLine({ itemId: item.id, sizeId, extraIds, note: note.trim(), qty });
    onClose();
  };

  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet sheet--fit" role="dialog" aria-modal="true" aria-label={item.name} onClick={(e) => e.stopPropagation()}>
        <div className="item-sheet__hero">
          <FoodArt item={item} large />
        </div>
        <button className="item-sheet__close" onClick={onClose} aria-label="Close"><CloseIcon /></button>

        <div className="item-sheet__body">
          <div className="row gap8">
            <VegBadge veg={item.veg} />
            {item.bestseller && (
              <span className="chip-bestseller"><StarIcon /> Bestseller</span>
            )}
          </div>
          <h2 className="item-sheet__title">{item.name}</h2>
          <p className="item-sheet__desc">{item.description}</p>

          {item.sizes && item.sizes.length > 0 && (
            <fieldset className="fieldset">
              <legend className="legend">{item.sizeTitle ?? "Choose a size"} <span className="pill">Required</span></legend>
              {item.sizes.map((s) => {
                const on = s.id === sizeId;
                return (
                  <label key={s.id} className={`opt${on ? " opt--on" : ""}`}>
                    <input type="radio" name="size" checked={on} onChange={() => setSizeId(s.id)} />
                    <span className="radio">{on && <span className="radio__dot" />}</span>
                    <span className="opt__label">{s.label}</span>
                    <b>{formatINR(s.price)}</b>
                  </label>
                );
              })}
            </fieldset>
          )}

          {item.extras && item.extras.length > 0 && (
            <fieldset className="fieldset">
              <legend className="legend">Add extras <span className="pill">Optional</span></legend>
              {item.extras.map((x) => {
                const on = extraIds.includes(x.id);
                return (
                  <label key={x.id} className={`opt${on ? " opt--on" : ""}`}>
                    <input type="checkbox" checked={on} onChange={() => toggle(x.id)} />
                    <span className={`checkbox${on ? " checkbox--on" : ""}`}>{on && <CheckIcon size={13} />}</span>
                    <span className="opt__label">{x.label}</span>
                    <b>+{formatINR(x.price)}</b>
                  </label>
                );
              })}
            </fieldset>
          )}

          <label className="field">
            <span className="field__label">Special request <em>optional</em></span>
            <input className="input" placeholder="e.g. less spicy, no onion" value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} />
          </label>
        </div>

        <div className="item-sheet__footer">
          <div className="stepper stepper--lg">
            <button onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Fewer"><MinusIcon /></button>
            <span>{qty}</span>
            <button onClick={() => setQty((q) => Math.min(20, q + 1))} aria-label="More"><PlusIcon size={16} /></button>
          </div>
          <button className="btn-primary" onClick={submit}>Add to order · {formatINR(unit * qty)}</button>
        </div>
      </div>
    </div>
  );
}
