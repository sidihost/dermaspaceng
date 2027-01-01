-- MANUAL, APPROVAL-REQUIRED STEP. Not run by next build or on merge.
-- Deploy all guarded writers first. Existing active clashes make this CREATE fail;
-- review them with the owner; never delete or cancel customer bookings automatically.
-- NULL status is active. Completed consultations keep their historical slot.
-- Dates before 2027 are left out so an old double booking keeps its history and
-- does not block the index. New bookings are always in the future, so all are covered.
-- No customer data is rewritten. This index also protects direct database writers.
CREATE UNIQUE INDEX IF NOT EXISTS consultations_active_branch_date_time_unique
ON consultations ((CASE lower(split_part(btrim(location), ' - ', 1)) WHEN 'victoria island' THEN 'vi' ELSE lower(split_part(btrim(location), ' - ', 1)) END), appointment_date, (CASE WHEN lower(regexp_replace(btrim(appointment_time), '\s', '', 'g')) ~ '^(0?[1-9]|1[0-2]):[0-5][0-9](:00)?(am|pm)$' THEN ((split_part(lower(regexp_replace(btrim(appointment_time), '\s', '', 'g')), ':', 1)::int % 12) + CASE WHEN right(lower(regexp_replace(btrim(appointment_time), '\s', '', 'g')),2) = 'pm' THEN 12 ELSE 0 END) * 60 + substring(split_part(lower(regexp_replace(btrim(appointment_time), '\s', '', 'g')), ':', 2) from 1 for 2)::int WHEN lower(regexp_replace(btrim(appointment_time), '\s', '', 'g')) ~ '^([01]?[0-9]|2[0-3]):[0-5][0-9](:00)?$' THEN split_part(lower(regexp_replace(btrim(appointment_time), '\s', '', 'g')), ':', 1)::int * 60 + substring(split_part(lower(regexp_replace(btrim(appointment_time), '\s', '', 'g')), ':', 2) from 1 for 2)::int ELSE NULL END))
WHERE status IS DISTINCT FROM 'cancelled' AND appointment_date >= DATE '2027-01-01';
