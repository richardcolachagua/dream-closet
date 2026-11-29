const {parsePriceValue} = require('../../shared/priceUtils');
const {
  record,
  text,
  normalizeProductUrl,
  normalizeCurrency,
  productIdentity,
  imageUrl,
  displayPrice,
} = require('../../shared/productUtils');
const {
  inferAvailability,
  inferBrand,
  inferCategory,
  inferColors,
  inferGender,
} = require('./inferProductAttributes');

const isGoogleShoppingUrl = (value) => {
  try {
    return /(^|\.)google\.[a-z.]+$/i.test(new URL(value).hostname);
  } catch {
    return false;
  }
};

const normalizeBrightDataProduct = (product) => {
  if (!record(product)) {
    return null;
  }

  const name = text(product.title);
  const buyingOptions = Array.isArray(product.buying_options) ?
    product.buying_options :
    [];
  const productUrl =
    normalizeProductUrl(product.seller_url) ||
    normalizeProductUrl(buyingOptions.find((option) =>
      record(option) && typeof option.seller_url === 'string',
    )?.seller_url) ||
    normalizeProductUrl(product.url);
  if (!name || !productUrl) {
    return null;
  }

  const currency =
    normalizeCurrency(product.currency) ||
    normalizeCurrency(product.currency_code) ||
    (product.currency === '$' ? 'USD' : null);
  const numericPrice =
    parsePriceValue(product.sale_price) ??
    parsePriceValue(product.final_price) ??
    parsePriceValue(product.item_price) ??
    parsePriceValue(product.total_price) ??
    parsePriceValue(product.initial_price) ??
    parsePriceValue(product.price);
  const store = text(product.store_name, 100) ||
    text(product.seller_name, 100);
  const source = store ||
    (isGoogleShoppingUrl(productUrl) ?
      'Google Shopping' :
      new URL(productUrl).hostname);
  const rawId = product.product_id;
  const providerId =
    typeof rawId === 'string' ?
      text(rawId, 400) :
      typeof rawId === 'number' && Number.isFinite(rawId) ?
        String(rawId) :
        '';
  const id = productIdentity(
      'brightdata',
      providerId ? `${source.toLowerCase()}:${providerId}` : null,
      productUrl,
  );
  const photos = [
    ...(typeof product.image_url === 'string' ? [product.image_url] : []),
    ...(typeof product.image === 'string' ? [product.image] : []),
    ...(Array.isArray(product.images) ? product.images : []),
  ];

  return {
    id,
    itemId: id,
    provider: 'brightdata',
    name,
    title: name,
    price: displayPrice(numericPrice, currency),
    numericPrice,
    currency,
    currencyBasis: currency ? 'provider' : 'unknown',
    linkType: isGoogleShoppingUrl(productUrl) ? 'marketplace' : 'retailer',
    imageUrl: imageUrl(photos),
    productUrl,
    source,
    brand: text(inferBrand(product)),
    gender: inferGender(name),
    category: inferCategory(name),
    subcategory: '',
    size: [],
    color: inferColors(name),
    material: '',
    availability: inferAvailability(product),
  };
};

module.exports = {normalizeBrightDataProduct};
