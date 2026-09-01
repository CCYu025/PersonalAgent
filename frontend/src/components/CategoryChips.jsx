import { CATEGORIES } from "../constants";

export default function CategoryChips({ selected, onSelect }) {
  return (
    <div className="category-chips">
      <button
        className={selected === null ? "chip chip-active" : "chip"}
        onClick={() => onSelect(null)}
      >
        全部
      </button>
      {CATEGORIES.map((cat) => (
        <button
          key={cat}
          className={selected === cat ? "chip chip-active" : "chip"}
          onClick={() => onSelect(cat)}
        >
          {cat}
        </button>
      ))}
    </div>
  );
}
