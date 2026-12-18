/* Starter data (global SEED): menu, stock, staff, reservations. Orders, kitchen tickets, bills and notifications start empty. */
(function () {
  'use strict';

  const CATEGORIES = [
    { id: 'cat_rolls', name: 'Rolls', icon: '🌯' },
    { id: 'cat_shawarma', name: 'Shawarma', icon: '🥙' },
    { id: 'cat_grills', name: 'Grills', icon: '🍢' },
    { id: 'cat_platters', name: 'Platters', icon: '🍽️' },
    { id: 'cat_combos', name: 'Combos', icon: '🍱' },
    { id: 'cat_beverages', name: 'Beverages', icon: '🥤' },
    { id: 'cat_desserts', name: 'Desserts', icon: '🍯' },
    { id: 'cat_extras', name: 'Extras', icon: '🍟' }
  ];

  const SUPPLIERS = [
    { id: 'sup1', name: 'FreshFarm Poultry & Meats', contact: 'Suresh Gowda', phone: '98450 11223', email: 'orders@freshfarm.example', address: 'KR Market, Bengaluru', items: 'Chicken, mutton mince', terms: 'Net 7 days' },
    { id: 'sup2', name: 'Green Valley Dairy', contact: 'Lakshmi Rao', phone: '98860 44551', email: 'sales@greenvalley.example', address: 'Hoskote Industrial Area', items: 'Paneer, mozzarella', terms: 'Net 15 days' },
    { id: 'sup3', name: 'Golden Crust Bakers', contact: 'Anwar Basha', phone: '99000 77812', email: 'hello@goldencrust.example', address: 'Frazer Town, Bengaluru', items: 'Tortilla wraps, pita bread', terms: 'Cash on delivery' },
    { id: 'sup4', name: 'Sahyadri Fresh Produce', contact: 'Manjunath K', phone: '97410 33098', email: 'sahyadri@produce.example', address: 'Yeshwanthpur APMC Yard', items: 'Vegetables, potatoes, chickpeas, rice', terms: 'Net 7 days' },
    { id: 'sup5', name: 'PackRight Supplies', contact: 'Neha Jain', phone: '98801 66270', email: 'neha@packright.example', address: 'Peenya 2nd Stage', items: 'Packaging, oil, sauces, beverages', terms: 'Net 30 days' }
  ];

  // stock, min, cost per unit
  const INGREDIENTS = [
    { id: 'ing_chicken', name: 'Chicken (boneless)', unit: 'kg', stock: 24.5, minStock: 10, cost: 280, supplierId: 'sup1', group: 'Meat & Poultry' },
    { id: 'ing_mutton', name: 'Mutton mince', unit: 'kg', stock: 6.2, minStock: 4, cost: 640, supplierId: 'sup1', group: 'Meat & Poultry' },
    { id: 'ing_paneer', name: 'Paneer', unit: 'kg', stock: 7.8, minStock: 4, cost: 360, supplierId: 'sup2', group: 'Dairy' },
    { id: 'ing_cheese', name: 'Mozzarella cheese', unit: 'kg', stock: 1.6, minStock: 3, cost: 420, supplierId: 'sup2', group: 'Dairy' },
    { id: 'ing_tortilla', name: 'Tortilla wraps', unit: 'pcs', stock: 186, minStock: 80, cost: 8, supplierId: 'sup3', group: 'Bakery' },
    { id: 'ing_pita', name: 'Pita / kuboos bread', unit: 'pcs', stock: 64, minStock: 40, cost: 6, supplierId: 'sup3', group: 'Bakery' },
    { id: 'ing_veg', name: 'Fresh vegetables mix', unit: 'kg', stock: 14.5, minStock: 6, cost: 60, supplierId: 'sup4', group: 'Produce' },
    { id: 'ing_potato', name: 'Potatoes', unit: 'kg', stock: 32, minStock: 12, cost: 30, supplierId: 'sup4', group: 'Produce' },
    { id: 'ing_chickpea', name: 'Chickpeas', unit: 'kg', stock: 9.5, minStock: 4, cost: 95, supplierId: 'sup4', group: 'Produce' },
    { id: 'ing_rice', name: 'Basmati rice', unit: 'kg', stock: 18, minStock: 8, cost: 110, supplierId: 'sup4', group: 'Produce' },
    { id: 'ing_toum', name: 'Garlic toum sauce', unit: 'L', stock: 4.2, minStock: 2, cost: 180, supplierId: 'sup5', group: 'Sauces' },
    { id: 'ing_peri', name: 'Peri-peri sauce', unit: 'L', stock: 1.1, minStock: 2, cost: 230, supplierId: 'sup5', group: 'Sauces' },
    { id: 'ing_oil', name: 'Cooking oil', unit: 'L', stock: 22, minStock: 10, cost: 140, supplierId: 'sup5', group: 'Pantry' },
    { id: 'ing_cans', name: 'Soft drink cans', unit: 'pcs', stock: 96, minStock: 48, cost: 28, supplierId: 'sup5', group: 'Beverages' },
    { id: 'ing_pack', name: 'Packaging boxes & bags', unit: 'pcs', stock: 54, minStock: 120, cost: 5, supplierId: 'sup5', group: 'Packaging' }
  ];

  const R = (ingredientId, qty) => ({ ingredientId, qty });
  const PRODUCTS = [
    { id: 'p_ctroll', name: 'Chicken Tikka Roll', categoryId: 'cat_rolls', price: 149, veg: false, emoji: '🌯', bestseller: true,
      description: 'Charcoal-grilled chicken tikka, pickled onions and mint mayo in a soft tortilla.',
      variants: [{ name: 'Regular', price: 149, mult: 1 }, { name: 'Double chicken', price: 199, mult: 1.6 }],
      addons: ['ad_cheese', 'ad_jalapeno', 'ad_toum'],
      recipe: [R('ing_chicken', 0.09), R('ing_tortilla', 1), R('ing_veg', 0.04), R('ing_toum', 0.015), R('ing_oil', 0.01), R('ing_pack', 1)] },
    { id: 'p_ptroll', name: 'Paneer Tikka Roll', categoryId: 'cat_rolls', price: 139, veg: true, emoji: '🌯',
      description: 'Tandoori paneer cubes, peppers and spiced yoghurt dressing.',
      variants: [{ name: 'Regular', price: 139, mult: 1 }, { name: 'Double paneer', price: 179, mult: 1.6 }],
      addons: ['ad_cheese', 'ad_jalapeno'],
      recipe: [R('ing_paneer', 0.08), R('ing_tortilla', 1), R('ing_veg', 0.05), R('ing_oil', 0.01), R('ing_pack', 1)] },
    { id: 'p_falroll', name: 'Falafel Hummus Roll', categoryId: 'cat_rolls', price: 119, veg: true, emoji: '🧆',
      description: 'Crispy chickpea falafel, creamy hummus, pickles and tahini.',
      variants: [], addons: ['ad_jalapeno', 'ad_hummus'],
      recipe: [R('ing_chickpea', 0.08), R('ing_tortilla', 1), R('ing_veg', 0.04), R('ing_oil', 0.03), R('ing_pack', 1)] },
    { id: 'p_cshaw', name: 'Classic Chicken Shawarma', categoryId: 'cat_shawarma', price: 129, veg: false, emoji: '🥙', bestseller: true,
      description: 'Slow-roasted rotisserie chicken, garlic toum, pickles and fries in kuboos.',
      variants: [{ name: 'Regular', price: 129, mult: 1 }, { name: 'Large', price: 179, mult: 1.5 }],
      addons: ['ad_cheese', 'ad_toum', 'ad_extra_chicken', 'ad_spicy'],
      recipe: [R('ing_chicken', 0.1), R('ing_pita', 1), R('ing_toum', 0.02), R('ing_veg', 0.03), R('ing_potato', 0.04), R('ing_pack', 1)] },
    { id: 'p_pshaw', name: 'Cheesy Paneer Shawarma', categoryId: 'cat_shawarma', price: 139, veg: true, emoji: '🥙',
      description: 'Grilled paneer, melted mozzarella and smoky chipotle sauce.',
      variants: [{ name: 'Regular', price: 139, mult: 1 }, { name: 'Large', price: 189, mult: 1.5 }],
      addons: ['ad_cheese', 'ad_jalapeno', 'ad_spicy'],
      recipe: [R('ing_paneer', 0.09), R('ing_cheese', 0.03), R('ing_pita', 1), R('ing_veg', 0.03), R('ing_pack', 1)] },
    { id: 'p_arabplate', name: 'Arabic Shawarma Plate', categoryId: 'cat_shawarma', price: 229, veg: false, emoji: '🍛',
      description: 'Sliced shawarma with kuboos, fries, garlic toum, hummus and salad.',
      variants: [], addons: ['ad_extra_chicken', 'ad_hummus', 'ad_toum'],
      recipe: [R('ing_chicken', 0.16), R('ing_pita', 2), R('ing_potato', 0.1), R('ing_toum', 0.03), R('ing_chickpea', 0.03), R('ing_veg', 0.05), R('ing_oil', 0.02)] },
    { id: 'p_tawook', name: 'Shish Tawook', categoryId: 'cat_grills', price: 299, veg: false, emoji: '🍢', bestseller: true,
      description: 'Lemon-garlic marinated chicken skewers, chargrilled and served with toum.',
      variants: [{ name: 'Half (4 pcs)', price: 189, mult: 0.55 }, { name: 'Full (8 pcs)', price: 299, mult: 1 }],
      addons: ['ad_toum', 'ad_spicy'],
      recipe: [R('ing_chicken', 0.25), R('ing_toum', 0.03), R('ing_veg', 0.04), R('ing_oil', 0.02)] },
    { id: 'p_adana', name: 'Adana Kebab', categoryId: 'cat_grills', price: 349, veg: false, emoji: '🍢',
      description: 'Hand-minced spiced mutton kebab on flat skewers with grilled tomato.',
      variants: [], addons: ['ad_spicy', 'ad_hummus'],
      recipe: [R('ing_mutton', 0.22), R('ing_veg', 0.05), R('ing_pita', 1), R('ing_oil', 0.02)] },
    { id: 'p_perichicken', name: 'Peri-Peri Grilled Chicken', categoryId: 'cat_grills', price: 279, veg: false, emoji: '🍗',
      description: 'Flame-grilled chicken in house peri-peri with charred lemon.',
      variants: [{ name: 'Quarter', price: 179, mult: 0.5 }, { name: 'Half', price: 279, mult: 1 }, { name: 'Full', price: 499, mult: 2 }],
      addons: ['ad_spicy', 'ad_toum'],
      recipe: [R('ing_chicken', 0.3), R('ing_peri', 0.04), R('ing_oil', 0.02), R('ing_veg', 0.03)] },
    { id: 'p_mixgrill', name: 'Al Zafira Mixed Grill Platter', categoryId: 'cat_platters', price: 699, veg: false, emoji: '🍖', bestseller: true,
      description: 'Shish tawook, adana kebab, peri chicken, rice, hummus, kuboos and salad. Serves 2–3.',
      variants: [], addons: ['ad_hummus', 'ad_toum'],
      recipe: [R('ing_chicken', 0.35), R('ing_mutton', 0.15), R('ing_rice', 0.15), R('ing_chickpea', 0.05), R('ing_pita', 2), R('ing_veg', 0.1), R('ing_peri', 0.02), R('ing_oil', 0.04)] },
    { id: 'p_mezze', name: 'Mezze Platter', categoryId: 'cat_platters', price: 349, veg: true, emoji: '🫓',
      description: 'Hummus, baba ganoush, falafel, pickles, olives and warm pita.',
      variants: [], addons: ['ad_hummus'],
      recipe: [R('ing_chickpea', 0.15), R('ing_pita', 3), R('ing_veg', 0.12), R('ing_oil', 0.04)] },
    { id: 'p_kebabrice', name: 'Kebab Rice Platter', categoryId: 'cat_platters', price: 329, veg: false, emoji: '🍚',
      description: 'Saffron rice topped with chicken kebabs, grilled veggies and garlic sauce.',
      variants: [], addons: ['ad_extra_chicken', 'ad_toum'],
      recipe: [R('ing_rice', 0.18), R('ing_chicken', 0.18), R('ing_veg', 0.08), R('ing_toum', 0.02), R('ing_oil', 0.02)] },
    { id: 'p_combo1', name: 'Roll + Fries + Drink Combo', categoryId: 'cat_combos', price: 229, veg: false, emoji: '🍱',
      description: 'Any chicken roll with peri-peri fries and a chilled soft drink.',
      variants: [], addons: ['ad_cheese'],
      recipe: [R('ing_chicken', 0.09), R('ing_tortilla', 1), R('ing_potato', 0.15), R('ing_peri', 0.01), R('ing_cans', 1), R('ing_oil', 0.03), R('ing_pack', 2)] },
    { id: 'p_family', name: 'Shawarma Family Combo', categoryId: 'cat_combos', price: 699, veg: false, emoji: '🎁',
      description: '4 classic shawarmas, 2 large fries and 4 soft drinks.',
      variants: [], addons: [],
      recipe: [R('ing_chicken', 0.4), R('ing_pita', 4), R('ing_potato', 0.4), R('ing_toum', 0.08), R('ing_cans', 4), R('ing_oil', 0.06), R('ing_pack', 3)] },
    { id: 'p_lemonade', name: 'Mint Lemonade', categoryId: 'cat_beverages', price: 89, veg: true, emoji: '🍋',
      description: 'Fresh lime, crushed mint and a hint of rose.', variants: [{ name: 'Regular', price: 89, mult: 1 }, { name: 'Large', price: 119, mult: 1.4 }], addons: [],
      recipe: [R('ing_pack', 1)] },
    { id: 'p_tea', name: 'Turkish Tea', categoryId: 'cat_beverages', price: 59, veg: true, emoji: '🍵',
      description: 'Double-brewed black tea served in a tulip glass.', variants: [], addons: [],
      recipe: [] },
    { id: 'p_softdrink', name: 'Soft Drink (Can)', categoryId: 'cat_beverages', price: 50, veg: true, emoji: '🥤',
      description: 'Chilled 300 ml can.', variants: [{ name: 'Cola', price: 50, mult: 1 }, { name: 'Lemon soda', price: 50, mult: 1 }, { name: 'Orange', price: 50, mult: 1 }], addons: [],
      recipe: [R('ing_cans', 1)] },
    { id: 'p_kunafa', name: 'Kunafa', categoryId: 'cat_desserts', price: 189, veg: true, emoji: '🧀',
      description: 'Crisp shredded pastry, molten cheese and rose syrup, topped with pistachio.', variants: [], addons: [],
      recipe: [R('ing_cheese', 0.06), R('ing_oil', 0.01)] },
    { id: 'p_baklava', name: 'Baklava (3 pcs)', categoryId: 'cat_desserts', price: 159, veg: true, emoji: '🍯',
      description: 'Flaky filo layers with walnuts and honey syrup.', variants: [], addons: [],
      recipe: [R('ing_pack', 1)] },
    { id: 'p_fries', name: 'Peri-Peri Fries', categoryId: 'cat_extras', price: 99, veg: true, emoji: '🍟',
      description: 'Crinkle-cut fries tossed in peri-peri seasoning.', variants: [{ name: 'Regular', price: 99, mult: 1 }, { name: 'Large', price: 139, mult: 1.5 }], addons: ['ad_cheese'],
      recipe: [R('ing_potato', 0.18), R('ing_oil', 0.04), R('ing_peri', 0.005), R('ing_pack', 1)] }
  ];

  const ADDONS = {
    ad_cheese: { name: 'Extra cheese', price: 30, ingredientId: 'ing_cheese', qty: 0.025 },
    ad_jalapeno: { name: 'Jalapeños', price: 20 },
    ad_toum: { name: 'Extra garlic toum', price: 15, ingredientId: 'ing_toum', qty: 0.015 },
    ad_extra_chicken: { name: 'Extra chicken', price: 50, ingredientId: 'ing_chicken', qty: 0.05 },
    ad_hummus: { name: 'Hummus dip', price: 40, ingredientId: 'ing_chickpea', qty: 0.04 },
    ad_spicy: { name: 'Make it extra spicy', price: 0 }
  };

  const STAFF = [
    { id: 's1', name: 'Imran Sheikh', role: 'Admin', phone: '98450 20001', email: 'imran@alzafira.example', pin: '1111', shift: 'general', salary: 0, active: true, joinedAt: '2022-03-01' },
    { id: 's2', name: 'Priya Nair', role: 'Manager', phone: '98450 20002', email: 'priya@alzafira.example', pin: '2222', shift: 'general', salary: 32000, active: true, joinedAt: '2022-06-15' },
    { id: 's3', name: 'Rahul Verma', role: 'Cashier', phone: '98450 20003', email: 'rahul@alzafira.example', pin: '3333', shift: 'evening', salary: 18000, active: true, joinedAt: '2023-01-10' },
    { id: 's4', name: 'Mehmet Kaya', role: 'Kitchen Staff', phone: '98450 20004', email: 'mehmet@alzafira.example', pin: '4444', shift: 'evening', salary: 26000, active: true, joinedAt: '2022-03-01' },
    { id: 's5', name: 'Arjun Das', role: 'Kitchen Staff', phone: '98450 20005', email: 'arjun@alzafira.example', pin: '4445', shift: 'morning', salary: 17000, active: true, joinedAt: '2023-08-21' },
    { id: 's6', name: 'Sana Qureshi', role: 'Waiter', phone: '98450 20006', email: 'sana@alzafira.example', pin: '5555', shift: 'evening', salary: 14000, active: true, joinedAt: '2024-02-05' },
    { id: 's7', name: 'Vikram Rao', role: 'Waiter', phone: '98450 20007', email: 'vikram@alzafira.example', pin: '5556', shift: 'morning', salary: 14000, active: true, joinedAt: '2024-05-12' },
    { id: 's8', name: 'Deepa Menon', role: 'Inventory Manager', phone: '98450 20008', email: 'deepa@alzafira.example', pin: '6666', shift: 'morning', salary: 21000, active: true, joinedAt: '2023-04-03' }
  ];

  const SHIFTS = [
    { id: 'morning', name: 'Morning', start: '08:00', end: '16:00' },
    { id: 'evening', name: 'Evening', start: '15:00', end: '23:30' },
    { id: 'general', name: 'General', start: '10:30', end: '19:30' }
  ];

  const CUSTOMERS = [
    { id: 'c1', name: 'Aisha Rahman', phone: '98860 12345', email: 'aisha.r@example.com', address: '14, 5th Cross, Indiranagar, Bengaluru', notes: 'Prefers extra garlic toum. Regular on Fridays.' },
    { id: 'c2', name: 'Karthik Subramanian', phone: '99001 23456', email: '', address: '221 Brigade Gateway, Malleshwaram', notes: '' },
    { id: 'c3', name: 'Fatima Begum', phone: '98451 34567', email: 'fatima.b@example.com', address: '7 Cooke Town Main Rd, Bengaluru', notes: 'Allergic to peanuts.' },
    { id: 'c4', name: 'Rohan Mehta', phone: '97400 45678', email: '', address: 'Flat 3B, Prestige Shantiniketan, Whitefield', notes: 'Corporate lunch orders.' },
    { id: 'c5', name: 'Sneha Kulkarni', phone: '98804 56789', email: 'sneha.k@example.com', address: '45 HSR Layout Sector 2', notes: 'Vegetarian.' },
    { id: 'c6', name: 'Mohammed Arif', phone: '99860 67890', email: '', address: '12 Shivajinagar, Bengaluru', notes: '' },
    { id: 'c7', name: 'Ananya Iyer', phone: '98455 78901', email: 'ananya@example.com', address: '9 Koramangala 4th Block', notes: 'Birthday in March.' },
    { id: 'c8', name: 'David Fernandes', phone: '97420 89012', email: '', address: '33 Richmond Town, Bengaluru', notes: '' },
    { id: 'c9', name: 'Zoya Khan', phone: '98867 90123', email: 'zoya.k@example.com', address: '88 Frazer Town, Bengaluru', notes: 'Likes window seating.' },
    { id: 'c10', name: 'Vivek Sharma', phone: '99012 01234', email: '', address: '2nd Floor, 17 JP Nagar 6th Phase', notes: '' }
  ];

  const TABLES = [
    ['t1', 'T1', 2, 'Main Hall'], ['t2', 'T2', 2, 'Main Hall'], ['t3', 'T3', 4, 'Main Hall'], ['t4', 'T4', 4, 'Main Hall'],
    ['t5', 'T5', 4, 'Main Hall'], ['t6', 'T6', 6, 'Main Hall'], ['t7', 'T7', 2, 'Window Side'], ['t8', 'T8', 2, 'Window Side'],
    ['t9', 'T9', 4, 'Window Side'], ['t10', 'T10', 6, 'Terrace'], ['t11', 'T11', 8, 'Terrace'], ['t12', 'T12', 4, 'Terrace']
  ].map(([id, number, capacity, zone]) => ({ id, number, capacity, zone, status: 'available', orderId: null, occupiedAt: null, mergedInto: null, reservationId: null, guests: 0 }));

  function defaultSettings() {
    return {
      name: 'Al Zafira',
      tagline: 'Turkish & Lebanese Street Food',
      logo: null,
      address: '12, Brigade Road, Ashok Nagar, Bengaluru 560025',
      phone: '+91 80 4123 4567',
      email: 'hello@alzafira.example',
      gstin: '29ABCDE1234F1Z5',
      currency: '₹',
      taxRate: 5,
      serviceCharge: 0,
      deliveryCharge: 40,
      freeDeliveryAbove: 799,
      receiptFooter: 'Thank you for dining with us! Follow us @alzafira',
      orderPrefix: 'AZ',
      invoicePrefix: 'INV',
      seqPadding: 4,
      includeDate: false,
      stockPolicy: 'warn',
      autoSoldOut: true,
      cleanAfterClose: true,
      kitchenAlertMins: 8,
      qrEnabled: true,
      qrTopic: '',
      qrBaseUrl: '',
      qrWelcome: 'Your order goes straight to the kitchen.',
      paymentMethods: [
        { id: 'Cash', label: 'Cash', enabled: true },
        { id: 'UPI', label: 'UPI', enabled: true },
        { id: 'Card', label: 'Card', enabled: true },
        { id: 'Other', label: 'Other', enabled: true }
      ]
    };
  }

  function build() {
    const now = new Date();
    const rnd = U.rng(20241114);
    const iso = d => new Date(d).toISOString();
    const minsAgo = m => iso(now.getTime() - m * 60000);

    const products = PRODUCTS.map((p, i) => ({
      id: p.id, name: p.name, categoryId: p.categoryId, price: p.price, description: p.description,
      veg: p.veg, emoji: p.emoji, image: null, available: true, soldOut: false, bestseller: !!p.bestseller,
      prepTime: p.categoryId === 'cat_beverages' ? 3 : p.categoryId === 'cat_platters' ? 18 : 10,
      variants: p.variants.map((v, j) => ({ id: p.id + '_v' + j, name: v.name, price: v.price, mult: v.mult })),
      addons: p.addons.map(a => ({ id: a, ...ADDONS[a] })),
      recipe: p.recipe.map(r => ({ ...r })),
      createdAt: iso(U.addDays(now, -120 + i))
    }));

    const ingredients = INGREDIENTS.map(i => ({ id: i.id, name: i.name, unit: i.unit, stock: i.stock, minStock: i.minStock, costPerUnit: i.cost, supplierId: i.supplierId, group: i.group, lowAlerted: false }));

    const state = {
      version: 1,
      createdAt: iso(now),
      settings: defaultSettings(),
      categories: CATEGORIES.map(c => ({ ...c })),
      products, ingredients,
      stockMoves: [], suppliers: SUPPLIERS.map(s => ({ ...s, createdAt: iso(U.addDays(now, -200)) })), purchases: [],
      customers: CUSTOMERS.map((c, i) => ({ ...c, createdAt: iso(U.addDays(now, -90 + i * 5)) })),
      staff: STAFF.map(s => ({ ...s })), shifts: SHIFTS.map(s => ({ ...s })), attendance: [],
      tables: TABLES, orders: [], kots: [], expenses: [], reservations: [], notifications: [],
      counters: { order: 1000, invoice: 2400, kot: 0, po: 100 },
      session: { userId: 's1' },
      posDraft: null
    };

    /* ---------- Reservations ---------- */
    const today = U.dayKey(now), tomorrow = U.dayKey(U.addDays(now, 1)), dayAfter = U.dayKey(U.addDays(now, 2));
    const soon = U.addMinutes(now, 45); soon.setMinutes(soon.getMinutes() < 30 ? 30 : 0); if (soon.getMinutes() === 0) soon.setHours(soon.getHours() + 1);
    const soonHM = U.timeHM(soon);
    const r = (o) => ({ id: U.uid('res'), duration: 90, createdAt: minsAgo(rnd.int(120, 3000)), customerId: null, requests: '', ...o });
    state.reservations.push(
      r({ customerName: 'Zoya Khan', phone: '98867 90123', customerId: 'c9', date: today, time: soonHM, guests: 6, tableId: 't11', status: 'confirmed', requests: 'Window/terrace view, high chair needed' }),
      r({ customerName: 'Karthik Subramanian', phone: '99001 23456', customerId: 'c2', date: tomorrow, time: U.timeHM(U.addMinutes(soon, 120)), guests: 4, tableId: 't12', status: 'pending', requests: '' }),
      r({ customerName: 'Ananya Iyer', phone: '98455 78901', customerId: 'c7', date: tomorrow, time: '20:00', guests: 8, tableId: 't10', status: 'confirmed', requests: 'Anniversary dinner – cake will be brought by guest' }),
      r({ customerName: 'Rohan Mehta', phone: '97400 45678', customerId: 'c4', date: dayAfter, time: '13:00', guests: 6, tableId: 't6', status: 'pending', requests: 'Corporate lunch, need GST invoice' }),
      r({ customerName: 'Sneha Kulkarni', phone: '98804 56789', customerId: 'c5', date: U.dayKey(U.addDays(now, -1)), time: '19:30', guests: 2, tableId: 't7', status: 'completed', requests: 'Vegetarian menu' })
    );
    const t11 = state.tables.find(t => t.id === 't11');
    t11.status = 'reserved'; t11.reservationId = state.reservations[0].id;

    /* ---------- Expenses (10) ---------- */
    const exp = (daysBack, category, amount, method, description, vendor) => ({
      id: U.uid('exp'), date: U.dayKey(U.addDays(now, -daysBack)), category, amount, method, description, vendor, receipt: null, createdBy: 's1', createdAt: iso(U.addDays(now, -daysBack))
    });
    state.expenses.push(
      exp(13, 'Rent', 35000, 'Bank transfer', 'Monthly shop rent', 'Brigade Properties'),
      exp(12, 'Staff salaries', 68000, 'Bank transfer', 'Salary payout – kitchen & service staff', 'Payroll'),
      exp(10, 'Electricity', 11200, 'UPI', 'BESCOM electricity bill', 'BESCOM'),
      exp(9, 'Raw materials', 8400, 'Cash', 'Spices & dry fruits from market', 'Russell Market'),
      exp(7, 'Packaging', 3600, 'UPI', 'Branded paper bags (500 pcs)', 'PrintHub'),
      exp(6, 'Marketing', 6000, 'Card', 'Instagram promotion – weekend combo', 'Meta Ads'),
      exp(5, 'Maintenance', 2800, 'Cash', 'Grill burner servicing', 'Sri Ram Gas Works'),
      exp(3, 'Delivery expenses', 4200, 'UPI', 'Rider fuel reimbursement', 'Delivery team'),
      exp(2, 'Other expenses', 3100, 'Cash', 'Water cans & LPG refill', 'Local vendor'),
      exp(0, 'Raw materials', 5600, 'Cash', 'Fresh herbs, lemons & mint', 'KR Market')
    );

    /* ---------- Purchases & stock movements ---------- */
    const po = (supplierId, daysBack, lines, status, paid) => {
      state.counters.po++;
      const items = lines.map(([ingredientId, qty, unitCost, rec]) => ({ ingredientId, qty, unitCost, receivedQty: rec === undefined ? (status === 'received' ? qty : 0) : rec }));
      const created = U.addDays(now, -daysBack);
      const p = {
        id: U.uid('po'), poNumber: 'PO-' + state.counters.po, supplierId, items, status, notes: '',
        createdAt: iso(created), expectedAt: U.dayKey(U.addDays(created, 2)), receivedAt: status === 'received' || status === 'partial' ? iso(U.addDays(created, 1)) : null,
        payments: paid ? [{ id: U.uid('sp'), amount: paid, method: 'Bank transfer', at: iso(U.addDays(created, 2)), note: 'Payment' }] : []
      };
      state.purchases.push(p);
      return p;
    };
    const p1 = po('sup1', 6, [['ing_chicken', 40, 275], ['ing_mutton', 8, 640]], 'received', 16120);
    const p2 = po('sup2', 5, [['ing_paneer', 10, 355], ['ing_cheese', 5, 420]], 'received', 2000);
    const p3 = po('sup3', 4, [['ing_tortilla', 300, 8], ['ing_pita', 200, 6]], 'received', 3600);
    const p4 = po('sup4', 3, [['ing_veg', 25, 58], ['ing_potato', 50, 30], ['ing_rice', 20, 108]], 'received', 0);
    const p5 = po('sup5', 1, [['ing_peri', 5, 230], ['ing_pack', 500, 5], ['ing_cans', 96, 28]], 'partial', 0);
    p5.items[2].receivedQty = 96; p5.items[0].receivedQty = 0; p5.items[1].receivedQty = 0;
    po('sup2', 0, [['ing_cheese', 6, 425]], 'pending', 0);

    // movement log: purchases received, wastage, stock adjustments
    const moves = [];
    const mv = (ingredientId, type, qty, at, ref, note, by = 's8') => moves.push({ id: U.uid('mv'), ingredientId, type, qty: U.round3(qty), at, ref, note, by, balance: 0 });
    [p1, p2, p3, p4, p5].forEach(p => p.items.forEach(it => { if (it.receivedQty) mv(it.ingredientId, 'purchase', it.receivedQty, p.receivedAt, p.poNumber, 'Received from supplier'); }));
    mv('ing_veg', 'wastage', -1.5, iso(U.addDays(now, -2)), '', 'Spoiled lettuce');
    mv('ing_chicken', 'wastage', -0.8, iso(U.addDays(now, -1)), '', 'Dropped tray – discarded');
    mv('ing_oil', 'out', -3, iso(U.addDays(now, -1)), '', 'Deep-fryer oil change');
    mv('ing_cans', 'adjust', -4, iso(U.addDays(now, -3)), '', 'Stock count correction');
    // walk back from current stock to compute running balances
    const sorted = U.sortBy(moves, m => m.at);
    const opening = {};
    ingredients.forEach(i => { opening[i.id] = U.round3(i.stock - U.sum(sorted.filter(m => m.ingredientId === i.id), m => m.qty)); });
    const run = { ...opening };
    sorted.forEach(m => { run[m.ingredientId] = U.round3(run[m.ingredientId] + m.qty); m.balance = run[m.ingredientId]; });
    state.stockMoves = sorted;
    ingredients.forEach(i => { i.lowAlerted = i.stock <= i.minStock; });

    /* ---------- Attendance for last 7 days ---------- */
    for (let b = 6; b >= 0; b--) {
      const dk = U.dayKey(U.addDays(now, -b));
      state.staff.forEach(s => {
        const sh = SHIFTS.find(x => x.id === s.shift);
        const status = b === 0 ? (['s5', 's7', 's8', 's1', 's2'].includes(s.id) ? 'present' : (now.getHours() >= 15 ? 'present' : null)) : rnd.weighted(['present', 'absent', 'leave', 'half'], [86, 4, 6, 4]);
        if (!status) return;
        state.attendance.push({ id: U.uid('att'), staffId: s.id, date: dk, status, checkIn: status === 'present' || status === 'half' ? sh.start : '', checkOut: b === 0 ? '' : status === 'present' ? sh.end : status === 'half' ? U.timeHM(U.addMinutes(U.combine(dk, sh.start), 240)) : '' });
      });
    }

    return state;
  }

  window.SEED = { build, defaultSettings, CATEGORIES };
})();
