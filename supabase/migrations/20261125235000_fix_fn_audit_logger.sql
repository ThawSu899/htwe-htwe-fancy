-- Fix fn_audit_logger to safely handle tables without deleted_at (e.g. rental_items)
CREATE OR REPLACE FUNCTION public.fn_audit_logger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_action TEXT;
    v_record_id UUID;
    v_user_id UUID;
    v_old_del TEXT;
    v_new_del TEXT;
BEGIN
    v_user_id := auth.uid();

    IF TG_OP = 'INSERT' THEN
        v_action := 'INSERT';
        v_record_id := NEW.id;
        INSERT INTO public.audit_log (table_name, record_id, action, new_data, user_id)
        VALUES (TG_TABLE_NAME, v_record_id, v_action, to_jsonb(NEW), v_user_id);
        RETURN NEW;
    ELSIF TG_OP = 'UPDATE' THEN
        v_old_del := to_jsonb(OLD)->>'deleted_at';
        v_new_del := to_jsonb(NEW)->>'deleted_at';
        IF (v_old_del IS NULL AND v_new_del IS NOT NULL) THEN
            v_action := 'SOFT_DELETE';
        ELSE
            v_action := 'UPDATE';
        END IF;
        v_record_id := NEW.id;
        INSERT INTO audit_log (table_name, record_id, action, old_data, new_data, user_id)
        VALUES (TG_TABLE_NAME, v_record_id, v_action, to_jsonb(OLD), to_jsonb(NEW), v_user_id);
        RETURN NEW;
    END IF;
    RETURN NULL;
END;
$$;
