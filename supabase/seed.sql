-- Optional. Example goals so the first visitors have something to vote on.
-- They are labelled "Example" in the app, shown only after real goals run out,
-- and left out of every statistic. Remove them with:
--   delete from goals where is_example;
insert into public.goals (slug, body, country, is_example) values
  ('example-marathon', 'Run a full marathon without walking', 'KE', true),
  ('example-novel', 'Finish the novel I started in 2019', 'IE', true),
  ('example-spanish', 'Hold a ten-minute conversation in Spanish', 'CA', true),
  ('example-phone', 'Keep my phone out of the bedroom all year', 'DE', true),
  ('example-bread', 'Bake every loaf of bread my family eats', 'FR', true),
  ('example-swim', 'Learn to swim at 41', 'IN', true)
on conflict (slug) do nothing;
