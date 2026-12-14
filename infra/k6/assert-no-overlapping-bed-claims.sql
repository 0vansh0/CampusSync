WITH active_claims AS (
  SELECT "id", "bedId", "startsAt", "endsAt"
  FROM "StudentBooking"
  WHERE "status" = 'CONFIRMED'
     OR ("status" = 'HOLD' AND "holdExpiresAt" > NOW())
)
SELECT COUNT(*)::bigint
FROM active_claims first_claim
JOIN active_claims second_claim
  ON first_claim."id" < second_claim."id"
 AND first_claim."bedId" = second_claim."bedId"
 AND first_claim."startsAt" < second_claim."endsAt"
 AND first_claim."endsAt" > second_claim."startsAt";
