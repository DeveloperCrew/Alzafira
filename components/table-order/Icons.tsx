import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (size = 18): SVGProps<SVGSVGElement> => ({
  width: size, height: size, viewBox: "0 0 24 24", fill: "none",
  stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true,
});

export const BellIcon = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>
);
export const ClockIcon = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
);
export const LeafIcon = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M5 19c-1-8 4-14 14-14 0 10-6 15-14 14Zm0 0 7-7" /></svg>
);
export const TableIcon = ({ size = 15, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M3 8h18M5 8v11M19 8v11M3 8l1-3h16l1 3" /></svg>
);
export const SearchIcon = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
);
export const StarIcon = ({ size = 12, ...p }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden {...p}><path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.3-6.2 3.3L8 14.2 3 9.3l6.9-1z" /></svg>
);
export const PlusIcon = ({ size = 15, strokeWidth = 2.4, ...p }: P) => (
  <svg {...base(size)} strokeWidth={strokeWidth} {...p}><path d="M12 5v14M5 12h14" /></svg>
);
export const MinusIcon = ({ size = 16, strokeWidth = 2.4, ...p }: P) => (
  <svg {...base(size)} strokeWidth={strokeWidth} {...p}><path d="M5 12h14" /></svg>
);
export const TrashIcon = ({ size = 16, ...p }: P) => (
  <svg {...base(size)} {...p}><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v5M14 11v5" /></svg>
);
export const CloseIcon = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} strokeWidth={2.2} {...p}><path d="M6 6l12 12M18 6 6 18" /></svg>
);
export const ChevronRightIcon = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} strokeWidth={2.4} {...p}><path d="m9 6 6 6-6 6" /></svg>
);
export const UsersIcon = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.4c2.2.6 3.5 2.6 3.5 5.6" /></svg>
);
export const CheckIcon = ({ size = 12, ...p }: P) => (
  <svg {...base(size)} strokeWidth={3.5} {...p}><path d="m5 12.5 4.5 4.5L19 7" /></svg>
);
