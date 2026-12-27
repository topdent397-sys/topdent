// Android projections deliberately whitelist fields; never spread database rows
// into a buyer response (metadata can contain the seller's private contact data).
const PUBLIC_FIELDS = [
  'id', 'name', 'name_en', 'code', 'category', 'sub_category', 'description', 'specifications',
  'condition', 'price', 'currency', 'price_syp', 'stock_quantity', 'manufacturer', 'country_of_origin',
  'seller_province', 'seller_university', 'usage_duration_months', 'defects', 'warranty_details',
  'warranty_months', 'accessories', 'maintenance_details', 'expiration_date'
];
export function publicMobileProduct(product) {
  if (!product) return null;
  return {
    ...Object.fromEntries(PUBLIC_FIELDS.map((key) => [key, product[key] ?? null])),
    price: product.price_syp ?? product.price ?? 0,
    price_syp: product.price_syp ?? product.price ?? 0,
    currency: 'SYP',
    listing_company: product.merchant?.is_personal_seller ? 'TopDent' : product.merchant?.company_name || 'TopDent',
    images: (product.images || []).map((image) => ({ image_url: image.image_url, is_primary: Boolean(image.is_primary) }))
  };
}

// A delivery charge is shared once by products with the same tariff and speed.
// Merchant sub-orders remain separate for accounting and access isolation.
export function groupMobileDeliveries(entries, speed) {
  const groups = new Map();
  for (const entry of entries) {
    const cents = Math.round(Number(entry.cost) * 100);
    if (!Number.isSafeInteger(cents) || cents < 0) throw new Error('Invalid delivery tariff');
    const key = `${speed}:${cents}`;
    if (!groups.has(key)) groups.set(key, { id: key, speed, deliveryCost: cents / 100, entries: [] });
    groups.get(key).entries.push(entry);
  }
  const charges = new Map();
  const deliveryGroups = [...groups.values()].map((group) => {
    const merchantIds = [...new Set(group.entries.map((e) => e.line.product.merchant_id))];
    const cents = Math.round(group.deliveryCost * 100);
    // Integer-cent allocation keeps child and parent invoices exactly reconciled.
    merchantIds.forEach((id, i) => {
      const charge = (Math.floor(cents / merchantIds.length) + (i < cents % merchantIds.length ? 1 : 0)) / 100;
      charges.set(id, (charges.get(id) || 0) + charge);
    });
    return {
      id: group.id, speed, speedLabel: { normal: 'عادي', urgent: 'سريع', very_urgent: 'فوري' }[speed],
      deliveryCost: group.deliveryCost,
      items: group.entries.map(({ line }) => ({ productId: line.product.id, name: line.product.name, quantity: line.quantity }))
    };
  });
  return { charges, deliveryGroups };
}
