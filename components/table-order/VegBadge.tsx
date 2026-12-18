export default function VegBadge({ veg }: { veg: boolean }) {
  return (
    <span className={`veg-badge ${veg ? "is-veg" : "is-nonveg"}`} aria-label={veg ? "Vegetarian" : "Non-vegetarian"} role="img">
      <span className="veg-badge__mark" />
    </span>
  );
}
