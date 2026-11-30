DROP FUNCTION IF EXISTS public.promote_students_individual(jsonb);

REVOKE ALL ON FUNCTION public.promote_students(jsonb, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.promote_students_individual(jsonb, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.revert_promotion_batch(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.revert_promotion_move(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_promotion_move(uuid, uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.promote_students(jsonb, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.promote_students_individual(jsonb, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revert_promotion_batch(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revert_promotion_move(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_promotion_move(uuid, uuid) TO authenticated;