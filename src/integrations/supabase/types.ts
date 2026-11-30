export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          academic_year: string
          address: string | null
          currency: string
          currency_symbol: string
          email: string | null
          logo_url: string | null
          meal_fee_monthly: number
          pdf_footer_text: string | null
          pdf_header_text: string | null
          pdf_primary_color: string
          pdf_show_logo: boolean
          pdf_show_school_info: boolean
          phone: string | null
          school_id: string
          school_name: string
          updated_at: string
        }
        Insert: {
          academic_year?: string
          address?: string | null
          currency?: string
          currency_symbol?: string
          email?: string | null
          logo_url?: string | null
          meal_fee_monthly?: number
          pdf_footer_text?: string | null
          pdf_header_text?: string | null
          pdf_primary_color?: string
          pdf_show_logo?: boolean
          pdf_show_school_info?: boolean
          phone?: string | null
          school_id?: string
          school_name?: string
          updated_at?: string
        }
        Update: {
          academic_year?: string
          address?: string | null
          currency?: string
          currency_symbol?: string
          email?: string | null
          logo_url?: string | null
          meal_fee_monthly?: number
          pdf_footer_text?: string | null
          pdf_header_text?: string | null
          pdf_primary_color?: string
          pdf_show_logo?: boolean
          pdf_show_school_info?: boolean
          phone?: string | null
          school_id?: string
          school_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_settings_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: true
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_records: {
        Row: {
          class_id: string
          created_at: string
          date: string
          id: string
          justification_doc_url: string | null
          justified: boolean
          minutes_late: number | null
          notified_at: string | null
          reason: string | null
          recorded_by: string | null
          school_id: string
          status: string
          student_id: string
          subject_id: string | null
        }
        Insert: {
          class_id: string
          created_at?: string
          date: string
          id?: string
          justification_doc_url?: string | null
          justified?: boolean
          minutes_late?: number | null
          notified_at?: string | null
          reason?: string | null
          recorded_by?: string | null
          school_id?: string
          status: string
          student_id: string
          subject_id?: string | null
        }
        Update: {
          class_id?: string
          created_at?: string
          date?: string
          id?: string
          justification_doc_url?: string | null
          justified?: boolean
          minutes_late?: number | null
          notified_at?: string | null
          reason?: string | null
          recorded_by?: string | null
          school_id?: string
          status?: string
          student_id?: string
          subject_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attendance_records_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_records_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_records_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_records_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          created_at: string
          id: string
          new_data: Json | null
          old_data: Json | null
          record_id: string | null
          school_id: string | null
          table_name: string
          user_email: string | null
          user_id: string | null
        }
        Insert: {
          action: string
          created_at?: string
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          school_id?: string | null
          table_name: string
          user_email?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string | null
          school_id?: string | null
          table_name?: string
          user_email?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      bulletin_templates: {
        Row: {
          appreciations: Json
          created_at: string
          footer_note: string | null
          header_note: string | null
          id: string
          mentions: Json
          orientation: string
          paper_format: string
          school_id: string
          show_class_stats: boolean
          show_dev_compo: boolean
          show_general_appreciation: boolean
          show_mention: boolean
          show_rank: boolean
          show_signatures: boolean
          show_teacher_comments: boolean
          signature_left_label: string
          signature_right_label: string
          title: string
          updated_at: string
        }
        Insert: {
          appreciations?: Json
          created_at?: string
          footer_note?: string | null
          header_note?: string | null
          id?: string
          mentions?: Json
          orientation?: string
          paper_format?: string
          school_id: string
          show_class_stats?: boolean
          show_dev_compo?: boolean
          show_general_appreciation?: boolean
          show_mention?: boolean
          show_rank?: boolean
          show_signatures?: boolean
          show_teacher_comments?: boolean
          signature_left_label?: string
          signature_right_label?: string
          title?: string
          updated_at?: string
        }
        Update: {
          appreciations?: Json
          created_at?: string
          footer_note?: string | null
          header_note?: string | null
          id?: string
          mentions?: Json
          orientation?: string
          paper_format?: string
          school_id?: string
          show_class_stats?: boolean
          show_dev_compo?: boolean
          show_general_appreciation?: boolean
          show_mention?: boolean
          show_rank?: boolean
          show_signatures?: boolean
          show_teacher_comments?: boolean
          signature_left_label?: string
          signature_right_label?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bulletin_templates_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: true
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      classes: {
        Row: {
          created_at: string
          id: string
          level: string | null
          name: string
          school_id: string
          year: string
        }
        Insert: {
          created_at?: string
          id?: string
          level?: string | null
          name: string
          school_id?: string
          year?: string
        }
        Update: {
          created_at?: string
          id?: string
          level?: string | null
          name?: string
          school_id?: string
          year?: string
        }
        Relationships: [
          {
            foreignKeyName: "classes_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      council_appreciations: {
        Row: {
          appreciation: string | null
          created_at: string
          decision: string | null
          id: string
          school_id: string
          session_id: string
          student_id: string
          subject_id: string | null
          teacher_id: string | null
        }
        Insert: {
          appreciation?: string | null
          created_at?: string
          decision?: string | null
          id?: string
          school_id?: string
          session_id: string
          student_id: string
          subject_id?: string | null
          teacher_id?: string | null
        }
        Update: {
          appreciation?: string | null
          created_at?: string
          decision?: string | null
          id?: string
          school_id?: string
          session_id?: string
          student_id?: string
          subject_id?: string | null
          teacher_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "council_appreciations_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "council_appreciations_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "council_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "council_appreciations_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "council_appreciations_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "council_appreciations_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "council_appreciations_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      council_sessions: {
        Row: {
          class_id: string
          created_at: string
          general_chair: string | null
          held_on: string | null
          id: string
          school_id: string
          status: string
          term: string
          year: string
        }
        Insert: {
          class_id: string
          created_at?: string
          general_chair?: string | null
          held_on?: string | null
          id?: string
          school_id?: string
          status?: string
          term: string
          year: string
        }
        Update: {
          class_id?: string
          created_at?: string
          general_chair?: string | null
          held_on?: string | null
          id?: string
          school_id?: string
          status?: string
          term?: string
          year?: string
        }
        Relationships: [
          {
            foreignKeyName: "council_sessions_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "council_sessions_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      grades: {
        Row: {
          class_id: string | null
          comment: string | null
          created_at: string
          id: string
          kind: string
          max_score: number
          school_id: string
          score: number
          student_id: string
          subject_id: string
          teacher_id: string | null
          term: string
          year: string | null
        }
        Insert: {
          class_id?: string | null
          comment?: string | null
          created_at?: string
          id?: string
          kind?: string
          max_score?: number
          school_id?: string
          score: number
          student_id: string
          subject_id: string
          teacher_id?: string | null
          term?: string
          year?: string | null
        }
        Update: {
          class_id?: string | null
          comment?: string | null
          created_at?: string
          id?: string
          kind?: string
          max_score?: number
          school_id?: string
          score?: number
          student_id?: string
          subject_id?: string
          teacher_id?: string | null
          term?: string
          year?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "grades_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grades_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grades_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grades_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grades_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grades_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      holidays: {
        Row: {
          created_at: string
          date: string
          id: string
          is_paid: boolean
          is_recurring: boolean
          name: string
          school_id: string
        }
        Insert: {
          created_at?: string
          date: string
          id?: string
          is_paid?: boolean
          is_recurring?: boolean
          name: string
          school_id?: string
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          is_paid?: boolean
          is_recurring?: boolean
          name?: string
          school_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "holidays_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_entries: {
        Row: {
          attachments: Json | null
          class_id: string
          content: string | null
          created_at: string
          homework: string | null
          homework_due_date: string | null
          id: string
          lesson_date: string
          notify_sent_at: string | null
          school_id: string
          subject_id: string
          teacher_id: string | null
          title: string
        }
        Insert: {
          attachments?: Json | null
          class_id: string
          content?: string | null
          created_at?: string
          homework?: string | null
          homework_due_date?: string | null
          id?: string
          lesson_date: string
          notify_sent_at?: string | null
          school_id?: string
          subject_id: string
          teacher_id?: string | null
          title: string
        }
        Update: {
          attachments?: Json | null
          class_id?: string
          content?: string | null
          created_at?: string
          homework?: string | null
          homework_due_date?: string | null
          id?: string
          lesson_date?: string
          notify_sent_at?: string | null
          school_id?: string
          subject_id?: string
          teacher_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_entries_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_entries_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_entries_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_entries_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_entries_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          method: string
          notes: string | null
          payment_date: string | null
          period_month: number
          period_year: number
          school_id: string
          status: string
          student_id: string
        }
        Insert: {
          amount?: number
          created_at?: string
          id?: string
          method?: string
          notes?: string | null
          payment_date?: string | null
          period_month: number
          period_year: number
          school_id?: string
          status?: string
          student_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          method?: string
          notes?: string | null
          payment_date?: string | null
          period_month?: number
          period_year?: number
          school_id?: string
          status?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meal_payments_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      mfa_recovery_codes: {
        Row: {
          code_hash: string
          created_at: string
          id: string
          used_at: string | null
          user_id: string
        }
        Insert: {
          code_hash: string
          created_at?: string
          id?: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          code_hash?: string
          created_at?: string
          id?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          link: string | null
          read_at: string | null
          title: string
          type: string
          user_id: string
        }
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          title: string
          type?: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      payment_installments: {
        Row: {
          amount: number
          created_at: string
          due_date: string
          id: string
          label: string | null
          paid_payment_id: string | null
          school_id: string
          status: string
          student_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          due_date: string
          id?: string
          label?: string | null
          paid_payment_id?: string | null
          school_id?: string
          status?: string
          student_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          due_date?: string
          id?: string
          label?: string | null
          paid_payment_id?: string | null
          school_id?: string
          status?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_installments_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_advances: {
        Row: {
          amount: number
          created_at: string
          id: string
          kind: string
          label: string | null
          monthly_installment: number
          notes: string | null
          remaining: number
          school_id: string
          start_month: number | null
          start_year: number | null
          status: string
          teacher_id: string
          updated_at: string
        }
        Insert: {
          amount?: number
          created_at?: string
          id?: string
          kind?: string
          label?: string | null
          monthly_installment?: number
          notes?: string | null
          remaining?: number
          school_id: string
          start_month?: number | null
          start_year?: number | null
          status?: string
          teacher_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          kind?: string
          label?: string | null
          monthly_installment?: number
          notes?: string | null
          remaining?: number
          school_id?: string
          start_month?: number | null
          start_year?: number | null
          status?: string
          teacher_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_advances_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_advances_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_advances_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_earning_items: {
        Row: {
          active: boolean
          amount: number
          base_amount: number | null
          category: string
          code: string
          contributable: boolean
          created_at: string
          id: string
          label: string
          quantity: string | null
          school_id: string
          sort_order: number
          taxable: boolean
          teacher_id: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          amount?: number
          base_amount?: number | null
          category?: string
          code: string
          contributable?: boolean
          created_at?: string
          id?: string
          label: string
          quantity?: string | null
          school_id: string
          sort_order?: number
          taxable?: boolean
          teacher_id: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          amount?: number
          base_amount?: number | null
          category?: string
          code?: string
          contributable?: boolean
          created_at?: string
          id?: string
          label?: string
          quantity?: string | null
          school_id?: string
          sort_order?: number
          taxable?: boolean
          teacher_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_earning_items_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_earning_items_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_earning_items_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_rules: {
        Row: {
          active: boolean
          base: string
          brackets: Json | null
          cadre_extra_rate: number
          cadre_only: boolean
          calc_type: string
          category: string
          ceiling: number | null
          code: string
          created_at: string
          effective_from: string
          effective_to: string | null
          exempt_amount: number
          fixed_amount: number
          fixed_base_amount: number
          floor: number | null
          id: string
          label: string
          rate: number
          school_id: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          active?: boolean
          base?: string
          brackets?: Json | null
          cadre_extra_rate?: number
          cadre_only?: boolean
          calc_type?: string
          category: string
          ceiling?: number | null
          code: string
          created_at?: string
          effective_from?: string
          effective_to?: string | null
          exempt_amount?: number
          fixed_amount?: number
          fixed_base_amount?: number
          floor?: number | null
          id?: string
          label: string
          rate?: number
          school_id: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          base?: string
          brackets?: Json | null
          cadre_extra_rate?: number
          cadre_only?: boolean
          calc_type?: string
          category?: string
          ceiling?: number | null
          code?: string
          created_at?: string
          effective_from?: string
          effective_to?: string | null
          exempt_amount?: number
          fixed_amount?: number
          fixed_base_amount?: number
          floor?: number | null
          id?: string
          label?: string
          rate?: number
          school_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_rules_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_settings: {
        Row: {
          accident_employer_pct: number
          cfce_employer_pct: number
          css_employer_pct: number
          formation_employer_pct: number
          holiday_bonus_pct: number
          ipm_employee_pct: number
          ipm_employer_pct: number
          ipres_cadre_employer_extra_pct: number
          ipres_cadre_extra_pct: number
          ipres_ceiling: number
          ipres_employee_pct: number
          ipres_employer_pct: number
          school_id: string
          updated_at: string
        }
        Insert: {
          accident_employer_pct?: number
          cfce_employer_pct?: number
          css_employer_pct?: number
          formation_employer_pct?: number
          holiday_bonus_pct?: number
          ipm_employee_pct?: number
          ipm_employer_pct?: number
          ipres_cadre_employer_extra_pct?: number
          ipres_cadre_extra_pct?: number
          ipres_ceiling?: number
          ipres_employee_pct?: number
          ipres_employer_pct?: number
          school_id?: string
          updated_at?: string
        }
        Update: {
          accident_employer_pct?: number
          cfce_employer_pct?: number
          css_employer_pct?: number
          formation_employer_pct?: number
          holiday_bonus_pct?: number
          ipm_employee_pct?: number
          ipm_employer_pct?: number
          ipres_cadre_employer_extra_pct?: number
          ipres_cadre_extra_pct?: number
          ipres_ceiling?: number
          ipres_employee_pct?: number
          ipres_employer_pct?: number
          school_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_settings_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: true
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      payslip_templates: {
        Row: {
          convention_label: string
          created_at: string
          footer_note: string | null
          header_note: string | null
          id: string
          legal_note: string
          net_label: string
          net_sub_note: string
          primary_color: string | null
          round_net: boolean
          school_id: string
          show_bases: boolean
          show_cumuls: boolean
          show_ident: boolean
          show_logo: boolean
          show_school_info: boolean
          show_signatures: boolean
          signature_left_label: string
          signature_right_label: string
          title: string
          updated_at: string
        }
        Insert: {
          convention_label?: string
          created_at?: string
          footer_note?: string | null
          header_note?: string | null
          id?: string
          legal_note?: string
          net_label?: string
          net_sub_note?: string
          primary_color?: string | null
          round_net?: boolean
          school_id: string
          show_bases?: boolean
          show_cumuls?: boolean
          show_ident?: boolean
          show_logo?: boolean
          show_school_info?: boolean
          show_signatures?: boolean
          signature_left_label?: string
          signature_right_label?: string
          title?: string
          updated_at?: string
        }
        Update: {
          convention_label?: string
          created_at?: string
          footer_note?: string | null
          header_note?: string | null
          id?: string
          legal_note?: string
          net_label?: string
          net_sub_note?: string
          primary_color?: string | null
          round_net?: boolean
          school_id?: string
          show_bases?: boolean
          show_cumuls?: boolean
          show_ident?: boolean
          show_logo?: boolean
          show_school_info?: boolean
          show_signatures?: boolean
          signature_left_label?: string
          signature_right_label?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payslip_templates_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: true
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      payslips: {
        Row: {
          absence_days: number
          absence_deduction: number
          advances_deduction: number
          allowances: number
          approval_requested_by: string | null
          approval_status: string
          approved_at: string | null
          approved_by: string | null
          base_salary: number
          bonuses: number
          contract_net_salary: number | null
          details: Json | null
          employee_contributions: number
          employer_charges: number
          generated_at: string
          generated_by: string | null
          gross: number
          holiday_bonus: number
          holiday_worked_days: number
          id: string
          income_tax: number
          ipm_employee: number
          ipres_employee: number
          loan_repayment: number
          net: number
          net_payable: number
          non_taxable_gross: number
          other_deductions: number
          overtime: number
          period_month: number
          period_year: number
          remuneration_type: string
          school_id: string
          status: string
          taxable_gross: number
          teacher_id: string
          total_cost: number
          total_deductions: number
          total_gains: number
          worked_days: number
          working_days: number
        }
        Insert: {
          absence_days?: number
          absence_deduction?: number
          advances_deduction?: number
          allowances?: number
          approval_requested_by?: string | null
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          base_salary?: number
          bonuses?: number
          contract_net_salary?: number | null
          details?: Json | null
          employee_contributions?: number
          employer_charges?: number
          generated_at?: string
          generated_by?: string | null
          gross?: number
          holiday_bonus?: number
          holiday_worked_days?: number
          id?: string
          income_tax?: number
          ipm_employee?: number
          ipres_employee?: number
          loan_repayment?: number
          net?: number
          net_payable?: number
          non_taxable_gross?: number
          other_deductions?: number
          overtime?: number
          period_month: number
          period_year: number
          remuneration_type?: string
          school_id?: string
          status?: string
          taxable_gross?: number
          teacher_id: string
          total_cost?: number
          total_deductions?: number
          total_gains?: number
          worked_days?: number
          working_days?: number
        }
        Update: {
          absence_days?: number
          absence_deduction?: number
          advances_deduction?: number
          allowances?: number
          approval_requested_by?: string | null
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          base_salary?: number
          bonuses?: number
          contract_net_salary?: number | null
          details?: Json | null
          employee_contributions?: number
          employer_charges?: number
          generated_at?: string
          generated_by?: string | null
          gross?: number
          holiday_bonus?: number
          holiday_worked_days?: number
          id?: string
          income_tax?: number
          ipm_employee?: number
          ipres_employee?: number
          loan_repayment?: number
          net?: number
          net_payable?: number
          non_taxable_gross?: number
          other_deductions?: number
          overtime?: number
          period_month?: number
          period_year?: number
          remuneration_type?: string
          school_id?: string
          status?: string
          taxable_gross?: number
          teacher_id?: string
          total_cost?: number
          total_deductions?: number
          total_gains?: number
          worked_days?: number
          working_days?: number
        }
        Relationships: [
          {
            foreignKeyName: "payslips_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payslips_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payslips_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      pdf_exports: {
        Row: {
          academic_year: string
          created_at: string
          file_name: string
          file_path: string
          file_size: number | null
          id: string
          school_id: string
          user_email: string | null
          user_id: string
        }
        Insert: {
          academic_year: string
          created_at?: string
          file_name: string
          file_path: string
          file_size?: number | null
          id?: string
          school_id?: string
          user_email?: string | null
          user_id: string
        }
        Update: {
          academic_year?: string
          created_at?: string
          file_name?: string
          file_path?: string
          file_size?: number | null
          id?: string
          school_id?: string
          user_email?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pdf_exports_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          email: string | null
          full_name: string
          id: string
          phone: string | null
          school_id: string | null
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id: string
          phone?: string | null
          school_id?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          phone?: string | null
          school_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      promotion_batches: {
        Row: {
          applied_by: string | null
          created_at: string
          from_year: string | null
          graduated_count: number
          id: string
          moved_count: number
          repeated_count: number
          reverted_at: string | null
          reverted_by: string | null
          school_id: string
          to_year: string | null
          updated_at: string
        }
        Insert: {
          applied_by?: string | null
          created_at?: string
          from_year?: string | null
          graduated_count?: number
          id?: string
          moved_count?: number
          repeated_count?: number
          reverted_at?: string | null
          reverted_by?: string | null
          school_id: string
          to_year?: string | null
          updated_at?: string
        }
        Update: {
          applied_by?: string | null
          created_at?: string
          from_year?: string | null
          graduated_count?: number
          id?: string
          moved_count?: number
          repeated_count?: number
          reverted_at?: string | null
          reverted_by?: string | null
          school_id?: string
          to_year?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "promotion_batches_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      promotion_moves: {
        Row: {
          action: string
          batch_id: string
          created_at: string
          from_class_id: string | null
          id: string
          prev_is_repeater: boolean | null
          prev_status: string | null
          school_id: string
          student_id: string
          to_class_id: string | null
        }
        Insert: {
          action: string
          batch_id: string
          created_at?: string
          from_class_id?: string | null
          id?: string
          prev_is_repeater?: boolean | null
          prev_status?: string | null
          school_id: string
          student_id: string
          to_class_id?: string | null
        }
        Update: {
          action?: string
          batch_id?: string
          created_at?: string
          from_class_id?: string | null
          id?: string
          prev_is_repeater?: boolean | null
          prev_status?: string | null
          school_id?: string
          student_id?: string
          to_class_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "promotion_moves_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "promotion_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promotion_moves_from_class_id_fkey"
            columns: ["from_class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promotion_moves_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promotion_moves_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "promotion_moves_to_class_id_fkey"
            columns: ["to_class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      rooms: {
        Row: {
          building: string | null
          capacity: number | null
          created_at: string
          floor: string | null
          id: string
          is_active: boolean
          name: string
          notes: string | null
          school_id: string
        }
        Insert: {
          building?: string | null
          capacity?: number | null
          created_at?: string
          floor?: string | null
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          school_id?: string
        }
        Update: {
          building?: string | null
          capacity?: number | null
          created_at?: string
          floor?: string | null
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          school_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rooms_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      school_calendar: {
        Row: {
          created_at: string
          end_date: string
          id: string
          label: string | null
          school_id: string
          start_date: string
          type: string
          year: string
        }
        Insert: {
          created_at?: string
          end_date: string
          id?: string
          label?: string | null
          school_id?: string
          start_date: string
          type: string
          year?: string
        }
        Update: {
          created_at?: string
          end_date?: string
          id?: string
          label?: string | null
          school_id?: string
          start_date?: string
          type?: string
          year?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_calendar_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      schools: {
        Row: {
          address: string | null
          code: string
          created_at: string
          email: string | null
          id: string
          internal_notes: string | null
          name: string
          phone: string | null
          plan: string | null
          subscription_ends_at: string | null
          subscription_status: string
          trial_ends_at: string | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          code: string
          created_at?: string
          email?: string | null
          id?: string
          internal_notes?: string | null
          name: string
          phone?: string | null
          plan?: string | null
          subscription_ends_at?: string | null
          subscription_status?: string
          trial_ends_at?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          code?: string
          created_at?: string
          email?: string | null
          id?: string
          internal_notes?: string | null
          name?: string
          phone?: string | null
          plan?: string | null
          subscription_ends_at?: string | null
          subscription_status?: string
          trial_ends_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      student_payments: {
        Row: {
          amount: number
          approval_status: string
          approved_at: string | null
          approved_by: string | null
          created_at: string
          created_by: string | null
          id: string
          method: string
          notes: string | null
          payment_date: string
          reference: string | null
          school_id: string
          student_id: string
        }
        Insert: {
          amount: number
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          method?: string
          notes?: string | null
          payment_date?: string
          reference?: string | null
          school_id?: string
          student_id: string
        }
        Update: {
          amount?: number
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          method?: string
          notes?: string | null
          payment_date?: string
          reference?: string | null
          school_id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_payments_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_payments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      students: {
        Row: {
          birth_date: string | null
          birth_place: string | null
          class_id: string | null
          created_at: string
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          enrolled_at: string | null
          father_name: string | null
          father_profession: string | null
          full_name: string
          gender: string | null
          id: string
          is_repeater: boolean
          matricule: string | null
          meal_plan_enabled: boolean
          mother_name: string | null
          mother_profession: string | null
          nationality: string | null
          parent_email: string | null
          parent_user_id: string | null
          phone_primary: string | null
          phone_secondary: string | null
          photo_url: string | null
          previous_school: string | null
          regime: string | null
          scholarship_pct: number
          school_id: string
          status: string
          tuition_fee: number
        }
        Insert: {
          birth_date?: string | null
          birth_place?: string | null
          class_id?: string | null
          created_at?: string
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          enrolled_at?: string | null
          father_name?: string | null
          father_profession?: string | null
          full_name: string
          gender?: string | null
          id?: string
          is_repeater?: boolean
          matricule?: string | null
          meal_plan_enabled?: boolean
          mother_name?: string | null
          mother_profession?: string | null
          nationality?: string | null
          parent_email?: string | null
          parent_user_id?: string | null
          phone_primary?: string | null
          phone_secondary?: string | null
          photo_url?: string | null
          previous_school?: string | null
          regime?: string | null
          scholarship_pct?: number
          school_id?: string
          status?: string
          tuition_fee?: number
        }
        Update: {
          birth_date?: string | null
          birth_place?: string | null
          class_id?: string | null
          created_at?: string
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          enrolled_at?: string | null
          father_name?: string | null
          father_profession?: string | null
          full_name?: string
          gender?: string | null
          id?: string
          is_repeater?: boolean
          matricule?: string | null
          meal_plan_enabled?: boolean
          mother_name?: string | null
          mother_profession?: string | null
          nationality?: string | null
          parent_email?: string | null
          parent_user_id?: string | null
          phone_primary?: string | null
          phone_secondary?: string | null
          photo_url?: string | null
          previous_school?: string | null
          regime?: string | null
          scholarship_pct?: number
          school_id?: string
          status?: string
          tuition_fee?: number
        }
        Relationships: [
          {
            foreignKeyName: "students_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "students_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      subject_level_coefficients: {
        Row: {
          coefficient: number
          created_at: string
          id: string
          level: string
          school_id: string
          subject_id: string
          updated_at: string
        }
        Insert: {
          coefficient?: number
          created_at?: string
          id?: string
          level: string
          school_id?: string
          subject_id: string
          updated_at?: string
        }
        Update: {
          coefficient?: number
          created_at?: string
          id?: string
          level?: string
          school_id?: string
          subject_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subject_level_coefficients_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subject_level_coefficients_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
        ]
      }
      subjects: {
        Row: {
          coefficient: number
          id: string
          name: string
          school_id: string
        }
        Insert: {
          coefficient?: number
          id?: string
          name: string
          school_id?: string
        }
        Update: {
          coefficient?: number
          id?: string
          name?: string
          school_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subjects_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          method: string
          notes: string | null
          paid_on: string
          period_month: number
          period_year: number
          school_id: string
          status: string
          updated_at: string
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          method?: string
          notes?: string | null
          paid_on?: string
          period_month: number
          period_year: number
          school_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          method?: string
          notes?: string | null
          paid_on?: string
          period_month?: number
          period_year?: number
          school_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_payments_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      teacher_attendance: {
        Row: {
          created_at: string
          date: string
          id: string
          justification_doc_url: string | null
          justified: boolean
          minutes_late: number | null
          reason: string | null
          recorded_by: string | null
          school_id: string
          status: string
          teacher_id: string
        }
        Insert: {
          created_at?: string
          date: string
          id?: string
          justification_doc_url?: string | null
          justified?: boolean
          minutes_late?: number | null
          reason?: string | null
          recorded_by?: string | null
          school_id?: string
          status: string
          teacher_id: string
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          justification_doc_url?: string | null
          justified?: boolean
          minutes_late?: number | null
          reason?: string | null
          recorded_by?: string | null
          school_id?: string
          status?: string
          teacher_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "teacher_attendance_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_attendance_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_attendance_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      teacher_class_subjects: {
        Row: {
          class_id: string
          created_at: string
          id: string
          school_id: string
          subject_id: string
          teacher_id: string
        }
        Insert: {
          class_id: string
          created_at?: string
          id?: string
          school_id?: string
          subject_id: string
          teacher_id: string
        }
        Update: {
          class_id?: string
          created_at?: string
          id?: string
          school_id?: string
          subject_id?: string
          teacher_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "teacher_class_subjects_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_class_subjects_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_class_subjects_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_class_subjects_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_class_subjects_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      teacher_classes: {
        Row: {
          class_id: string
          created_at: string
          id: string
          school_id: string
          teacher_id: string
        }
        Insert: {
          class_id: string
          created_at?: string
          id?: string
          school_id?: string
          teacher_id: string
        }
        Update: {
          class_id?: string
          created_at?: string
          id?: string
          school_id?: string
          teacher_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "teacher_classes_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_classes_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_classes_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_classes_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      teacher_payroll_profile: {
        Row: {
          allowances_default: number
          bonus_default: number
          contract_amount: number
          created_at: string
          id: string
          is_cadre: boolean
          overtime_default: number
          remuneration_type: string
          school_id: string
          teacher_id: string
          updated_at: string
        }
        Insert: {
          allowances_default?: number
          bonus_default?: number
          contract_amount?: number
          created_at?: string
          id?: string
          is_cadre?: boolean
          overtime_default?: number
          remuneration_type?: string
          school_id?: string
          teacher_id: string
          updated_at?: string
        }
        Update: {
          allowances_default?: number
          bonus_default?: number
          contract_amount?: number
          created_at?: string
          id?: string
          is_cadre?: boolean
          overtime_default?: number
          remuneration_type?: string
          school_id?: string
          teacher_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "teacher_payroll_profile_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_payroll_profile_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: true
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_payroll_profile_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: true
            referencedRelation: "teachers_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      teacher_payroll_rule_exclusions: {
        Row: {
          created_at: string
          id: string
          rule_code: string
          school_id: string
          teacher_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          rule_code: string
          school_id: string
          teacher_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          rule_code?: string
          school_id?: string
          teacher_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "teacher_payroll_rule_exclusions_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_payroll_rule_exclusions_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_payroll_rule_exclusions_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      teacher_salaries: {
        Row: {
          bonus: number
          created_at: string
          deductions: number
          gross_amount: number
          id: string
          net_amount: number
          notes: string | null
          paid_on: string | null
          period_month: number
          period_year: number
          school_id: string
          teacher_id: string
        }
        Insert: {
          bonus?: number
          created_at?: string
          deductions?: number
          gross_amount: number
          id?: string
          net_amount: number
          notes?: string | null
          paid_on?: string | null
          period_month: number
          period_year: number
          school_id?: string
          teacher_id: string
        }
        Update: {
          bonus?: number
          created_at?: string
          deductions?: number
          gross_amount?: number
          id?: string
          net_amount?: number
          notes?: string | null
          paid_on?: string | null
          period_month?: number
          period_year?: number
          school_id?: string
          teacher_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "teacher_salaries_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_salaries_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_salaries_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      teacher_subjects: {
        Row: {
          created_at: string
          id: string
          school_id: string
          subject_id: string
          teacher_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          school_id?: string
          subject_id: string
          teacher_id: string
        }
        Update: {
          created_at?: string
          id?: string
          school_id?: string
          subject_id?: string
          teacher_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "teacher_subjects_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_subjects_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_subjects_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teacher_subjects_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      teachers: {
        Row: {
          address: string | null
          birth_date: string | null
          birth_place: string | null
          category: string | null
          contract_end_date: string | null
          created_at: string
          dependents: number
          email: string | null
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          employment_status: string | null
          full_name: string
          gender: string | null
          highest_degree: string | null
          hire_date: string | null
          id: string
          id_number: string | null
          is_active: boolean
          marital_status: string | null
          matricule: string | null
          monthly_salary: number
          nationality: string | null
          payment_account: string | null
          phone: string | null
          photo_url: string | null
          school_id: string
          specialty: string | null
          subject: string | null
          user_id: string | null
          years_experience: number | null
        }
        Insert: {
          address?: string | null
          birth_date?: string | null
          birth_place?: string | null
          category?: string | null
          contract_end_date?: string | null
          created_at?: string
          dependents?: number
          email?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          employment_status?: string | null
          full_name: string
          gender?: string | null
          highest_degree?: string | null
          hire_date?: string | null
          id?: string
          id_number?: string | null
          is_active?: boolean
          marital_status?: string | null
          matricule?: string | null
          monthly_salary?: number
          nationality?: string | null
          payment_account?: string | null
          phone?: string | null
          photo_url?: string | null
          school_id?: string
          specialty?: string | null
          subject?: string | null
          user_id?: string | null
          years_experience?: number | null
        }
        Update: {
          address?: string | null
          birth_date?: string | null
          birth_place?: string | null
          category?: string | null
          contract_end_date?: string | null
          created_at?: string
          dependents?: number
          email?: string | null
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          employment_status?: string | null
          full_name?: string
          gender?: string | null
          highest_degree?: string | null
          hire_date?: string | null
          id?: string
          id_number?: string | null
          is_active?: boolean
          marital_status?: string | null
          matricule?: string | null
          monthly_salary?: number
          nationality?: string | null
          payment_account?: string | null
          phone?: string | null
          photo_url?: string | null
          school_id?: string
          specialty?: string | null
          subject?: string | null
          user_id?: string | null
          years_experience?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "teachers_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      timetable_slots: {
        Row: {
          class_id: string
          created_at: string
          day_of_week: number
          end_time: string
          id: string
          room: string | null
          school_id: string
          start_time: string
          subject_id: string
          teacher_id: string | null
        }
        Insert: {
          class_id: string
          created_at?: string
          day_of_week: number
          end_time: string
          id?: string
          room?: string | null
          school_id?: string
          start_time: string
          subject_id: string
          teacher_id?: string | null
        }
        Update: {
          class_id?: string
          created_at?: string
          day_of_week?: number
          end_time?: string
          id?: string
          room?: string | null
          school_id?: string
          start_time?: string
          subject_id?: string
          teacher_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "timetable_slots_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timetable_slots_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timetable_slots_subject_id_fkey"
            columns: ["subject_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timetable_slots_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "timetable_slots_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      whatsapp_messages: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          provider_sid: string | null
          purpose: string
          school_id: string | null
          status: string
          to_phone: string
        }
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          provider_sid?: string | null
          purpose: string
          school_id?: string | null
          status?: string
          to_phone: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          provider_sid?: string | null
          purpose?: string
          school_id?: string | null
          status?: string
          to_phone?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_messages_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      teachers_directory: {
        Row: {
          full_name: string | null
          id: string | null
          subject: string | null
        }
        Insert: {
          full_name?: string | null
          id?: string | null
          subject?: string | null
        }
        Update: {
          full_name?: string | null
          id?: string | null
          subject?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      admin_user_ids: { Args: never; Returns: string[] }
      approval_threshold: { Args: never; Returns: number }
      approve_payslip: {
        Args: { _id: string }
        Returns: {
          absence_days: number
          absence_deduction: number
          advances_deduction: number
          allowances: number
          approval_requested_by: string | null
          approval_status: string
          approved_at: string | null
          approved_by: string | null
          base_salary: number
          bonuses: number
          contract_net_salary: number | null
          details: Json | null
          employee_contributions: number
          employer_charges: number
          generated_at: string
          generated_by: string | null
          gross: number
          holiday_bonus: number
          holiday_worked_days: number
          id: string
          income_tax: number
          ipm_employee: number
          ipres_employee: number
          loan_repayment: number
          net: number
          net_payable: number
          non_taxable_gross: number
          other_deductions: number
          overtime: number
          period_month: number
          period_year: number
          remuneration_type: string
          school_id: string
          status: string
          taxable_gross: number
          teacher_id: string
          total_cost: number
          total_deductions: number
          total_gains: number
          worked_days: number
          working_days: number
        }
        SetofOptions: {
          from: "*"
          to: "payslips"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      approve_student_payment: {
        Args: { _id: string }
        Returns: {
          amount: number
          approval_status: string
          approved_at: string | null
          approved_by: string | null
          created_at: string
          created_by: string | null
          id: string
          method: string
          notes: string | null
          payment_date: string
          reference: string | null
          school_id: string
          student_id: string
        }
        SetofOptions: {
          from: "*"
          to: "student_payments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      auto_close_overdue_payments: {
        Args: never
        Returns: {
          updated_count: number
        }[]
      }
      clear_audit_logs: {
        Args: { _older_than?: string; _school_id?: string }
        Returns: number
      }
      current_school_id: { Args: never; Returns: string }
      current_school_is_active: { Args: never; Returns: boolean }
      delete_promotion_batch: { Args: { _batch_id: string }; Returns: number }
      has_any_admin: { Args: never; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_superadmin: { Args: never; Returns: boolean }
      my_subscription: {
        Args: never
        Returns: {
          school_id: string
          school_name: string
          status: string
          subscription_ends_at: string
          trial_ends_at: string
        }[]
      }
      notify_users: {
        Args: {
          _body: string
          _link: string
          _title: string
          _type: string
          _user_ids: string[]
        }
        Returns: undefined
      }
      promote_students: {
        Args: { _mappings: Json; _only_active?: boolean }
        Returns: {
          graduated_count: number
          moved_count: number
        }[]
      }
      promote_students_individual: {
        Args: { _from_year?: string; _moves: Json; _to_year?: string }
        Returns: {
          batch_id: string
          graduated_count: number
          moved_count: number
          repeated_count: number
        }[]
      }
      reject_payslip: {
        Args: { _id: string; _reason?: string }
        Returns: {
          absence_days: number
          absence_deduction: number
          advances_deduction: number
          allowances: number
          approval_requested_by: string | null
          approval_status: string
          approved_at: string | null
          approved_by: string | null
          base_salary: number
          bonuses: number
          contract_net_salary: number | null
          details: Json | null
          employee_contributions: number
          employer_charges: number
          generated_at: string
          generated_by: string | null
          gross: number
          holiday_bonus: number
          holiday_worked_days: number
          id: string
          income_tax: number
          ipm_employee: number
          ipres_employee: number
          loan_repayment: number
          net: number
          net_payable: number
          non_taxable_gross: number
          other_deductions: number
          overtime: number
          period_month: number
          period_year: number
          remuneration_type: string
          school_id: string
          status: string
          taxable_gross: number
          teacher_id: string
          total_cost: number
          total_deductions: number
          total_gains: number
          worked_days: number
          working_days: number
        }
        SetofOptions: {
          from: "*"
          to: "payslips"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reject_student_payment: {
        Args: { _id: string; _reason?: string }
        Returns: {
          amount: number
          approval_status: string
          approved_at: string | null
          approved_by: string | null
          created_at: string
          created_by: string | null
          id: string
          method: string
          notes: string | null
          payment_date: string
          reference: string | null
          school_id: string
          student_id: string
        }
        SetofOptions: {
          from: "*"
          to: "student_payments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      revert_promotion_batch: {
        Args: { _batch_id: string }
        Returns: {
          reverted_count: number
        }[]
      }
      revert_promotion_move: {
        Args: { _move_id: string }
        Returns: {
          reverted_count: number
        }[]
      }
      sa_delete_school: { Args: { _school_id: string }; Returns: undefined }
      sa_schools_overview: {
        Args: never
        Returns: {
          code: string
          created_at: string
          email: string
          id: string
          internal_notes: string
          name: string
          phone: string
          plan: string
          students_count: number
          subscription_ends_at: string
          subscription_status: string
          teachers_count: number
          trial_ends_at: string
          users_count: number
        }[]
      }
      sa_set_subscription: {
        Args: {
          _ends_at?: string
          _notes?: string
          _plan?: string
          _school_id: string
          _status: string
          _trial_days?: number
        }
        Returns: {
          address: string | null
          code: string
          created_at: string
          email: string | null
          id: string
          internal_notes: string | null
          name: string
          phone: string | null
          plan: string | null
          subscription_ends_at: string | null
          subscription_status: string
          trial_ends_at: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "schools"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      school_admin_ids: { Args: { _school_id: string }; Returns: string[] }
      teacher_can_access_grade: {
        Args: { _student_id: string; _subject_id: string; _user_id: string }
        Returns: boolean
      }
      teacher_can_access_student: {
        Args: { _student_id: string; _user_id: string }
        Returns: boolean
      }
      update_promotion_move: {
        Args: { _move_id: string; _to_class: string }
        Returns: {
          updated_count: number
        }[]
      }
    }
    Enums: {
      app_role: "admin" | "teacher" | "accountant" | "parent" | "superadmin"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "teacher", "accountant", "parent", "superadmin"],
    },
  },
} as const
