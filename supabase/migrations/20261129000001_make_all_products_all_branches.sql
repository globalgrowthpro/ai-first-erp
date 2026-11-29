-- Make all existing products available across all branches (branch_id = NULL)
UPDATE public.products
SET branch_id = NULL
WHERE branch_id IS NOT NULL;
