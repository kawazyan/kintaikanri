-- シフトを後から登録・変更したとき、同じスタッフ・同じ日(JST)の未紐づけ打刻を自動で紐づける。
-- DBの時刻はUTC保存なので、JSTの日付は + interval '9 hours' で求める。
CREATE OR REPLACE FUNCTION link_clock_records_to_shift() RETURNS trigger AS $$
DECLARE d date := (NEW."startTime" + interval '9 hours')::date;
BEGIN
  IF NEW."cancelledAt" IS NOT NULL THEN RETURN NEW; END IF;
  -- 同じ日に有効なシフトが2つ以上あるときは、どちらか決められないので紐づけない
  IF EXISTS (SELECT 1 FROM "Shift" h WHERE h."staffId" = NEW."staffId" AND h.id <> NEW.id AND h."cancelledAt" IS NULL
             AND (h."startTime" + interval '9 hours')::date = d) THEN RETURN NEW; END IF;

  WITH target AS (
    -- 出勤は一番早いもの、退勤は一番遅いもの。すでに同じ種類があるシフトには足さない
    SELECT DISTINCT ON (r.type) r.id, to_jsonb(r) AS before
    FROM "ClockRecord" r
    WHERE r."staffId" = NEW."staffId" AND r."shiftId" IS NULL
      AND (r."timestamp" + interval '9 hours')::date = d
      AND NOT EXISTS (SELECT 1 FROM "ClockRecord" x WHERE x."shiftId" = NEW.id AND x.type = r.type)
    ORDER BY r.type, CASE WHEN r.type = 'IN' THEN r."timestamp" END ASC, r."timestamp" DESC
  ), linked AS (
    UPDATE "ClockRecord" r SET "shiftId" = NEW.id, "updatedAt" = now() AT TIME ZONE 'utc'
    FROM target t WHERE r.id = t.id
    RETURNING r.id, r."staffId", t.before, to_jsonb(r) AS after
  )
  INSERT INTO "ClockRecordHistory" (id, "clockRecordId", "staffId", "changeType", before, after, "operatorName", "changedAt")
  SELECT gen_random_uuid()::text, id, "staffId", 'UPDATE', before, after, '自動(シフト紐づけ)', now() AT TIME ZONE 'utc' FROM linked;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS shift_link_clock_records ON "Shift";
CREATE TRIGGER shift_link_clock_records
  AFTER INSERT OR UPDATE OF "staffId", "startTime", "cancelledAt" ON "Shift"
  FOR EACH ROW EXECUTE FUNCTION link_clock_records_to_shift();
