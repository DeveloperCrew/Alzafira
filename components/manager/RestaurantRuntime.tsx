"use client";

import { useEffect } from "react";

// Load order matters: each script registers globals used by the ones after it.
const SCRIPTS = [
  "core/utils",
  "core/icons",
  "core/seed",
  "core/store",
  "core/services",
  "core/ui",
  "core/charts",
  "core/receipt",
  "vendor/qrcode",
  "core/qr-ordering",
  "views/dashboard",
  "views/pos",
  "views/orders",
  "views/billing",
  "views/kitchen",
  "views/tables",
  "views/menu",
  "views/inventory",
  "views/suppliers",
  "views/customers",
  "views/staff",
  "views/reservations",
  "views/expenses",
  "views/reports",
  "views/settings",
  "views/qrorders",
  "app",
];

export default function RestaurantRuntime() {
  useEffect(() => {
    if (document.getElementById("restaurant-manager-runtime")) return;

    SCRIPTS.forEach(name => {
      const script = document.createElement("script");
      script.src = `/assets/js/${name}.js`;
      script.async = false; // run in the listed order
      if (name === "app") script.id = "restaurant-manager-runtime";
      document.body.appendChild(script);
    });
  }, []);

  return null;
}
