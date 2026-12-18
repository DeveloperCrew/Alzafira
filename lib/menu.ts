export type SizeOption = { id: string; label: string; price: number };
export type ExtraOption = { id: string; label: string; price: number };

export type MenuItem = {
  id: string;
  category: CategoryId;
  name: string;
  description: string;
  price: number; // base / "from" price
  veg: boolean;
  bestseller?: boolean;
  /** Emoji used for the placeholder art. Replace with `image` once you export real photos. */
  art: string;
  /** Optional: path in /public (e.g. "/images/chicken-tikka-roll.png"). */
  image?: string;
  /** When present the item shows "from ₹x", an ADD + "options" button and opens the options sheet. */
  sizes?: SizeOption[];
  /** Heading above the `sizes` list in the options sheet. Defaults to "Choose a size". */
  sizeTitle?: string;
  extras?: ExtraOption[];
};

export type CategoryId = string;
export type TableMenu = {
  topic: string;
  tableId: string;
  table: string;
  name: string;
  tagline: string;
  phone: string;
  welcome: string;
  gstRate: number;
  serviceRate: number;
  discountRate: number;
  serviceRemainder: number;
  taxRemainder: number;
  enabled: boolean;
  categories: { id: string; label: string; icon: string }[];
  items: MenuItem[];
};

export const formatINR = (n: number) => {
  const rounded = Math.round(n * 100) / 100;
  return "₹" + (Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2));
};
