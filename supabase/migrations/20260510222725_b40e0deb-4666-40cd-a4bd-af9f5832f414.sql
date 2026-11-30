
-- ============ EMPLOI DU TEMPS ============
CREATE TABLE public.timetable_slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL,
  subject_id uuid NOT NULL,
  teacher_id uuid,
  day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time time NOT NULL,
  end_time time NOT NULL,
  room text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_timetable_class ON public.timetable_slots(class_id);
ALTER TABLE public.timetable_slots ENABLE ROW LEVEL SECURITY;
CREATE POLICY "timetable read" ON public.timetable_slots FOR SELECT TO authenticated USING (true);
CREATE POLICY "timetable admin write" ON public.timetable_slots FOR ALL TO authenticated
  USING (has_role(auth.uid(),'admin')) WITH CHECK (has_role(auth.uid(),'admin'));

-- ============ CAHIER DE TEXTES ============
CREATE TABLE public.lesson_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL,
  subject_id uuid NOT NULL,
  teacher_id uuid,
  lesson_date date NOT NULL,
  title text NOT NULL,
  content text,
  homework text,
  homework_due_date date,
  attachments jsonb DEFAULT '[]'::jsonb,
  notify_sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_lesson_class_date ON public.lesson_entries(class_id, lesson_date DESC);
ALTER TABLE public.lesson_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "lessons read" ON public.lesson_entries FOR SELECT TO authenticated USING (
  has_role(auth.uid(),'admin') OR
  EXISTS (SELECT 1 FROM teachers t WHERE t.id = lesson_entries.teacher_id AND t.user_id = auth.uid()) OR
  EXISTS (SELECT 1 FROM students s WHERE s.class_id = lesson_entries.class_id AND s.parent_user_id = auth.uid()) OR
  (has_role(auth.uid(),'teacher') AND EXISTS(
    SELECT 1 FROM teachers t JOIN teacher_classes tc ON tc.teacher_id=t.id
    WHERE t.user_id=auth.uid() AND tc.class_id=lesson_entries.class_id))
);
CREATE POLICY "lessons teacher write" ON public.lesson_entries FOR ALL TO authenticated USING (
  has_role(auth.uid(),'admin') OR
  EXISTS(SELECT 1 FROM teachers t WHERE t.id=lesson_entries.teacher_id AND t.user_id=auth.uid())
) WITH CHECK (
  has_role(auth.uid(),'admin') OR
  EXISTS(SELECT 1 FROM teachers t WHERE t.id=lesson_entries.teacher_id AND t.user_id=auth.uid())
);

-- ============ ABSENCES ============
CREATE TABLE public.attendance_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL,
  class_id uuid NOT NULL,
  subject_id uuid,
  date date NOT NULL,
  status text NOT NULL CHECK (status IN ('present','absent','late','excused')),
  minutes_late integer DEFAULT 0,
  reason text,
  justified boolean NOT NULL DEFAULT false,
  justification_doc_url text,
  recorded_by uuid,
  notified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_attendance_student ON public.attendance_records(student_id, date DESC);
CREATE INDEX idx_attendance_class_date ON public.attendance_records(class_id, date);
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
CREATE POLICY "attendance read" ON public.attendance_records FOR SELECT TO authenticated USING (
  has_role(auth.uid(),'admin') OR has_role(auth.uid(),'accountant') OR
  (has_role(auth.uid(),'teacher') AND teacher_can_access_student(auth.uid(), student_id)) OR
  EXISTS(SELECT 1 FROM students s WHERE s.id=attendance_records.student_id AND s.parent_user_id=auth.uid())
);
CREATE POLICY "attendance write" ON public.attendance_records FOR ALL TO authenticated USING (
  has_role(auth.uid(),'admin') OR
  (has_role(auth.uid(),'teacher') AND teacher_can_access_student(auth.uid(), student_id))
) WITH CHECK (
  has_role(auth.uid(),'admin') OR
  (has_role(auth.uid(),'teacher') AND teacher_can_access_student(auth.uid(), student_id))
);

-- ============ CONSEILS DE CLASSE ============
CREATE TABLE public.council_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL,
  term text NOT NULL CHECK (term IN ('T1','T2','T3')),
  year text NOT NULL,
  held_on date,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','finalized')),
  general_chair text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.council_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "council sessions read" ON public.council_sessions FOR SELECT TO authenticated USING (
  has_role(auth.uid(),'admin') OR
  (has_role(auth.uid(),'teacher') AND EXISTS(
    SELECT 1 FROM teachers t JOIN teacher_classes tc ON tc.teacher_id=t.id
    WHERE t.user_id=auth.uid() AND tc.class_id=council_sessions.class_id))
);
CREATE POLICY "council sessions admin write" ON public.council_sessions FOR ALL TO authenticated
  USING (has_role(auth.uid(),'admin')) WITH CHECK (has_role(auth.uid(),'admin'));

CREATE TABLE public.council_appreciations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.council_sessions(id) ON DELETE CASCADE,
  student_id uuid NOT NULL,
  subject_id uuid,
  teacher_id uuid,
  appreciation text,
  decision text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(session_id, student_id, subject_id)
);
CREATE INDEX idx_council_appr_session ON public.council_appreciations(session_id);
ALTER TABLE public.council_appreciations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "council appr read" ON public.council_appreciations FOR SELECT TO authenticated USING (
  has_role(auth.uid(),'admin') OR
  (has_role(auth.uid(),'teacher') AND EXISTS(
    SELECT 1 FROM council_sessions cs JOIN teachers t ON t.user_id=auth.uid()
    JOIN teacher_classes tc ON tc.teacher_id=t.id AND tc.class_id=cs.class_id
    WHERE cs.id=council_appreciations.session_id)) OR
  EXISTS(SELECT 1 FROM students s WHERE s.id=council_appreciations.student_id AND s.parent_user_id=auth.uid())
);
CREATE POLICY "council appr write" ON public.council_appreciations FOR ALL TO authenticated USING (
  has_role(auth.uid(),'admin') OR (
    has_role(auth.uid(),'teacher') AND
    EXISTS(SELECT 1 FROM council_sessions cs WHERE cs.id=council_appreciations.session_id AND cs.status='draft') AND
    (subject_id IS NULL OR teacher_can_access_grade(auth.uid(), student_id, subject_id))
  )
) WITH CHECK (
  has_role(auth.uid(),'admin') OR (
    has_role(auth.uid(),'teacher') AND
    EXISTS(SELECT 1 FROM council_sessions cs WHERE cs.id=council_appreciations.session_id AND cs.status='draft') AND
    (subject_id IS NULL OR teacher_can_access_grade(auth.uid(), student_id, subject_id))
  )
);

-- ============ STORAGE BUCKET ============
INSERT INTO storage.buckets (id, name, public) VALUES ('attendance-docs','attendance-docs', false)
  ON CONFLICT (id) DO NOTHING;

CREATE POLICY "attendance docs admin all" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id='attendance-docs' AND has_role(auth.uid(),'admin'))
  WITH CHECK (bucket_id='attendance-docs' AND has_role(auth.uid(),'admin'));

CREATE POLICY "attendance docs teacher rw" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id='attendance-docs' AND has_role(auth.uid(),'teacher'))
  WITH CHECK (bucket_id='attendance-docs' AND has_role(auth.uid(),'teacher'));

CREATE POLICY "attendance docs parent read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id='attendance-docs');
