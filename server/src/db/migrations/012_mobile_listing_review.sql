-- Android-only transactional edit/resubmission. Existing web routes are unchanged.
CREATE OR REPLACE FUNCTION mobile_update_listing(
  product_uuid UUID,
  actor_uuid UUID,
  expected_updated_at TIMESTAMP,
  changes JSONB
) RETURNS BOOLEAN
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  current_product products%ROWTYPE;
  company_rate NUMERIC;
  image_count INTEGER;
  allowed_count INTEGER;
BEGIN
  SELECT * INTO current_product FROM products WHERE id = product_uuid FOR UPDATE;
  IF NOT FOUND OR current_product.updated_at IS DISTINCT FROM expected_updated_at THEN RETURN FALSE; END IF;
  -- The API checks owner/company scope before invoking this service-only RPC.
  -- The database additionally requires that the supplied actor is an active user.
  IF NOT EXISTS (SELECT 1 FROM users WHERE id = actor_uuid AND is_active = true) THEN
    RAISE EXCEPTION 'Inactive actor';
  END IF;
  SELECT dollar_rate INTO company_rate FROM merchants WHERE id = current_product.merchant_id;
  image_count := jsonb_array_length(changes->'images');
  IF image_count < 2 OR image_count > 10 THEN RAISE EXCEPTION 'Invalid image count'; END IF;
  SELECT COUNT(DISTINCT image_url) INTO allowed_count
  FROM jsonb_array_elements_text(changes->'images') AS requested(image_url)
  WHERE EXISTS (SELECT 1 FROM product_images p WHERE p.product_id = product_uuid AND p.image_url = requested.image_url)
     OR EXISTS (SELECT 1 FROM media_assets a WHERE a.owner_id = actor_uuid AND a.public_url = requested.image_url);
  IF allowed_count <> image_count THEN RAISE EXCEPTION 'Image ownership required'; END IF;
  IF changes->>'currency' = 'USD' AND COALESCE(company_rate, 0) <= 0 THEN RAISE EXCEPTION 'Company exchange rate is not configured'; END IF;

  UPDATE products SET
    name = changes->>'name', name_en = changes->>'nameEn', category = changes->>'category',
    description = changes->>'description', condition = (changes->>'condition')::product_condition,
    price = (changes->>'price')::NUMERIC, original_price = (changes->>'price')::NUMERIC,
    currency = (changes->>'currency')::currency_type,
    price_syp = (changes->>'price')::NUMERIC * CASE WHEN changes->>'currency' = 'USD' THEN company_rate ELSE 1 END,
    dollar_rate_snapshot = CASE WHEN changes->>'currency' = 'USD' THEN company_rate ELSE NULL END,
    stock_quantity = (changes->>'stockQuantity')::INTEGER,
    manufacturer = changes->>'manufacturer', country_of_origin = changes->>'countryOfOrigin',
    seller_province = changes->>'sellerProvince', seller_university = changes->>'sellerUniversity',
    defects = changes->>'defects', usage_duration_months = (changes->>'usageDurationMonths')::INTEGER,
    delivery_inside_province = (changes->>'deliveryInsideProvince')::BOOLEAN,
    delivery_outside_province = (changes->>'deliveryOutsideProvince')::BOOLEAN,
    delivery_provider = 'platform',
    seller_declaration = (changes->>'sellerDeclaration')::BOOLEAN,
    platform_fee_accepted = (changes->>'platformFeeAccepted')::BOOLEAN,
    metadata = COALESCE(current_product.metadata, '{}'::JSONB) || COALESCE(changes->'metadata', '{}'::JSONB),
    is_approved = false, status = 'pending', rejection_reason = NULL, updated_at = NOW()
  WHERE id = product_uuid;

  DELETE FROM product_images WHERE product_id = product_uuid;
  INSERT INTO product_images (product_id, image_url, is_primary, created_by)
  SELECT product_uuid, image_url, position = 1, actor_uuid
  FROM jsonb_array_elements_text(changes->'images') WITH ORDINALITY AS requested(image_url, position);
  UPDATE media_assets SET attached_at = COALESCE(attached_at, NOW())
  WHERE public_url IN (SELECT jsonb_array_elements_text(changes->'images'));
  RETURN TRUE;
END;
$$;
REVOKE ALL ON FUNCTION mobile_update_listing(UUID, UUID, TIMESTAMP, JSONB) FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON FUNCTION mobile_update_listing(UUID, UUID, TIMESTAMP, JSONB) FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON FUNCTION mobile_update_listing(UUID, UUID, TIMESTAMP, JSONB) FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION mobile_update_listing(UUID, UUID, TIMESTAMP, JSONB) TO service_role;
  END IF;
END;
$$;
