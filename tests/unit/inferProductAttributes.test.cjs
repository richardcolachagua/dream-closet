const test = require("node:test");
const assert = require("node:assert/strict");
const {
  inferCategory,
  inferAvailability,
  inferGender,
} = require("../../functions/search/normalization/inferProductAttributes");

const categoryCases = [
  ["ALDO Mens Amur Dress Boot", "shoes"],
  ["Tommy Jeans premium leather moto boots in black", "shoes"],
  ["Levi boot cut jeans", "bottoms"],
  ["Duckworth Men's Comet Hoody", "tops"],
  ["Columbia raincoat", "outerwear"],
  ["Columbia rain coat", "outerwear"],
];

for (const [name, expected] of categoryCases) {
  test(`inferCategory: ${name}`, () => {
    assert.equal(inferCategory(name), expected);
  });
}

const availabilityCases = [
  [{ availability: "unavailable" }, "outofstock"],
  [{ availability: "SoldOut" }, "outofstock"],
  [{ availability: "Available, no backorders" }, "instock"],
  [{ availability: "unknown" }, "unknown"],
  [{ inStock: false }, "outofstock"],
  [null, "unknown"],
];

for (const [input, expected] of availabilityCases) {
  test(`inferAvailability: ${JSON.stringify(input)}`, () => {
    assert.equal(inferAvailability(input), expected);
  });
}

test("inferGender does not match men inside women", () => {
  assert.equal(inferGender("Women's hoodie"), "female");
});
