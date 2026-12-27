import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import pg from 'pg';

// Only points to a disposable database explicitly provided by the test runner.
// Never uses DATABASE_URL or a production Supabase connection.
test('Android listing edit is transactional, rejects stale updates, and enforces image ownership', { skip: !process.env.MOBILE_TEST_DATABASE_URL }, async () => {
  const client = new pg.Client({ connectionString: process.env.MOBILE_TEST_DATABASE_URL });
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query(`
      INSERT INTO users (id, email, password, full_name, role, is_active)
      VALUES ('00000000-0000-4000-8000-000000000001', 'android-test@example.com', 'test-only', 'Test User', 'customer', true);
      INSERT INTO merchants (id, user_id, company_name, dollar_rate)
      VALUES ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'Test Merchant', 10000);
      INSERT INTO products (id, merchant_id, name, code, category, description, price, currency, stock_quantity, updated_at)
      VALUES ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000002', 'Original', 'ANDROID-TEST', 'أجهزة', 'Original description', 10, 'SYP', 5, '2026-01-01');
      INSERT INTO product_images (product_id, image_url, is_primary)
      VALUES ('00000000-0000-4000-8000-000000000003', 'https://cdn.example.com/1.jpg', true),
             ('00000000-0000-4000-8000-000000000003', 'https://cdn.example.com/2.jpg', false);
    `);
    const sql = await fs.readFile(new URL('../src/db/migrations/012_mobile_listing_review.sql', import.meta.url), 'utf8');
    await client.query(sql);
    const changes = {
      name: 'Edited', nameEn: 'English', category: 'أجهزة', description: 'Edited description', condition: 'used',
      price: 120000, currency: 'SYP', stockQuantity: 4, manufacturer: 'KaVo', countryOfOrigin: 'Germany',
      sellerProvince: 'دمشق', usageDurationMonths: 6, defects: 'لا يوجد',
      deliveryInsideProvince: false, deliveryOutsideProvince: true, sellerDeclaration: true, platformFeeAccepted: true,
      metadata: { seller_contact: { phone: 'private' } }, images: ['https://cdn.example.com/2.jpg', 'https://cdn.example.com/1.jpg']
    };
    const args = ['00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001', '2026-01-01', JSON.stringify(changes)];
    const query = 'SELECT mobile_update_listing($1, $2, $3, $4) AS updated';
    assert.equal((await client.query(query, args)).rows[0].updated, true);
    const product = (await client.query('SELECT *, updated_at::text AS version FROM products WHERE id = $1', [args[0]])).rows[0];
    assert.equal(product.name, 'Edited');
    assert.equal(product.status, 'pending');
    assert.equal(product.is_approved, false);
    assert.equal(Number(product.price_syp), 120000);
    assert.equal(product.delivery_inside_province, false);
    assert.equal((await client.query('SELECT image_url FROM product_images WHERE product_id = $1 AND is_primary = true', [args[0]])).rows[0].image_url, changes.images[0]);
    assert.equal((await client.query(query, args)).rows[0].updated, false);

    await client.query('SAVEPOINT bad_image');
    await assert.rejects(client.query(query, [args[0], args[1], product.version, JSON.stringify({ ...changes, name: 'Must not save', images: [changes.images[0], 'https://attacker.example.com/stolen.jpg'] })]), /Image ownership/);
    await client.query('ROLLBACK TO SAVEPOINT bad_image');
    assert.equal((await client.query('SELECT name FROM products WHERE id = $1', [args[0]])).rows[0].name, 'Edited');
    assert.equal(Number((await client.query('SELECT COUNT(*) FROM product_images WHERE product_id = $1', [args[0]])).rows[0].count), 2);
  } finally {
    await client.query('ROLLBACK');
    await client.end();
  }
});
