BEGIN;

CREATE FUNCTION campussync_check_room_capacity(room_id text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  expected integer;
  actual integer;
BEGIN
  SELECT capacity INTO expected FROM "Room" WHERE id = room_id FOR NO KEY UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT count(*) INTO actual FROM "Bed" WHERE "roomId" = room_id AND status <> 'RETIRED';
  IF expected <> actual THEN
    RAISE EXCEPTION 'Room capacity must equal the number of physical bed records' USING ERRCODE = '23514';
  END IF;
END;
$$;

CREATE FUNCTION campussync_inventory_capacity_trigger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'Room' THEN
    PERFORM campussync_check_room_capacity(NEW.id);
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM campussync_check_room_capacity(OLD."roomId");
  ELSE
    PERFORM campussync_check_room_capacity(NEW."roomId");
    IF TG_OP = 'UPDATE' AND OLD."roomId" <> NEW."roomId" THEN
      PERFORM campussync_check_room_capacity(OLD."roomId");
    END IF;
  END IF;
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER "Room_capacity_bed_count"
AFTER INSERT OR UPDATE OF capacity ON "Room"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
EXECUTE FUNCTION campussync_inventory_capacity_trigger();

CREATE CONSTRAINT TRIGGER "Bed_capacity_bed_count"
AFTER INSERT OR UPDATE OF status, "roomId" OR DELETE ON "Bed"
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
EXECUTE FUNCTION campussync_inventory_capacity_trigger();

COMMIT;
