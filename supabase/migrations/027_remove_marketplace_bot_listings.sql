-- Remove seeded/bot sample marketplace listings so only real user listings appear.
-- Safe and idempotent: can be run directly in the Supabase SQL Editor.

delete from public.marketplace_listings
where seller_id is null
   or slug in (
     'ox-18-inch-rechargeable-standing-fan',
     'hp-elitebook-840-g5-core-i5-16gb',
     'mouka-foam-student-mattress-6x4',
     '2-burner-table-gas-cooker-6kg-cylinder',
     'engineering-basic-sciences-past-questions',
     'retro-oversized-streetwear-tees-absu',
     'retro-oversized-streetwear-tees-umudike'
   );
