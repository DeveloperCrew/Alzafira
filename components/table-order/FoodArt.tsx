import type { MenuItem } from "../../lib/menu";

/** Warm, striped tile with a glass bubble + emoji. If `item.image` is set it is used instead. */
export default function FoodArt({ item, large = false }: { item: MenuItem; large?: boolean }) {
  if (item.image) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={item.image} alt={item.name} className="food-art food-art--img" />;
  }
  return (
    <div className={`food-art${large ? " food-art--large" : ""}`} role="img" aria-label={item.name}>
      <span className="food-art__shadow" />
      <span className="food-art__bubble" />
      <span className="food-art__emoji">{item.art}</span>
    </div>
  );
}
