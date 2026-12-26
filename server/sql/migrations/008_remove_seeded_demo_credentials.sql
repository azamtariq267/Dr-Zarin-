UPDATE users
SET disabled_at = COALESCE(disabled_at, UTC_TIMESTAMP()),
    password_hash = NULL,
    firebase_uid = NULL
WHERE id IN ('u_doctor_zarin', 'u_patient_demo', 'u_admin_demo', 'u_trainee_demo');
