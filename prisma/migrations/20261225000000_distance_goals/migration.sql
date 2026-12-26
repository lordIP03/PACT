ALTER TABLE "commitments"
  ALTER COLUMN "planned_duration_seconds" DROP NOT NULL,
  ADD COLUMN "planned_distance_meters" INTEGER,
  ADD CONSTRAINT "commitments_one_goal" CHECK (
    num_nonnulls("planned_duration_seconds", "planned_distance_meters") = 1
    AND ("planned_distance_meters" IS NULL OR "planned_distance_meters" >= 1000)
  );
