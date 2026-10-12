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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      assignments: {
        Row: {
          created_at: string
          done: boolean
          due_date: string | null
          est_mins: number
          id: string
          subject: string
          title: string
          user_id: string
        }
        Insert: {
          created_at?: string
          done?: boolean
          due_date?: string | null
          est_mins?: number
          id?: string
          subject?: string
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          done?: boolean
          due_date?: string | null
          est_mins?: number
          id?: string
          subject?: string
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      canvas_boards: {
        Row: {
          category: string
          created_at: string
          id: string
          name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          category?: string
          created_at?: string
          id?: string
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      canvas_items: {
        Row: {
          board_id: string
          color: string
          created_at: string
          height: number
          hint: string
          id: string
          image_path: string | null
          is_flashcard: boolean
          kind: string
          rotation: number
          text_content: string
          updated_at: string
          user_id: string
          width: number
          x: number
          y: number
          z_index: number
        }
        Insert: {
          board_id: string
          color?: string
          created_at?: string
          height?: number
          hint?: string
          id?: string
          image_path?: string | null
          is_flashcard?: boolean
          kind?: string
          rotation?: number
          text_content?: string
          updated_at?: string
          user_id: string
          width?: number
          x?: number
          y?: number
          z_index?: number
        }
        Update: {
          board_id?: string
          color?: string
          created_at?: string
          height?: number
          hint?: string
          id?: string
          image_path?: string | null
          is_flashcard?: boolean
          kind?: string
          rotation?: number
          text_content?: string
          updated_at?: string
          user_id?: string
          width?: number
          x?: number
          y?: number
          z_index?: number
        }
        Relationships: [
          {
            foreignKeyName: "canvas_items_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "canvas_boards"
            referencedColumns: ["id"]
          },
        ]
      }
      exams: {
        Row: {
          chapters: Json
          created_at: string
          duration_mins: number
          exam_date: string
          exam_time: string
          id: string
          name: string
          subject: string
          user_id: string
        }
        Insert: {
          chapters?: Json
          created_at?: string
          duration_mins?: number
          exam_date: string
          exam_time?: string
          id?: string
          name: string
          subject?: string
          user_id: string
        }
        Update: {
          chapters?: Json
          created_at?: string
          duration_mins?: number
          exam_date?: string
          exam_time?: string
          id?: string
          name?: string
          subject?: string
          user_id?: string
        }
        Relationships: []
      }
      extension_pairings: {
        Row: {
          access_token: string
          code: string
          created_at: string
          email: string | null
          expires_at: string
          refresh_token: string
          user_id: string
        }
        Insert: {
          access_token: string
          code: string
          created_at?: string
          email?: string | null
          expires_at: string
          refresh_token: string
          user_id: string
        }
        Update: {
          access_token?: string
          code?: string
          created_at?: string
          email?: string | null
          expires_at?: string
          refresh_token?: string
          user_id?: string
        }
        Relationships: []
      }
      habit_logs: {
        Row: {
          created_at: string
          day: string
          done: boolean
          habit_id: string
          id: string
          note: string
          user_id: string
          value: number
        }
        Insert: {
          created_at?: string
          day: string
          done?: boolean
          habit_id: string
          id?: string
          note?: string
          user_id: string
          value?: number
        }
        Update: {
          created_at?: string
          day?: string
          done?: boolean
          habit_id?: string
          id?: string
          note?: string
          user_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "habit_logs_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
        ]
      }
      habits: {
        Row: {
          archived: boolean
          break_mode: string
          category: string
          color: string
          created_at: string
          days: Json
          description: string
          end_date: string | null
          frequency: string
          goal: string
          icon: string
          id: string
          mode: string
          name: string
          reminder_time: string
          sort_order: number
          start_date: string | null
          target: number
          tracking_type: string
          unit: string
          updated_at: string
          user_id: string
        }
        Insert: {
          archived?: boolean
          break_mode?: string
          category?: string
          color?: string
          created_at?: string
          days?: Json
          description?: string
          end_date?: string | null
          frequency?: string
          goal?: string
          icon?: string
          id?: string
          mode?: string
          name: string
          reminder_time?: string
          sort_order?: number
          start_date?: string | null
          target?: number
          tracking_type?: string
          unit?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          archived?: boolean
          break_mode?: string
          category?: string
          color?: string
          created_at?: string
          days?: Json
          description?: string
          end_date?: string | null
          frequency?: string
          goal?: string
          icon?: string
          id?: string
          mode?: string
          name?: string
          reminder_time?: string
          sort_order?: number
          start_date?: string | null
          target?: number
          tracking_type?: string
          unit?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          chapter_confidence: Json
          comp_year: string
          created_at: string
          email: string | null
          goal: string
          id: string
          name: string
          onboarded: boolean
          planner_prefs: Json
          quick_note: string
          stream: string
          subject_types: Json
          subjects: Json
          theme: string
          timer_state: Json
          tracked_exams: Json
          updated_at: string
          username: string | null
        }
        Insert: {
          chapter_confidence?: Json
          comp_year?: string
          created_at?: string
          email?: string | null
          goal?: string
          id: string
          name?: string
          onboarded?: boolean
          planner_prefs?: Json
          quick_note?: string
          stream?: string
          subject_types?: Json
          subjects?: Json
          theme?: string
          timer_state?: Json
          tracked_exams?: Json
          updated_at?: string
          username?: string | null
        }
        Update: {
          chapter_confidence?: Json
          comp_year?: string
          created_at?: string
          email?: string | null
          goal?: string
          id?: string
          name?: string
          onboarded?: boolean
          planner_prefs?: Json
          quick_note?: string
          stream?: string
          subject_types?: Json
          subjects?: Json
          theme?: string
          timer_state?: Json
          tracked_exams?: Json
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      schedule_items: {
        Row: {
          chapter: string
          created_at: string
          day: string
          done: boolean
          duration_mins: number
          id: string
          notes: string
          start_time: string
          subject: string
          user_id: string
        }
        Insert: {
          chapter?: string
          created_at?: string
          day: string
          done?: boolean
          duration_mins?: number
          id?: string
          notes?: string
          start_time?: string
          subject?: string
          user_id: string
        }
        Update: {
          chapter?: string
          created_at?: string
          day?: string
          done?: boolean
          duration_mins?: number
          id?: string
          notes?: string
          start_time?: string
          subject?: string
          user_id?: string
        }
        Relationships: []
      }
      study_sessions: {
        Row: {
          created_at: string
          day: string
          ended_at: string | null
          id: string
          mode: string
          seconds: number
          started_at: string | null
          subject: string
          user_id: string
        }
        Insert: {
          created_at?: string
          day?: string
          ended_at?: string | null
          id?: string
          mode?: string
          seconds?: number
          started_at?: string | null
          subject?: string
          user_id: string
        }
        Update: {
          created_at?: string
          day?: string
          ended_at?: string | null
          id?: string
          mode?: string
          seconds?: number
          started_at?: string | null
          subject?: string
          user_id?: string
        }
        Relationships: []
      }
      todos: {
        Row: {
          created_at: string
          done: boolean
          id: string
          text: string
          user_id: string
        }
        Insert: {
          created_at?: string
          done?: boolean
          id?: string
          text: string
          user_id: string
        }
        Update: {
          created_at?: string
          done?: boolean
          id?: string
          text?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      app_role: "admin" | "student"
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
      app_role: ["admin", "student"],
    },
  },
} as const
