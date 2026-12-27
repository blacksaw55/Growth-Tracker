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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      body_measurements: {
        Row: {
          client_id: string
          client_updated_at: string | null
          conditions: string
          created_at: string
          deleted_at: string | null
          id: string
          measured_on: string
          measured_time: string | null
          notes: string
          position: number
          readings: NonNullable<Json>
          unit: string
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          client_updated_at?: string | null
          conditions?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          measured_on: string
          measured_time?: string | null
          notes?: string
          position?: number
          readings: NonNullable<Json>
          unit: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Update: {
          client_id?: string
          client_updated_at?: string | null
          conditions?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          measured_on?: string
          measured_time?: string | null
          notes?: string
          position?: number
          readings?: NonNullable<Json>
          unit?: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "body_measurements_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      challenge_goals: {
        Row: {
          area: string
          client_id: string
          client_updated_at: string | null
          completed_on: string | null
          created_at: string
          deleted_at: string | null
          description: string
          id: string
          is_dropped: boolean
          kind: string
          measure: string
          measure_ref: string
          notes: string
          original_target: NonNullable<Json>
          position: number
          priority: string
          progress: NonNullable<Json>
          start_date: string
          start_is_manual: boolean
          start_value: number | null
          target_history: NonNullable<Json>
          title: string
          unit: string
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          area: string
          client_id: string
          client_updated_at?: string | null
          completed_on?: string | null
          created_at?: string
          deleted_at?: string | null
          description?: string
          id?: string
          is_dropped?: boolean
          kind: string
          measure: string
          measure_ref?: string
          notes?: string
          original_target: NonNullable<Json>
          position?: number
          priority?: string
          progress?: NonNullable<Json>
          start_date: string
          start_is_manual?: boolean
          start_value?: number | null
          target_history?: NonNullable<Json>
          title: string
          unit?: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Update: {
          area?: string
          client_id?: string
          client_updated_at?: string | null
          completed_on?: string | null
          created_at?: string
          deleted_at?: string | null
          description?: string
          id?: string
          is_dropped?: boolean
          kind?: string
          measure?: string
          measure_ref?: string
          notes?: string
          original_target?: NonNullable<Json>
          position?: number
          priority?: string
          progress?: NonNullable<Json>
          start_date?: string
          start_is_manual?: boolean
          start_value?: number | null
          target_history?: NonNullable<Json>
          title?: string
          unit?: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "challenge_goals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      challenge_reviews: {
        Row: {
          answers: NonNullable<Json>
          challenge_day: number
          client_id: string
          client_updated_at: string | null
          created_at: string
          deleted_at: string | null
          id: string
          kind: string
          position: number
          reviewed_at: string | null
          snapshot: Json | null
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          challenge_day: number
          client_id: string
          client_updated_at?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          kind: string
          position?: number
          reviewed_at?: string | null
          snapshot?: Json | null
          updated_at?: string
          user_id?: string
          version?: number
        }
        Update: {
          answers?: NonNullable<Json>
          challenge_day?: number
          client_id?: string
          client_updated_at?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          kind?: string
          position?: number
          reviewed_at?: string | null
          snapshot?: Json | null
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "challenge_reviews_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_habits: {
        Row: {
          category: string
          completed_at: string | null
          created_at: string
          habit_date: string
          id: string
          is_completed: boolean
          scheduled_time: string | null
          sort_order: number
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          completed_at?: string | null
          created_at?: string
          habit_date?: string
          id?: string
          is_completed?: boolean
          scheduled_time?: string | null
          sort_order?: number
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          category?: string
          completed_at?: string | null
          created_at?: string
          habit_date?: string
          id?: string
          is_completed?: boolean
          scheduled_time?: string | null
          sort_order?: number
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_habits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      exercise_sets: {
        Row: {
          client_id: string
          created_at: string
          deleted_at: string | null
          duration_seconds: number | null
          exercise_client_id: string | null
          exercise_id: string
          id: string
          is_done: boolean
          position: number
          reps: number | null
          set_number: number
          updated_at: string
          user_id: string
          version: number
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          deleted_at?: string | null
          duration_seconds?: number | null
          exercise_client_id?: string | null
          exercise_id: string
          id?: string
          is_done?: boolean
          position?: number
          reps?: number | null
          set_number: number
          updated_at?: string
          user_id?: string
          version?: number
          weight_kg?: number | null
        }
        Update: {
          client_id?: string
          created_at?: string
          deleted_at?: string | null
          duration_seconds?: number | null
          exercise_client_id?: string | null
          exercise_id?: string
          id?: string
          is_done?: boolean
          position?: number
          reps?: number | null
          set_number?: number
          updated_at?: string
          user_id?: string
          version?: number
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "exercise_sets_exercise_fkey"
            columns: ["exercise_id", "user_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "exercise_sets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      exercises: {
        Row: {
          client_id: string
          created_at: string
          deleted_at: string | null
          distance_meters: number | null
          duration_seconds: number | null
          id: string
          is_completed: boolean
          kind: string
          muscle_group: string | null
          name: string
          notes: string | null
          position: number
          rep_max: number | null
          rep_min: number | null
          reps: number | null
          session_client_id: string | null
          sets: number | null
          sort_order: number
          target_duration_sec: number | null
          target_sets: number | null
          updated_at: string
          user_id: string
          version: number
          weight_kg: number | null
          workout_session_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          deleted_at?: string | null
          distance_meters?: number | null
          duration_seconds?: number | null
          id?: string
          is_completed?: boolean
          kind?: string
          muscle_group?: string | null
          name: string
          notes?: string | null
          position?: number
          rep_max?: number | null
          rep_min?: number | null
          reps?: number | null
          session_client_id?: string | null
          sets?: number | null
          sort_order?: number
          target_duration_sec?: number | null
          target_sets?: number | null
          updated_at?: string
          user_id?: string
          version?: number
          weight_kg?: number | null
          workout_session_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          deleted_at?: string | null
          distance_meters?: number | null
          duration_seconds?: number | null
          id?: string
          is_completed?: boolean
          kind?: string
          muscle_group?: string | null
          name?: string
          notes?: string | null
          position?: number
          rep_max?: number | null
          rep_min?: number | null
          reps?: number | null
          session_client_id?: string | null
          sets?: number | null
          sort_order?: number
          target_duration_sec?: number | null
          target_sets?: number | null
          updated_at?: string
          user_id?: string
          version?: number
          weight_kg?: number | null
          workout_session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exercises_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercises_workout_session_fkey"
            columns: ["workout_session_id", "user_id"]
            isOneToOne: false
            referencedRelation: "workout_sessions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      fitness_days: {
        Row: {
          client_id: string
          created_at: string
          day: string
          deleted_at: string | null
          id: string
          kind: string | null
          position: number
          recovery_done: boolean
          template_seed: string | null
          title: string | null
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          day: string
          deleted_at?: string | null
          id?: string
          kind?: string | null
          position?: number
          recovery_done?: boolean
          template_seed?: string | null
          title?: string | null
          updated_at?: string
          user_id?: string
          version?: number
        }
        Update: {
          client_id?: string
          created_at?: string
          day?: string
          deleted_at?: string | null
          id?: string
          kind?: string | null
          position?: number
          recovery_done?: boolean
          template_seed?: string | null
          title?: string | null
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "fitness_days_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      foods: {
        Row: {
          category: string
          client_id: string
          created_at: string
          deleted_at: string | null
          food_key: string
          food_state: string
          id: string
          kcal: number | null
          name: string
          note: string | null
          per_amount: number
          piece_label: string | null
          position: number
          protein_g: number | null
          unit: string
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          category?: string
          client_id: string
          created_at?: string
          deleted_at?: string | null
          food_key: string
          food_state?: string
          id?: string
          kcal?: number | null
          name: string
          note?: string | null
          per_amount: number
          piece_label?: string | null
          position?: number
          protein_g?: number | null
          unit: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Update: {
          category?: string
          client_id?: string
          created_at?: string
          deleted_at?: string | null
          food_key?: string
          food_state?: string
          id?: string
          kcal?: number | null
          name?: string
          note?: string | null
          per_amount?: number
          piece_label?: string | null
          position?: number
          protein_g?: number | null
          unit?: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "foods_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      goal_versions: {
        Row: {
          calorie_target: number | null
          challenge_length_days: number
          challenge_start_date: string
          client_id: string
          created_at: string
          deleted_at: string | null
          effective_from: string
          id: string
          position: number
          protein_target_g: number
          start_weight_kg: number
          target_weight_kg: number
          updated_at: string
          user_id: string
          version: number
          water_target_ml: number
          weekly_goal_minutes: number
          weekly_topic_goal: number
        }
        ComputedFields: never
        Insert: {
          calorie_target?: number | null
          challenge_length_days: number
          challenge_start_date: string
          client_id: string
          created_at?: string
          deleted_at?: string | null
          effective_from: string
          id?: string
          position?: number
          protein_target_g: number
          start_weight_kg: number
          target_weight_kg: number
          updated_at?: string
          user_id?: string
          version?: number
          water_target_ml: number
          weekly_goal_minutes: number
          weekly_topic_goal: number
        }
        Update: {
          calorie_target?: number | null
          challenge_length_days?: number
          challenge_start_date?: string
          client_id?: string
          created_at?: string
          deleted_at?: string | null
          effective_from?: string
          id?: string
          position?: number
          protein_target_g?: number
          start_weight_kg?: number
          target_weight_kg?: number
          updated_at?: string
          user_id?: string
          version?: number
          water_target_ml?: number
          weekly_goal_minutes?: number
          weekly_topic_goal?: number
        }
        Relationships: [
          {
            foreignKeyName: "goal_versions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      grocery_items: {
        Row: {
          adjusted_quantity: number | null
          client_id: string
          created_at: string
          deleted_at: string | null
          food_key: string
          id: string
          position: number
          purchased: boolean
          updated_at: string
          user_id: string
          version: number
          week_start: string
        }
        ComputedFields: never
        Insert: {
          adjusted_quantity?: number | null
          client_id: string
          created_at?: string
          deleted_at?: string | null
          food_key: string
          id?: string
          position?: number
          purchased?: boolean
          updated_at?: string
          user_id?: string
          version?: number
          week_start: string
        }
        Update: {
          adjusted_quantity?: number | null
          client_id?: string
          created_at?: string
          deleted_at?: string | null
          food_key?: string
          id?: string
          position?: number
          purchased?: boolean
          updated_at?: string
          user_id?: string
          version?: number
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "grocery_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      grocery_weeks: {
        Row: {
          adjustments: NonNullable<Json>
          created_at: string
          id: string
          purchased: string[]
          updated_at: string
          user_id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          adjustments?: NonNullable<Json>
          created_at?: string
          id?: string
          purchased?: string[]
          updated_at?: string
          user_id?: string
          week_start: string
        }
        Update: {
          adjustments?: NonNullable<Json>
          created_at?: string
          id?: string
          purchased?: string[]
          updated_at?: string
          user_id?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "grocery_weeks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_sessions: {
        Row: {
          actual_minutes: number | null
          client_id: string
          completed_at: string | null
          created_at: string
          deleted_at: string | null
          duration_seconds: number
          id: string
          notes: string | null
          planned_minutes: number | null
          position: number
          session_date: string
          source: string
          started_at: string | null
          status: string
          task: string | null
          topic_client_id: string | null
          topic_id: string | null
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          actual_minutes?: number | null
          client_id: string
          completed_at?: string | null
          created_at?: string
          deleted_at?: string | null
          duration_seconds?: number
          id?: string
          notes?: string | null
          planned_minutes?: number | null
          position?: number
          session_date?: string
          source?: string
          started_at?: string | null
          status?: string
          task?: string | null
          topic_client_id?: string | null
          topic_id?: string | null
          updated_at?: string
          user_id?: string
          version?: number
        }
        Update: {
          actual_minutes?: number | null
          client_id?: string
          completed_at?: string | null
          created_at?: string
          deleted_at?: string | null
          duration_seconds?: number
          id?: string
          notes?: string | null
          planned_minutes?: number | null
          position?: number
          session_date?: string
          source?: string
          started_at?: string | null
          status?: string
          task?: string | null
          topic_client_id?: string | null
          topic_id?: string | null
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "learning_sessions_topic_fkey"
            columns: ["topic_id", "user_id"]
            isOneToOne: false
            referencedRelation: "learning_topics"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "learning_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      learning_topics: {
        Row: {
          client_id: string
          client_updated_at: string | null
          completed_at: string | null
          created_at: string
          deferred_until: string | null
          deleted_at: string | null
          description: string | null
          estimated_minutes: number | null
          guide: Json | null
          id: string
          is_custom: boolean
          month_number: number
          notes: string
          position: number
          priority: string
          seed_key: string | null
          sort_order: number
          started_at: string | null
          status: string
          title: string
          track: string | null
          updated_at: string
          user_id: string
          version: number
          week_number: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          client_updated_at?: string | null
          completed_at?: string | null
          created_at?: string
          deferred_until?: string | null
          deleted_at?: string | null
          description?: string | null
          estimated_minutes?: number | null
          guide?: Json | null
          id?: string
          is_custom?: boolean
          month_number: number
          notes?: string
          position?: number
          priority?: string
          seed_key?: string | null
          sort_order?: number
          started_at?: string | null
          status?: string
          title: string
          track?: string | null
          updated_at?: string
          user_id?: string
          version?: number
          week_number?: number
        }
        Update: {
          client_id?: string
          client_updated_at?: string | null
          completed_at?: string | null
          created_at?: string
          deferred_until?: string | null
          deleted_at?: string | null
          description?: string | null
          estimated_minutes?: number | null
          guide?: Json | null
          id?: string
          is_custom?: boolean
          month_number?: number
          notes?: string
          position?: number
          priority?: string
          seed_key?: string | null
          sort_order?: number
          started_at?: string | null
          status?: string
          title?: string
          track?: string | null
          updated_at?: string
          user_id?: string
          version?: number
          week_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "learning_topics_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_food_logs: {
        Row: {
          client_id: string
          created_at: string
          deleted_at: string | null
          food_key: string
          food_name: string
          food_state: string
          id: string
          is_optional: boolean
          is_user_estimate: boolean
          item_id: string
          kcal: number | null
          log_date: string
          meal_id: string | null
          per_amount: number
          position: number
          protein_g: number | null
          quantity: number
          slot_key: string | null
          unit: string
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          deleted_at?: string | null
          food_key: string
          food_name: string
          food_state?: string
          id?: string
          is_optional?: boolean
          is_user_estimate?: boolean
          item_id?: string
          kcal?: number | null
          log_date: string
          meal_id?: string | null
          per_amount: number
          position?: number
          protein_g?: number | null
          quantity: number
          slot_key?: string | null
          unit: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Update: {
          client_id?: string
          created_at?: string
          deleted_at?: string | null
          food_key?: string
          food_name?: string
          food_state?: string
          id?: string
          is_optional?: boolean
          is_user_estimate?: boolean
          item_id?: string
          kcal?: number | null
          log_date?: string
          meal_id?: string | null
          per_amount?: number
          position?: number
          protein_g?: number | null
          quantity?: number
          slot_key?: string | null
          unit?: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "meal_food_logs_meal_fkey"
            columns: ["meal_id", "user_id"]
            isOneToOne: false
            referencedRelation: "meals"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "meal_food_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_slots: {
        Row: {
          applies_on: string
          client_id: string
          created_at: string
          deleted_at: string | null
          id: string
          is_optional: boolean
          is_pg: boolean
          label: string
          meal_time: string
          position: number
          slot_key: string
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          applies_on?: string
          client_id: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_optional?: boolean
          is_pg?: boolean
          label: string
          meal_time: string
          position?: number
          slot_key: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Update: {
          applies_on?: string
          client_id?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_optional?: boolean
          is_pg?: boolean
          label?: string
          meal_time?: string
          position?: number
          slot_key?: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "meal_slots_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_template_items: {
        Row: {
          client_id: string
          created_at: string
          deleted_at: string | null
          food_key: string
          id: string
          is_optional: boolean
          position: number
          quantity: number
          sort_order: number
          template_client_id: string | null
          template_id: string
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          deleted_at?: string | null
          food_key: string
          id?: string
          is_optional?: boolean
          position?: number
          quantity: number
          sort_order?: number
          template_client_id?: string | null
          template_id: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Update: {
          client_id?: string
          created_at?: string
          deleted_at?: string | null
          food_key?: string
          id?: string
          is_optional?: boolean
          position?: number
          quantity?: number
          sort_order?: number
          template_client_id?: string | null
          template_id?: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "meal_template_items_template_fkey"
            columns: ["template_id", "user_id"]
            isOneToOne: false
            referencedRelation: "meal_templates"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "meal_template_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_templates: {
        Row: {
          client_id: string
          created_at: string
          deleted_at: string | null
          id: string
          is_custom: boolean
          name: string
          position: number
          prep: string
          requires_eggs: boolean
          seed_key: string | null
          slot_key: string
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_custom?: boolean
          name: string
          position?: number
          prep?: string
          requires_eggs?: boolean
          seed_key?: string | null
          slot_key: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Update: {
          client_id?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_custom?: boolean
          name?: string
          position?: number
          prep?: string
          requires_eggs?: boolean
          seed_key?: string | null
          slot_key?: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "meal_templates_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      meals: {
        Row: {
          calories: number | null
          carbs_g: number | null
          client_id: string
          completed_at: string | null
          created_at: string
          deleted_at: string | null
          description: string
          fat_g: number | null
          has_log: boolean
          id: string
          is_completed: boolean
          is_optional: boolean
          is_pg: boolean
          is_planned: boolean
          items_edited: boolean
          label: string | null
          log_updated_at: string | null
          meal_date: string
          meal_type: string
          notes: string | null
          personal_note: string
          planned_items: NonNullable<Json>
          position: number
          prep: string | null
          protein_g: number | null
          scheduled_time: string | null
          status: string
          template_seed: string | null
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          calories?: number | null
          carbs_g?: number | null
          client_id: string
          completed_at?: string | null
          created_at?: string
          deleted_at?: string | null
          description?: string
          fat_g?: number | null
          has_log?: boolean
          id?: string
          is_completed?: boolean
          is_optional?: boolean
          is_pg?: boolean
          is_planned?: boolean
          items_edited?: boolean
          label?: string | null
          log_updated_at?: string | null
          meal_date?: string
          meal_type: string
          notes?: string | null
          personal_note?: string
          planned_items?: NonNullable<Json>
          position?: number
          prep?: string | null
          protein_g?: number | null
          scheduled_time?: string | null
          status?: string
          template_seed?: string | null
          updated_at?: string
          user_id?: string
          version?: number
        }
        Update: {
          calories?: number | null
          carbs_g?: number | null
          client_id?: string
          completed_at?: string | null
          created_at?: string
          deleted_at?: string | null
          description?: string
          fat_g?: number | null
          has_log?: boolean
          id?: string
          is_completed?: boolean
          is_optional?: boolean
          is_pg?: boolean
          is_planned?: boolean
          items_edited?: boolean
          label?: string | null
          log_updated_at?: string | null
          meal_date?: string
          meal_type?: string
          notes?: string | null
          personal_note?: string
          planned_items?: NonNullable<Json>
          position?: number
          prep?: string | null
          protein_g?: number | null
          scheduled_time?: string | null
          status?: string
          template_seed?: string | null
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "meals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      nutrition_day_notes: {
        Row: {
          availability: string
          client_id: string
          created_at: string
          deleted_at: string | null
          digestion: string
          id: string
          note_date: string
          position: number
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          availability?: string
          client_id: string
          created_at?: string
          deleted_at?: string | null
          digestion?: string
          id?: string
          note_date: string
          position?: number
          updated_at?: string
          user_id?: string
          version?: number
        }
        Update: {
          availability?: string
          client_id?: string
          created_at?: string
          deleted_at?: string | null
          digestion?: string
          id?: string
          note_date?: string
          position?: number
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "nutrition_day_notes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      nutrition_days: {
        Row: {
          client_id: string
          created_at: string
          day: string
          deleted_at: string | null
          id: string
          is_workout_day: boolean
          position: number
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          day: string
          deleted_at?: string | null
          id?: string
          is_workout_day: boolean
          position?: number
          updated_at?: string
          user_id?: string
          version?: number
        }
        Update: {
          client_id?: string
          created_at?: string
          day?: string
          deleted_at?: string | null
          id?: string
          is_workout_day?: boolean
          position?: number
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "nutrition_days_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pg_food_estimates: {
        Row: {
          client_id: string
          client_updated_at: string | null
          created_at: string
          deleted_at: string | null
          food_key: string
          id: string
          kcal: number | null
          position: number
          protein_g: number | null
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          client_updated_at?: string | null
          created_at?: string
          deleted_at?: string | null
          food_key: string
          id?: string
          kcal?: number | null
          position?: number
          protein_g?: number | null
          updated_at?: string
          user_id?: string
          version?: number
        }
        Update: {
          client_id?: string
          client_updated_at?: string | null
          created_at?: string
          deleted_at?: string | null
          food_key?: string
          id?: string
          kcal?: number | null
          position?: number
          protein_g?: number | null
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "pg_food_estimates_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          calorie_target: number | null
          challenge_length_days: number
          challenge_start_date: string | null
          created_at: string
          data_initialized_at: string | null
          data_source: string | null
          display_name: string | null
          eggs_enabled: boolean
          excluded_food_keys: string[]
          full_name: string | null
          grocery_include_optional: boolean
          height_cm: number | null
          id: string
          imported_at: string | null
          protein_target_g: number
          start_weight_kg: number | null
          target_weight_kg: number | null
          timezone: string
          updated_at: string
          version: number
          water_target_ml: number
          weekly_goal_minutes: number
          weekly_topic_goal: number
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          calorie_target?: number | null
          challenge_length_days?: number
          challenge_start_date?: string | null
          created_at?: string
          data_initialized_at?: string | null
          data_source?: string | null
          display_name?: string | null
          eggs_enabled?: boolean
          excluded_food_keys?: string[]
          full_name?: string | null
          grocery_include_optional?: boolean
          height_cm?: number | null
          id: string
          imported_at?: string | null
          protein_target_g?: number
          start_weight_kg?: number | null
          target_weight_kg?: number | null
          timezone?: string
          updated_at?: string
          version?: number
          water_target_ml?: number
          weekly_goal_minutes?: number
          weekly_topic_goal?: number
        }
        Update: {
          avatar_url?: string | null
          calorie_target?: number | null
          challenge_length_days?: number
          challenge_start_date?: string | null
          created_at?: string
          data_initialized_at?: string | null
          data_source?: string | null
          display_name?: string | null
          eggs_enabled?: boolean
          excluded_food_keys?: string[]
          full_name?: string | null
          grocery_include_optional?: boolean
          height_cm?: number | null
          id?: string
          imported_at?: string | null
          protein_target_g?: number
          start_weight_kg?: number | null
          target_weight_kg?: number | null
          timezone?: string
          updated_at?: string
          version?: number
          water_target_ml?: number
          weekly_goal_minutes?: number
          weekly_topic_goal?: number
        }
        Relationships: []
      }
      progress_photos: {
        Row: {
          byte_size: number
          caption: string
          client_id: string
          client_updated_at: string | null
          content_hash: string
          created_at: string
          deleted_at: string | null
          file_id: string
          height: number
          id: string
          is_uploaded: boolean
          measurement_id: string | null
          notes: string
          position: number
          taken_on: string
          updated_at: string
          user_id: string
          version: number
          view: string
          view_label: string
          width: number
        }
        ComputedFields: never
        Insert: {
          byte_size: number
          caption?: string
          client_id: string
          client_updated_at?: string | null
          content_hash?: string
          created_at?: string
          deleted_at?: string | null
          file_id: string
          height: number
          id?: string
          is_uploaded?: boolean
          measurement_id?: string | null
          notes?: string
          position?: number
          taken_on: string
          updated_at?: string
          user_id?: string
          version?: number
          view: string
          view_label?: string
          width: number
        }
        Update: {
          byte_size?: number
          caption?: string
          client_id?: string
          client_updated_at?: string | null
          content_hash?: string
          created_at?: string
          deleted_at?: string | null
          file_id?: string
          height?: number
          id?: string
          is_uploaded?: boolean
          measurement_id?: string | null
          notes?: string
          position?: number
          taken_on?: string
          updated_at?: string
          user_id?: string
          version?: number
          view?: string
          view_label?: string
          width?: number
        }
        Relationships: [
          {
            foreignKeyName: "progress_photos_measurement_fkey"
            columns: ["measurement_id", "user_id"]
            isOneToOne: false
            referencedRelation: "body_measurements"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "progress_photos_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      routine_checks: {
        Row: {
          client_id: string
          created_at: string
          deleted_at: string | null
          id: string
          item_key: string
          kind: string
          log_date: string
          position: number
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          item_key: string
          kind?: string
          log_date: string
          position?: number
          updated_at?: string
          user_id?: string
          version?: number
        }
        Update: {
          client_id?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          item_key?: string
          kind?: string
          log_date?: string
          position?: number
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "routine_checks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      study_day_plans: {
        Row: {
          client_id: string
          created_at: string
          deleted_at: string | null
          id: string
          items: NonNullable<Json>
          plan_date: string
          position: number
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          items: NonNullable<Json>
          plan_date: string
          position?: number
          updated_at?: string
          user_id?: string
          version?: number
        }
        Update: {
          client_id?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          items?: NonNullable<Json>
          plan_date?: string
          position?: number
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "study_day_plans_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      study_schedule_versions: {
        Row: {
          client_id: string
          created_at: string
          deleted_at: string | null
          id: string
          position: number
          slots: NonNullable<Json>
          until_date: string
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          position?: number
          slots: NonNullable<Json>
          until_date: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Update: {
          client_id?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          position?: number
          slots?: NonNullable<Json>
          until_date?: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "study_schedule_versions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      study_skipped_days: {
        Row: {
          client_id: string
          created_at: string
          deleted_at: string | null
          id: string
          position: number
          skipped_on: string
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          position?: number
          skipped_on: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Update: {
          client_id?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          position?: number
          skipped_on?: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "study_skipped_days_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      study_slots: {
        Row: {
          client_id: string
          created_at: string
          deleted_at: string | null
          end_time: string
          id: string
          kind: string
          label: string
          position: number
          start_time: string
          updated_at: string
          user_id: string
          version: number
          weekday: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          deleted_at?: string | null
          end_time: string
          id?: string
          kind?: string
          label: string
          position?: number
          start_time: string
          updated_at?: string
          user_id?: string
          version?: number
          weekday: number
        }
        Update: {
          client_id?: string
          created_at?: string
          deleted_at?: string | null
          end_time?: string
          id?: string
          kind?: string
          label?: string
          position?: number
          start_time?: string
          updated_at?: string
          user_id?: string
          version?: number
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "study_slots_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      study_timer: {
        Row: {
          client_id: string
          created_at: string
          deleted_at: string | null
          id: string
          position: number
          state: NonNullable<Json>
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          position?: number
          state: NonNullable<Json>
          updated_at?: string
          user_id?: string
          version?: number
        }
        Update: {
          client_id?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          position?: number
          state?: NonNullable<Json>
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "study_timer_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      template_exercises: {
        Row: {
          client_id: string
          created_at: string
          deleted_at: string | null
          id: string
          kind: string
          name: string
          notes: string
          position: number
          rep_max: number | null
          rep_min: number | null
          sets: number
          sort_order: number
          target_duration_sec: number | null
          template_client_id: string | null
          template_id: string
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          kind?: string
          name: string
          notes?: string
          position?: number
          rep_max?: number | null
          rep_min?: number | null
          sets?: number
          sort_order?: number
          target_duration_sec?: number | null
          template_client_id?: string | null
          template_id: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Update: {
          client_id?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          kind?: string
          name?: string
          notes?: string
          position?: number
          rep_max?: number | null
          rep_min?: number | null
          sets?: number
          sort_order?: number
          target_duration_sec?: number | null
          template_client_id?: string | null
          template_id?: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "template_exercises_template_fkey"
            columns: ["template_id", "user_id"]
            isOneToOne: false
            referencedRelation: "workout_templates"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "template_exercises_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      water_entries: {
        Row: {
          client_id: string
          created_at: string
          deleted_at: string | null
          id: string
          log_date: string
          logged_at: string
          ml: number
          position: number
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          log_date: string
          logged_at?: string
          ml: number
          position?: number
          updated_at?: string
          user_id?: string
          version?: number
        }
        Update: {
          client_id?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          log_date?: string
          logged_at?: string
          ml?: number
          position?: number
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "water_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      weekly_meal_plan: {
        Row: {
          client_id: string
          created_at: string
          deleted_at: string | null
          id: string
          position: number
          slot_key: string
          template_client_id: string | null
          template_id: string | null
          updated_at: string
          user_id: string
          version: number
          weekday: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          position?: number
          slot_key: string
          template_client_id?: string | null
          template_id?: string | null
          updated_at?: string
          user_id?: string
          version?: number
          weekday: number
        }
        Update: {
          client_id?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          position?: number
          slot_key?: string
          template_client_id?: string | null
          template_id?: string | null
          updated_at?: string
          user_id?: string
          version?: number
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "weekly_meal_plan_template_fkey"
            columns: ["template_id", "user_id"]
            isOneToOne: false
            referencedRelation: "meal_templates"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "weekly_meal_plan_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      weekly_reflections: {
        Row: {
          answers: NonNullable<Json>
          client_id: string
          client_updated_at: string | null
          created_at: string
          deleted_at: string | null
          id: string
          position: number
          ratings: NonNullable<Json>
          updated_at: string
          user_id: string
          version: number
          week_start: string
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          client_id: string
          client_updated_at?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          position?: number
          ratings?: NonNullable<Json>
          updated_at?: string
          user_id?: string
          version?: number
          week_start: string
        }
        Update: {
          answers?: NonNullable<Json>
          client_id?: string
          client_updated_at?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          position?: number
          ratings?: NonNullable<Json>
          updated_at?: string
          user_id?: string
          version?: number
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "weekly_reflections_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      weight_history: {
        Row: {
          body_fat_pct: number | null
          client_id: string
          client_updated_at: string | null
          created_at: string
          deleted_at: string | null
          id: string
          measured_on: string
          notes: string | null
          position: number
          updated_at: string
          user_id: string
          version: number
          weight_kg: number
        }
        ComputedFields: never
        Insert: {
          body_fat_pct?: number | null
          client_id: string
          client_updated_at?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          measured_on?: string
          notes?: string | null
          position?: number
          updated_at?: string
          user_id?: string
          version?: number
          weight_kg: number
        }
        Update: {
          body_fat_pct?: number | null
          client_id?: string
          client_updated_at?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          measured_on?: string
          notes?: string | null
          position?: number
          updated_at?: string
          user_id?: string
          version?: number
          weight_kg?: number
        }
        Relationships: [
          {
            foreignKeyName: "weight_history_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_schedule: {
        Row: {
          client_id: string
          created_at: string
          deleted_at: string | null
          id: string
          kind: string
          position: number
          template_client_id: string | null
          template_id: string | null
          title: string
          updated_at: string
          user_id: string
          version: number
          weekday: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          kind: string
          position?: number
          template_client_id?: string | null
          template_id?: string | null
          title: string
          updated_at?: string
          user_id?: string
          version?: number
          weekday: number
        }
        Update: {
          client_id?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          kind?: string
          position?: number
          template_client_id?: string | null
          template_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          version?: number
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "workout_schedule_template_fkey"
            columns: ["template_id", "user_id"]
            isOneToOne: false
            referencedRelation: "workout_templates"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "workout_schedule_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_sessions: {
        Row: {
          active_ms: number
          active_seconds: number
          client_id: string
          client_updated_at: string | null
          created_at: string
          deleted_at: string | null
          duration_minutes: number | null
          ended_at: string | null
          id: string
          is_quick: boolean
          notes: string | null
          perceived_effort: number | null
          position: number
          running_since: string | null
          session_date: string
          started_at: string | null
          status: string
          template_client_id: string | null
          template_id: string | null
          title: string
          updated_at: string
          user_id: string
          version: number
          workout_type: string
        }
        ComputedFields: never
        Insert: {
          active_ms?: number
          active_seconds?: number
          client_id: string
          client_updated_at?: string | null
          created_at?: string
          deleted_at?: string | null
          duration_minutes?: number | null
          ended_at?: string | null
          id?: string
          is_quick?: boolean
          notes?: string | null
          perceived_effort?: number | null
          position?: number
          running_since?: string | null
          session_date?: string
          started_at?: string | null
          status?: string
          template_client_id?: string | null
          template_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          version?: number
          workout_type?: string
        }
        Update: {
          active_ms?: number
          active_seconds?: number
          client_id?: string
          client_updated_at?: string | null
          created_at?: string
          deleted_at?: string | null
          duration_minutes?: number | null
          ended_at?: string | null
          id?: string
          is_quick?: boolean
          notes?: string | null
          perceived_effort?: number | null
          position?: number
          running_since?: string | null
          session_date?: string
          started_at?: string | null
          status?: string
          template_client_id?: string | null
          template_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
          version?: number
          workout_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_sessions_template_fkey"
            columns: ["template_id", "user_id"]
            isOneToOne: false
            referencedRelation: "workout_templates"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "workout_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_templates: {
        Row: {
          client_id: string
          client_updated_at: string | null
          created_at: string
          deleted_at: string | null
          focus: string
          id: string
          name: string
          position: number
          seed_key: string | null
          sort_order: number
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          client_updated_at?: string | null
          created_at?: string
          deleted_at?: string | null
          focus?: string
          id?: string
          name: string
          position?: number
          seed_key?: string | null
          sort_order?: number
          updated_at?: string
          user_id?: string
          version?: number
        }
        Update: {
          client_id?: string
          client_updated_at?: string | null
          created_at?: string
          deleted_at?: string | null
          focus?: string
          id?: string
          name?: string
          position?: number
          seed_key?: string | null
          sort_order?: number
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "workout_templates_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      sync_pull: {
        Args: { p_since?: string; p_tables?: string[] }
        Returns: Json
      }
      sync_push: { Args: { p_changes: Json }; Returns: Json }
      sync_tables: { Args: Record<PropertyKey, never>; Returns: string[] }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
