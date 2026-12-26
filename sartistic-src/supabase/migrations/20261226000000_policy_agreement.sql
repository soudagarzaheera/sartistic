-- Records the customer's agreement to the store policies with each order.
--
-- RUN THIS BEFORE DEPLOYING the matching site code: checkout writes these
-- columns, so orders can't be placed until they exist. Safe to run early (the
-- previous site version ignores them) and safe to run more than once.
--
-- Both columns stay NULL for orders placed before the checkbox existed.

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS policies_agreed_at timestamptz,
  ADD COLUMN IF NOT EXISTS policies_version text;

COMMENT ON COLUMN public.orders.policies_agreed_at IS
  'When the customer ticked the policy agreement at checkout';
COMMENT ON COLUMN public.orders.policies_version IS
  'POLICY_VERSION (src/lib/policies.ts) of the wording the customer agreed to';

-- The record can't be edited from the browser afterwards, including by admins,
-- and its time always comes from the database clock.
CREATE OR REPLACE FUNCTION public.protect_order_policy_agreement()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW; -- service_role / database owner (server code, SQL editor)
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.policies_agreed_at IS NOT NULL THEN
      NEW.policies_agreed_at := now();
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.policies_agreed_at IS DISTINCT FROM OLD.policies_agreed_at
     OR NEW.policies_version IS DISTINCT FROM OLD.policies_version THEN
    RAISE EXCEPTION 'The policy agreement on an order cannot be changed'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.protect_order_policy_agreement() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS orders_protect_policy_agreement ON public.orders;
CREATE TRIGGER orders_protect_policy_agreement BEFORE INSERT OR UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.protect_order_policy_agreement();

-- Product tabs still carrying the original sample text contradict the new
-- policies. Only exact matches are replaced; text edited in the admin is kept.
UPDATE public.products
SET storage_instructions = 'For best results, move your cones straight to the freezer upon delivery to keep them fresh for 3–6 months.'
WHERE storage_instructions = 'Store in a cool, dry place away from direct sunlight. Refrigerate unopened cones for longer freshness.';

UPDATE public.products
SET shipping_information = 'We dispatch orders twice a week — on Mondays and Thursdays.'
WHERE shipping_information = 'Dispatched within 2 business days. Delivery timelines vary by location.';

-- Hidden on the storefront, but it contradicts the no-returns policy.
UPDATE public.products
SET return_information = NULL
WHERE return_information = 'Unopened items may be returned within 7 days of delivery.';
