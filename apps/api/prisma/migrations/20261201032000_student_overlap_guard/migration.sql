BEGIN;

ALTER TABLE "StudentBooking" ADD CONSTRAINT "StudentBooking_no_overlapping_student_claims"
  EXCLUDE USING gist ("studentId" WITH =, tsrange("startsAt", "endsAt", '[)') WITH &&)
  WHERE (status IN ('HOLD', 'CONFIRMED'));

COMMIT;
