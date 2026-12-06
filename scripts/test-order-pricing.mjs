// Offline checks for src/lib/orderPricing.ts. No database, no network.
// Run: node --experimental-strip-types scripts/test-order-pricing.mjs
import {
  validateCartLines,
  validateCustomer,
  normalizePhone,
  priceOrder,
  ORDER_PAYMENT_METHOD,
} from "../src/lib/orderPricing.ts";
import {
  orderStatusLabel,
  isAdminSettableStatus,
  paymentMethodLabel,
} from "../src/lib/orderStatus.ts";

const SHIRT = "11111111-1111-4111-8111-111111111111";
const PANTS = "22222222-2222-4222-8222-222222222222";
const GHOST = "99999999-9999-4999-8999-999999999999";

const products = [
  {
    id: SHIRT, name: "Oxford Shirt", price: "1200.50", main_image: "https://x/s.jpg",
    sizes: ["M", "L"], colors: ["Navy"], color_swatches: [{ name: "Navy", hex: "#001f3f" }], stock: 5,
  },
  {
    id: PANTS, name: "Chino Pants", price: 2000, main_image: null,
    sizes: [], colors: [], color_swatches: [], stock: 2,
  },
];

let failed = 0;
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}\n      -> ${JSON.stringify(actual)}${ok ? "" : `\n      expected ${JSON.stringify(expected)}`}`);
}
const brief = (r) => (r.ok ? "ok" : `error: ${r.error}`);
const price = (lines) => {
  const v = validateCartLines(lines);
  return v.ok ? priceOrder(v.lines, products) : v;
};

console.log("--- Quantity validation");
for (const q of [0, -1, 1.5, 999, "3", NaN, null]) {
  const r = validateCartLines([{ productId: SHIRT, quantity: q, size: "M", color: "Navy" }]);
  check(`quantity ${JSON.stringify(q)} rejected`, r.ok, false);
}
check("quantity 10 accepted", validateCartLines([{ productId: SHIRT, quantity: 10 }]).ok, true);

console.log("--- Tampered price / extra fields");
const tampered = [{ productId: SHIRT, quantity: 2, size: "M", color: "Navy", price: 1, subtotal: 1, totalAmount: 1, user_id: "evil" }];
const t = price(tampered);
check("DB price used (2 x 1200.50 + 150 shipping)", [t.subtotal, t.shippingCost, t.totalAmount], [2401, 150, 2551]);
check("snapshot comes from DB", t.items[0], {
  id: SHIRT, name: "Oxford Shirt", price: 1200.5, quantity: 2, size: "M",
  color: { name: "Navy", hex: "#001f3f" }, images: { main: "https://x/s.jpg" },
});

console.log("--- Product / variant validation");
check("non-existent product id", brief(price([{ productId: GHOST, quantity: 1 }])), "error: A product in your cart is no longer available.");
check("non-uuid product id", brief(price([{ productId: "abc", quantity: 1 }])), "error: A product in your cart is no longer available.");
check("size that does not exist", brief(price([{ productId: SHIRT, quantity: 1, size: "XXL", color: "Navy" }])), 'error: Please choose a valid size for "Oxford Shirt".');
check("missing size on sized product", brief(price([{ productId: SHIRT, quantity: 1, color: "Navy" }])), 'error: Please choose a valid size for "Oxford Shirt".');
check("color that does not exist", brief(price([{ productId: SHIRT, quantity: 1, size: "M", color: "Pink" }])), 'error: Please choose a valid color for "Oxford Shirt".');
check("product without sizes/colors needs none", price([{ productId: PANTS, quantity: 1 }]).totalAmount, 2150);

console.log("--- Stock");
check("oversell (3 pants, stock 2)", brief(price([{ productId: PANTS, quantity: 3 }])), 'error: Only 2 left of "Chino Pants". Please reduce the quantity.');
check("oversell via split lines (6 shirts across variants)", brief(price([
  { productId: SHIRT, quantity: 3, size: "M", color: "Navy" },
  { productId: SHIRT, quantity: 3, size: "L", color: "Navy" },
])), 'error: Only 5 left of "Oxford Shirt". Please reduce the quantity.');
check("duplicate identical lines merge", price([
  { productId: PANTS, quantity: 1 }, { productId: PANTS, quantity: 1 },
]).items.map((i) => i.quantity), [2]);

console.log("--- Phone normalization");
check("Bangla digits", normalizePhone("০১৭১২৩৪৫৬৭৮"), "01712345678");
check("+88 prefix with dash", normalizePhone("+8801712-345678"), "01712345678");
check("spaces", normalizePhone(" 017 1234 5678 "), "01712345678");
check("88 prefix, no plus", normalizePhone("8801712345678"), "01712345678");
check("letters rejected", normalizePhone("abc"), null);
check("too short rejected", normalizePhone("12345"), null);
check("too long rejected", normalizePhone("1".repeat(20)), null);

console.log("--- Customer / payment");
const base = { firstName: " Rahim ", lastName: "Uddin", phone: "০১৭১২৩৪৫৬৭৮", address: "House 1", upazila: "Sadar", district: "Cumilla", email: "" };
const c = validateCustomer(base);
check("valid customer", c.ok && [c.customer.name, c.customer.phone, c.customer.address, c.customer.email], ["Rahim Uddin", "01712345678", "House 1, Sadar, Cumilla", null]);
check("client-sent paymentMethod is ignored", (() => {
  const r = validateCustomer({ ...base, paymentMethod: "bkash" });
  return r.ok && !("paymentMethod" in r.customer);
})(), true);
check("fixed payment method constant", ORDER_PAYMENT_METHOD, "manual_confirmation");
check("missing name rejected", validateCustomer({ ...base, firstName: "", lastName: "" }).ok, false);
check("overlong address rejected", validateCustomer({ ...base, address: "x".repeat(400) }).ok, false);

console.log("--- Order status / payment labels");
check("pending label", orderStatusLabel("pending"), "অপেক্ষমাণ");
check("confirmed label", orderStatusLabel("confirmed"), "কনফার্মড");
check("cancelled label", orderStatusLabel("cancelled"), "বাতিল");
check("legacy shipped still labelled", orderStatusLabel("shipped"), "শিপড");
check("unknown status falls back to raw, no throw", orderStatusLabel("weird"), "weird");
check("null status does not throw", orderStatusLabel(null), "—");
check("admin can set pending/confirmed/cancelled only", ["pending", "confirmed", "cancelled", "shipped", "delivered", "x"].map(isAdminSettableStatus), [true, true, true, false, false, false]);
check("old payment methods get friendly labels", [paymentMethodLabel("cod"), paymentMethodLabel("manual_confirmation"), paymentMethodLabel("zzz")], ["ক্যাশ অন ডেলিভারি", "ফোনে কনফার্মেশন", "zzz"]);

console.log(failed === 0 ? "\nALL PASSED" : `\n${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
