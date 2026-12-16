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
      admin_audit_log: {
        Row: {
          action: string
          actor: string | null
          actor_name: string | null
          created_at: string
          detail: Json
          id: string
          target_id: string | null
          target_type: string | null
        }
        Insert: {
          action: string
          actor?: string | null
          actor_name?: string | null
          created_at?: string
          detail?: Json
          id?: string
          target_id?: string | null
          target_type?: string | null
        }
        Update: {
          action?: string
          actor?: string | null
          actor_name?: string | null
          created_at?: string
          detail?: Json
          id?: string
          target_id?: string | null
          target_type?: string | null
        }
        Relationships: []
      }
      ai_briefs: {
        Row: {
          brief: string
          created_at: string
          date: string
          household_id: string
        }
        Insert: {
          brief: string
          created_at?: string
          date: string
          household_id: string
        }
        Update: {
          brief?: string
          created_at?: string
          date?: string
          household_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_briefs_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_config: {
        Row: {
          anthropic_api_key: string | null
          enabled: boolean
          household_id: string
          updated_at: string
        }
        Insert: {
          anthropic_api_key?: string | null
          enabled?: boolean
          household_id: string
          updated_at?: string
        }
        Update: {
          anthropic_api_key?: string | null
          enabled?: boolean
          household_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_config_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: true
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_skipper_batches: {
        Row: {
          child_id: string
          created_at: string
          date: string
          household_id: string
          lines: Json
        }
        Insert: {
          child_id: string
          created_at?: string
          date: string
          household_id: string
          lines?: Json
        }
        Update: {
          child_id?: string
          created_at?: string
          date?: string
          household_id?: string
          lines?: Json
        }
        Relationships: []
      }
      bin_items: {
        Row: {
          child_id: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          early_on_fix: boolean
          emoji: string | null
          ends_at: string
          household_id: string
          id: string
          name: string
          reason: string | null
          returned_at: string | null
          returned_how: string | null
          started_at: string
          updated_at: string
        }
        Insert: {
          child_id: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          early_on_fix?: boolean
          emoji?: string | null
          ends_at: string
          household_id: string
          id?: string
          name: string
          reason?: string | null
          returned_at?: string | null
          returned_how?: string | null
          started_at?: string
          updated_at?: string
        }
        Update: {
          child_id?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          early_on_fix?: boolean
          emoji?: string | null
          ends_at?: string
          household_id?: string
          id?: string
          name?: string
          reason?: string | null
          returned_at?: string | null
          returned_how?: string | null
          started_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bin_items_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bin_items_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      build_supplies: {
        Row: {
          build_id: string
          created_at: string
          id: string
          item: string
          optional: boolean
          quantity: number
          sort_order: number
          unit_cost: number
          updated_at: string
          url: string | null
          vendor: string
        }
        Insert: {
          build_id: string
          created_at?: string
          id?: string
          item: string
          optional?: boolean
          quantity?: number
          sort_order?: number
          unit_cost?: number
          updated_at?: string
          url?: string | null
          vendor?: string
        }
        Update: {
          build_id?: string
          created_at?: string
          id?: string
          item?: string
          optional?: boolean
          quantity?: number
          sort_order?: number
          unit_cost?: number
          updated_at?: string
          url?: string | null
          vendor?: string
        }
        Relationships: [
          {
            foreignKeyName: "build_supplies_build_id_fkey"
            columns: ["build_id"]
            isOneToOne: false
            referencedRelation: "builds"
            referencedColumns: ["id"]
          },
        ]
      }
      builds: {
        Row: {
          created_at: string
          founder_price: number
          id: string
          is_default: boolean
          name: string
          screen_size: string | null
          sort_order: number
          standard_price: number
          tablet_model: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          founder_price?: number
          id?: string
          is_default?: boolean
          name: string
          screen_size?: string | null
          sort_order?: number
          standard_price?: number
          tablet_model?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          founder_price?: number
          id?: string
          is_default?: boolean
          name?: string
          screen_size?: string | null
          sort_order?: number
          standard_price?: number
          tablet_model?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      calendar_account_secrets: {
        Row: {
          access_token: string | null
          account_id: string
          refresh_token: string | null
          scope: string | null
          token_expiry: string | null
          updated_at: string
        }
        Insert: {
          access_token?: string | null
          account_id: string
          refresh_token?: string | null
          scope?: string | null
          token_expiry?: string | null
          updated_at?: string
        }
        Update: {
          access_token?: string | null
          account_id?: string
          refresh_token?: string | null
          scope?: string | null
          token_expiry?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_account_secrets_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "calendar_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_accounts: {
        Row: {
          connected_by: string | null
          created_at: string
          email: string
          health: string
          household_id: string
          id: string
          last_error: string | null
          provider: string
          updated_at: string
        }
        Insert: {
          connected_by?: string | null
          created_at?: string
          email: string
          health?: string
          household_id: string
          id?: string
          last_error?: string | null
          provider?: string
          updated_at?: string
        }
        Update: {
          connected_by?: string | null
          created_at?: string
          email?: string
          health?: string
          household_id?: string
          id?: string
          last_error?: string | null
          provider?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_accounts_connected_by_fkey"
            columns: ["connected_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_accounts_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_secrets: {
        Row: {
          content_hash: string | null
          etag: string | null
          fail_count: number
          full_synced_at: string | null
          last_modified: string | null
          lease_until: string | null
          next_attempt_at: string | null
          source_id: string
          sync_token: string | null
          updated_at: string
          url: string | null
        }
        Insert: {
          content_hash?: string | null
          etag?: string | null
          fail_count?: number
          full_synced_at?: string | null
          last_modified?: string | null
          lease_until?: string | null
          next_attempt_at?: string | null
          source_id: string
          sync_token?: string | null
          updated_at?: string
          url?: string | null
        }
        Update: {
          content_hash?: string | null
          etag?: string | null
          fail_count?: number
          full_synced_at?: string | null
          last_modified?: string | null
          lease_until?: string | null
          next_attempt_at?: string | null
          source_id?: string
          sync_token?: string | null
          updated_at?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "calendar_secrets_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: true
            referencedRelation: "calendar_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_sources: {
        Row: {
          account_id: string | null
          busy_only: boolean
          color: string | null
          created_at: string
          created_by: string | null
          default_assignee_ids: string[]
          deleted_at: string | null
          event_count: number
          external_id: string | null
          health: string
          household_id: string
          id: string
          kind: string
          last_error: string | null
          last_synced_at: string | null
          name: string
          read_only: boolean
          show_on_wall: boolean
          sort_order: number
          updated_at: string
        }
        Insert: {
          account_id?: string | null
          busy_only?: boolean
          color?: string | null
          created_at?: string
          created_by?: string | null
          default_assignee_ids?: string[]
          deleted_at?: string | null
          event_count?: number
          external_id?: string | null
          health?: string
          household_id: string
          id?: string
          kind: string
          last_error?: string | null
          last_synced_at?: string | null
          name: string
          read_only?: boolean
          show_on_wall?: boolean
          sort_order?: number
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          busy_only?: boolean
          color?: string | null
          created_at?: string
          created_by?: string | null
          default_assignee_ids?: string[]
          deleted_at?: string | null
          event_count?: number
          external_id?: string | null
          health?: string
          household_id?: string
          id?: string
          kind?: string
          last_error?: string | null
          last_synced_at?: string | null
          name?: string
          read_only?: boolean
          show_on_wall?: boolean
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_sources_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "calendar_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_sources_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_sources_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      calm_tools: {
        Row: {
          child_id: string | null
          config: Json
          created_at: string
          deleted_at: string | null
          enabled: boolean
          household_id: string
          id: string
          sort_order: number
          tool_type: Database["public"]["Enums"]["calm_tool_type"]
          updated_at: string
        }
        Insert: {
          child_id?: string | null
          config?: Json
          created_at?: string
          deleted_at?: string | null
          enabled?: boolean
          household_id: string
          id?: string
          sort_order?: number
          tool_type: Database["public"]["Enums"]["calm_tool_type"]
          updated_at?: string
        }
        Update: {
          child_id?: string | null
          config?: Json
          created_at?: string
          deleted_at?: string | null
          enabled?: boolean
          household_id?: string
          id?: string
          sort_order?: number
          tool_type?: Database["public"]["Enums"]["calm_tool_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "calm_tools_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calm_tools_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      check_ins: {
        Row: {
          child_id: string
          created_at: string
          deleted_at: string | null
          feeling: string
          id: string
          note: string | null
          updated_at: string
        }
        Insert: {
          child_id: string
          created_at?: string
          deleted_at?: string | null
          feeling: string
          id?: string
          note?: string | null
          updated_at?: string
        }
        Update: {
          child_id?: string
          created_at?: string
          deleted_at?: string | null
          feeling?: string
          id?: string
          note?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "check_ins_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
        ]
      }
      children: {
        Row: {
          ai_profile: Json | null
          avatar: string | null
          birthday: string | null
          color: string | null
          created_at: string
          deleted_at: string | null
          household_id: string
          id: string
          name: string
          photo_url: string | null
          settings: Json
          sort_order: number
          updated_at: string
        }
        Insert: {
          ai_profile?: Json | null
          avatar?: string | null
          birthday?: string | null
          color?: string | null
          created_at?: string
          deleted_at?: string | null
          household_id: string
          id?: string
          name: string
          photo_url?: string | null
          settings?: Json
          sort_order?: number
          updated_at?: string
        }
        Update: {
          ai_profile?: Json | null
          avatar?: string | null
          birthday?: string | null
          color?: string | null
          created_at?: string
          deleted_at?: string | null
          household_id?: string
          id?: string
          name?: string
          photo_url?: string | null
          settings?: Json
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "children_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      chore_completions: {
        Row: {
          chore_id: string
          claim_key: string
          client_op_id: string | null
          created_at: string
          day: string
          deleted_at: string | null
          household_id: string
          id: string
          member_id: string
          points: number
          updated_at: string
        }
        Insert: {
          chore_id: string
          claim_key: string
          client_op_id?: string | null
          created_at?: string
          day: string
          deleted_at?: string | null
          household_id: string
          id?: string
          member_id: string
          points?: number
          updated_at?: string
        }
        Update: {
          chore_id?: string
          claim_key?: string
          client_op_id?: string | null
          created_at?: string
          day?: string
          deleted_at?: string | null
          household_id?: string
          id?: string
          member_id?: string
          points?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chore_completions_chore_id_fkey"
            columns: ["chore_id"]
            isOneToOne: false
            referencedRelation: "chores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chore_completions_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      chores: {
        Row: {
          active: boolean
          assign_mode: string
          assignee_ids: string[]
          child_id: string | null
          created_at: string
          days_of_week: number[] | null
          deleted_at: string | null
          due_date: string | null
          household_id: string
          icon: string | null
          id: string
          points: number
          requires_approval: boolean
          rotation_member_ids: Json | null
          sort_order: number
          title: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          assign_mode?: string
          assignee_ids?: string[]
          child_id?: string | null
          created_at?: string
          days_of_week?: number[] | null
          deleted_at?: string | null
          due_date?: string | null
          household_id: string
          icon?: string | null
          id?: string
          points?: number
          requires_approval?: boolean
          rotation_member_ids?: Json | null
          sort_order?: number
          title: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          assign_mode?: string
          assignee_ids?: string[]
          child_id?: string | null
          created_at?: string
          days_of_week?: number[] | null
          deleted_at?: string | null
          due_date?: string | null
          household_id?: string
          icon?: string | null
          id?: string
          points?: number
          requires_approval?: boolean
          rotation_member_ids?: Json | null
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chores_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chores_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      consequences: {
        Row: {
          back: number
          child_id: string
          created_at: string
          day: string
          household_id: string
          id: string
          kind: string
          label: string
          ref_id: string | null
          rung: number | null
          slip_id: string | null
          stars: number
          undone_at: string | null
        }
        Insert: {
          back?: number
          child_id: string
          created_at?: string
          day: string
          household_id: string
          id?: string
          kind: string
          label: string
          ref_id?: string | null
          rung?: number | null
          slip_id?: string | null
          stars?: number
          undone_at?: string | null
        }
        Update: {
          back?: number
          child_id?: string
          created_at?: string
          day?: string
          household_id?: string
          id?: string
          kind?: string
          label?: string
          ref_id?: string | null
          rung?: number | null
          slip_id?: string | null
          stars?: number
          undone_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "consequences_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consequences_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consequences_slip_id_fkey"
            columns: ["slip_id"]
            isOneToOne: false
            referencedRelation: "slips"
            referencedColumns: ["id"]
          },
        ]
      }
      corners: {
        Row: {
          child_id: string
          created_at: string
          deleted_at: string | null
          duration_minutes: number
          ended_at: string | null
          feeling: string | null
          household_id: string
          id: string
          outcome: string | null
          plan: Json | null
          reason: string | null
          regulation_seconds: number | null
          report: string | null
          started_at: string
          status: string
          updated_at: string
        }
        Insert: {
          child_id: string
          created_at?: string
          deleted_at?: string | null
          duration_minutes?: number
          ended_at?: string | null
          feeling?: string | null
          household_id: string
          id?: string
          outcome?: string | null
          plan?: Json | null
          reason?: string | null
          regulation_seconds?: number | null
          report?: string | null
          started_at?: string
          status?: string
          updated_at?: string
        }
        Update: {
          child_id?: string
          created_at?: string
          deleted_at?: string | null
          duration_minutes?: number
          ended_at?: string | null
          feeling?: string | null
          household_id?: string
          id?: string
          outcome?: string | null
          plan?: Json | null
          reason?: string | null
          regulation_seconds?: number | null
          report?: string | null
          started_at?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "corners_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "corners_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          build_id: string | null
          created_at: string
          email: string | null
          founder_number: number | null
          household_id: string | null
          id: string
          install_date: string | null
          install_fee: number | null
          name: string
          notes: string | null
          phone: string | null
          status: Database["public"]["Enums"]["customer_status"]
          updated_at: string
        }
        Insert: {
          build_id?: string | null
          created_at?: string
          email?: string | null
          founder_number?: number | null
          household_id?: string | null
          id?: string
          install_date?: string | null
          install_fee?: number | null
          name: string
          notes?: string | null
          phone?: string | null
          status?: Database["public"]["Enums"]["customer_status"]
          updated_at?: string
        }
        Update: {
          build_id?: string | null
          created_at?: string
          email?: string | null
          founder_number?: number | null
          household_id?: string | null
          id?: string
          install_date?: string | null
          install_fee?: number | null
          name?: string
          notes?: string | null
          phone?: string | null
          status?: Database["public"]["Enums"]["customer_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customers_build_id_fkey"
            columns: ["build_id"]
            isOneToOne: false
            referencedRelation: "builds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      day_colors: {
        Row: {
          child_id: string
          color: string
          created_at: string
          day: string
          household_id: string
          set_by: string | null
          stars: number
          updated_at: string
        }
        Insert: {
          child_id: string
          color: string
          created_at?: string
          day: string
          household_id: string
          set_by?: string | null
          stars?: number
          updated_at?: string
        }
        Update: {
          child_id?: string
          color?: string
          created_at?: string
          day?: string
          household_id?: string
          set_by?: string | null
          stars?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "day_colors_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "day_colors_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      day_grades: {
        Row: {
          behavior: number | null
          child_id: string
          clean: number
          created_at: string
          day: string
          doing: number | null
          done: number
          due: number
          final: boolean
          fixed: number
          household_id: string
          level: string | null
          line: number
          parts: number
          pct: number
          slips: number
          stars: number
          updated_at: string
        }
        Insert: {
          behavior?: number | null
          child_id: string
          clean?: number
          created_at?: string
          day: string
          doing?: number | null
          done?: number
          due?: number
          final?: boolean
          fixed?: number
          household_id: string
          level?: string | null
          line?: number
          parts?: number
          pct: number
          slips?: number
          stars?: number
          updated_at?: string
        }
        Update: {
          behavior?: number | null
          child_id?: string
          clean?: number
          created_at?: string
          day?: string
          doing?: number | null
          done?: number
          due?: number
          final?: boolean
          fixed?: number
          household_id?: string
          level?: string | null
          line?: number
          parts?: number
          pct?: number
          slips?: number
          stars?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "day_grades_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "day_grades_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      device_pairings: {
        Row: {
          app_version: string | null
          child_id: string | null
          clock_suspect: boolean
          code: string
          color: string | null
          created_at: string
          device_label: string | null
          device_secret: string | null
          household_id: string
          icon: string | null
          id: string
          kind: string
          last_synced_at: string | null
          paired_at: string | null
          paired_by: string | null
          paused: boolean
          pending_command: string | null
          settings_json: Json
          status: Database["public"]["Enums"]["pairing_status"]
          status_note: string | null
          updated_at: string
        }
        Insert: {
          app_version?: string | null
          child_id?: string | null
          clock_suspect?: boolean
          code: string
          color?: string | null
          created_at?: string
          device_label?: string | null
          device_secret?: string | null
          household_id: string
          icon?: string | null
          id?: string
          kind?: string
          last_synced_at?: string | null
          paired_at?: string | null
          paired_by?: string | null
          paused?: boolean
          pending_command?: string | null
          settings_json?: Json
          status?: Database["public"]["Enums"]["pairing_status"]
          status_note?: string | null
          updated_at?: string
        }
        Update: {
          app_version?: string | null
          child_id?: string | null
          clock_suspect?: boolean
          code?: string
          color?: string | null
          created_at?: string
          device_label?: string | null
          device_secret?: string | null
          household_id?: string
          icon?: string | null
          id?: string
          kind?: string
          last_synced_at?: string | null
          paired_at?: string | null
          paired_by?: string | null
          paused?: boolean
          pending_command?: string | null
          settings_json?: Json
          status?: Database["public"]["Enums"]["pairing_status"]
          status_note?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "device_pairings_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "device_pairings_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          all_day: boolean
          assignee_ids: string[]
          child_id: string | null
          color: string | null
          created_at: string
          deleted_at: string | null
          emoji: string | null
          ends_at: string | null
          exdates: string[]
          ext_hash: string | null
          external_uid: string | null
          household_id: string
          id: string
          is_countdown: boolean
          is_private: boolean
          location: string | null
          notes: string | null
          origin: string
          person_label: string | null
          push_state: string | null
          read_only: boolean
          recurrence_date: string | null
          recurrence_parent_id: string | null
          recurrence_rule: string | null
          remote_etag: string | null
          responsible_label: string | null
          rrule: string | null
          series_until: string | null
          source_id: string | null
          starts_at: string
          title: string
          tzid: string | null
          updated_at: string
        }
        Insert: {
          all_day?: boolean
          assignee_ids?: string[]
          child_id?: string | null
          color?: string | null
          created_at?: string
          deleted_at?: string | null
          emoji?: string | null
          ends_at?: string | null
          exdates?: string[]
          ext_hash?: string | null
          external_uid?: string | null
          household_id: string
          id?: string
          is_countdown?: boolean
          is_private?: boolean
          location?: string | null
          notes?: string | null
          origin?: string
          person_label?: string | null
          push_state?: string | null
          read_only?: boolean
          recurrence_date?: string | null
          recurrence_parent_id?: string | null
          recurrence_rule?: string | null
          remote_etag?: string | null
          responsible_label?: string | null
          rrule?: string | null
          series_until?: string | null
          source_id?: string | null
          starts_at: string
          title: string
          tzid?: string | null
          updated_at?: string
        }
        Update: {
          all_day?: boolean
          assignee_ids?: string[]
          child_id?: string | null
          color?: string | null
          created_at?: string
          deleted_at?: string | null
          emoji?: string | null
          ends_at?: string | null
          exdates?: string[]
          ext_hash?: string | null
          external_uid?: string | null
          household_id?: string
          id?: string
          is_countdown?: boolean
          is_private?: boolean
          location?: string | null
          notes?: string | null
          origin?: string
          person_label?: string | null
          push_state?: string | null
          read_only?: boolean
          recurrence_date?: string | null
          recurrence_parent_id?: string | null
          recurrence_rule?: string | null
          remote_etag?: string | null
          responsible_label?: string | null
          rrule?: string | null
          series_until?: string | null
          source_id?: string | null
          starts_at?: string
          title?: string
          tzid?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_recurrence_parent_id_fkey"
            columns: ["recurrence_parent_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "calendar_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      founder_program: {
        Row: {
          cap: number
          enrollment_state: string
          id: boolean
          rate: number
          updated_at: string
        }
        Insert: {
          cap?: number
          enrollment_state?: string
          id?: boolean
          rate?: number
          updated_at?: string
        }
        Update: {
          cap?: number
          enrollment_state?: string
          id?: boolean
          rate?: number
          updated_at?: string
        }
        Relationships: []
      }
      founder_signups: {
        Row: {
          address: string | null
          campaign: Json
          city: string | null
          created_at: string
          customer_id: string | null
          email: string
          email_verified: boolean
          family_info: Json
          founder_number: number | null
          heard_from: string | null
          household_id: string | null
          id: string
          intended_build_id: string | null
          logistics: Json
          name: string
          notes: string | null
          phone: string | null
          quote: Json
          state: string | null
          status: Database["public"]["Enums"]["founder_signup_status"]
          updated_at: string
          wants_plus: boolean
        }
        Insert: {
          address?: string | null
          campaign?: Json
          city?: string | null
          created_at?: string
          customer_id?: string | null
          email: string
          email_verified?: boolean
          family_info?: Json
          founder_number?: number | null
          heard_from?: string | null
          household_id?: string | null
          id?: string
          intended_build_id?: string | null
          logistics?: Json
          name: string
          notes?: string | null
          phone?: string | null
          quote?: Json
          state?: string | null
          status?: Database["public"]["Enums"]["founder_signup_status"]
          updated_at?: string
          wants_plus?: boolean
        }
        Update: {
          address?: string | null
          campaign?: Json
          city?: string | null
          created_at?: string
          customer_id?: string | null
          email?: string
          email_verified?: boolean
          family_info?: Json
          founder_number?: number | null
          heard_from?: string | null
          household_id?: string | null
          id?: string
          intended_build_id?: string | null
          logistics?: Json
          name?: string
          notes?: string | null
          phone?: string | null
          quote?: Json
          state?: string | null
          status?: Database["public"]["Enums"]["founder_signup_status"]
          updated_at?: string
          wants_plus?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "founder_signups_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "founder_signups_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "founder_signups_intended_build_id_fkey"
            columns: ["intended_build_id"]
            isOneToOne: false
            referencedRelation: "builds"
            referencedColumns: ["id"]
          },
        ]
      }
      groundings: {
        Row: {
          child_id: string
          created_at: string
          deleted_at: string | null
          earned_back_min: number
          ends_at: string | null
          ends_on: string | null
          household_id: string
          id: string
          note: string | null
          pause_fun: boolean
          pause_rewards: boolean
          pause_screen_time: boolean
          privileges_lost: Json | null
          reason: string | null
          started_on: string
          status: string
          updated_at: string
        }
        Insert: {
          child_id: string
          created_at?: string
          deleted_at?: string | null
          earned_back_min?: number
          ends_at?: string | null
          ends_on?: string | null
          household_id: string
          id?: string
          note?: string | null
          pause_fun?: boolean
          pause_rewards?: boolean
          pause_screen_time?: boolean
          privileges_lost?: Json | null
          reason?: string | null
          started_on?: string
          status?: string
          updated_at?: string
        }
        Update: {
          child_id?: string
          created_at?: string
          deleted_at?: string | null
          earned_back_min?: number
          ends_at?: string | null
          ends_on?: string | null
          household_id?: string
          id?: string
          note?: string | null
          pause_fun?: boolean
          pause_rewards?: boolean
          pause_screen_time?: boolean
          privileges_lost?: Json | null
          reason?: string | null
          started_on?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "groundings_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "groundings_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      house_rules: {
        Row: {
          created_at: string
          deleted_at: string | null
          detail: string | null
          emoji: string | null
          household_id: string
          id: string
          kind: string
          level: number | null
          sort_order: number
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          detail?: string | null
          emoji?: string | null
          household_id: string
          id?: string
          kind?: string
          level?: number | null
          sort_order?: number
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          detail?: string | null
          emoji?: string | null
          household_id?: string
          id?: string
          kind?: string
          level?: number | null
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "house_rules_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      household_members: {
        Row: {
          created_at: string
          household_id: string
          profile_id: string
          role: string
        }
        Insert: {
          created_at?: string
          household_id: string
          profile_id: string
          role?: string
        }
        Update: {
          created_at?: string
          household_id?: string
          profile_id?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "household_members_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "household_members_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      households: {
        Row: {
          created_at: string
          id: string
          name: string
          owner_id: string
          parent_pin_hash: string | null
          plus_active: boolean
          settings: Json
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          owner_id: string
          parent_pin_hash?: string | null
          plus_active?: boolean
          settings?: Json
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
          parent_pin_hash?: string | null
          plus_active?: boolean
          settings?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "households_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory: {
        Row: {
          created_at: string
          id: string
          on_hand_qty: number
          part_name: string
          reorder_threshold: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          on_hand_qty?: number
          part_name: string
          reorder_threshold?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          on_hand_qty?: number
          part_name?: string
          reorder_threshold?: number
          updated_at?: string
        }
        Relationships: []
      }
      kiosk_deletions: {
        Row: {
          deleted_at: string
          entity: string
          entity_id: string
          household_id: string
          id: string
        }
        Insert: {
          deleted_at?: string
          entity: string
          entity_id: string
          household_id: string
          id?: string
        }
        Update: {
          deleted_at?: string
          entity?: string
          entity_id?: string
          household_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "kiosk_deletions_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      learn_assignments: {
        Row: {
          child_id: string
          completed_at: string | null
          created_at: string
          created_by: string | null
          deleted_at: string | null
          household_id: string
          id: string
          lesson_id: string
          note: string | null
          status: string
          updated_at: string
        }
        Insert: {
          child_id: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          household_id: string
          id?: string
          lesson_id: string
          note?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          child_id?: string
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          household_id?: string
          id?: string
          lesson_id?: string
          note?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "learn_assignments_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learn_assignments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learn_assignments_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      learn_ledger: {
        Row: {
          amount: number
          at: string
          child_id: string
          client_op_id: string
          created_at: string
          data: Json | null
          household_id: string
          id: string
          item: string | null
          look: Json | null
          reason: string | null
          type: string
        }
        Insert: {
          amount?: number
          at: string
          child_id: string
          client_op_id: string
          created_at?: string
          data?: Json | null
          household_id: string
          id?: string
          item?: string | null
          look?: Json | null
          reason?: string | null
          type: string
        }
        Update: {
          amount?: number
          at?: string
          child_id?: string
          client_op_id?: string
          created_at?: string
          data?: Json | null
          household_id?: string
          id?: string
          item?: string | null
          look?: Json | null
          reason?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "learn_ledger_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learn_ledger_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      learn_profiles: {
        Row: {
          child_id: string
          created_at: string
          daily_goal: number
          daily_limit: number
          earn_stars: boolean
          grade: string
          household_id: string
          subjects: string[]
          updated_at: string
        }
        Insert: {
          child_id: string
          created_at?: string
          daily_goal?: number
          daily_limit?: number
          earn_stars?: boolean
          grade?: string
          household_id: string
          subjects?: string[]
          updated_at?: string
        }
        Update: {
          child_id?: string
          created_at?: string
          daily_goal?: number
          daily_limit?: number
          earn_stars?: boolean
          grade?: string
          household_id?: string
          subjects?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "learn_profiles_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: true
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learn_profiles_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      learn_results: {
        Row: {
          child_id: string
          client_op_id: string
          completed_at: string
          correct: number
          created_at: string
          duration_sec: number
          household_id: string
          id: string
          kind: string | null
          lesson_id: string
          shells: number
          skills: Json | null
          stars: number
          sticker: string | null
          subject: string
          total: number
        }
        Insert: {
          child_id: string
          client_op_id: string
          completed_at: string
          correct?: number
          created_at?: string
          duration_sec?: number
          household_id: string
          id?: string
          kind?: string | null
          lesson_id: string
          shells?: number
          skills?: Json | null
          stars: number
          sticker?: string | null
          subject: string
          total?: number
        }
        Update: {
          child_id?: string
          client_op_id?: string
          completed_at?: string
          correct?: number
          created_at?: string
          duration_sec?: number
          household_id?: string
          id?: string
          kind?: string | null
          lesson_id?: string
          shells?: number
          skills?: Json | null
          stars?: number
          sticker?: string | null
          subject?: string
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "learn_results_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "learn_results_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      list_items: {
        Row: {
          added_by_label: string | null
          category: string | null
          checked: boolean
          created_at: string
          deleted_at: string | null
          household_id: string
          id: string
          list_id: string | null
          list_kind: string
          name: string
          quantity: string | null
          sort_order: number
          updated_at: string
        }
        Insert: {
          added_by_label?: string | null
          category?: string | null
          checked?: boolean
          created_at?: string
          deleted_at?: string | null
          household_id: string
          id?: string
          list_id?: string | null
          list_kind?: string
          name: string
          quantity?: string | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          added_by_label?: string | null
          category?: string | null
          checked?: boolean
          created_at?: string
          deleted_at?: string | null
          household_id?: string
          id?: string
          list_id?: string | null
          list_kind?: string
          name?: string
          quantity?: string | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "list_items_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "list_items_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id"]
          },
        ]
      }
      lists: {
        Row: {
          color: string | null
          created_at: string
          deleted_at: string | null
          household_id: string
          icon: string | null
          id: string
          kind: string
          name: string
          show_on_wall: boolean
          sort_order: number
          updated_at: string
        }
        Insert: {
          color?: string | null
          created_at?: string
          deleted_at?: string | null
          household_id: string
          icon?: string | null
          id?: string
          kind?: string
          name: string
          show_on_wall?: boolean
          sort_order?: number
          updated_at?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          deleted_at?: string | null
          household_id?: string
          icon?: string | null
          id?: string
          kind?: string
          name?: string
          show_on_wall?: boolean
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lists_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      meals: {
        Row: {
          cook_ids: string[]
          created_at: string
          date: string
          deleted_at: string | null
          emoji: string | null
          household_id: string
          id: string
          meal_type: string
          notes: string | null
          recipe_id: string | null
          sort_order: number
          title: string
          updated_at: string
        }
        Insert: {
          cook_ids?: string[]
          created_at?: string
          date: string
          deleted_at?: string | null
          emoji?: string | null
          household_id: string
          id?: string
          meal_type?: string
          notes?: string | null
          recipe_id?: string | null
          sort_order?: number
          title: string
          updated_at?: string
        }
        Update: {
          cook_ids?: string[]
          created_at?: string
          date?: string
          deleted_at?: string | null
          emoji?: string | null
          household_id?: string
          id?: string
          meal_type?: string
          notes?: string | null
          recipe_id?: string | null
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "meals_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meals_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      medication_logs: {
        Row: {
          child_id: string
          client_op_id: string | null
          confirmed_by: string | null
          created_at: string
          dose_date: string
          dose_time: string | null
          household_id: string
          id: string
          medication_id: string
          status: string
          taken_at: string
        }
        Insert: {
          child_id: string
          client_op_id?: string | null
          confirmed_by?: string | null
          created_at?: string
          dose_date: string
          dose_time?: string | null
          household_id: string
          id?: string
          medication_id: string
          status?: string
          taken_at?: string
        }
        Update: {
          child_id?: string
          client_op_id?: string | null
          confirmed_by?: string | null
          created_at?: string
          dose_date?: string
          dose_time?: string | null
          household_id?: string
          id?: string
          medication_id?: string
          status?: string
          taken_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "medication_logs_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "medication_logs_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "medication_logs_medication_id_fkey"
            columns: ["medication_id"]
            isOneToOne: false
            referencedRelation: "medications"
            referencedColumns: ["id"]
          },
        ]
      }
      medications: {
        Row: {
          active: boolean
          child_id: string
          created_at: string
          days_of_week: number[] | null
          deleted_at: string | null
          dose: string | null
          helps_note: string | null
          household_id: string
          icon: string | null
          id: string
          name: string
          parent_administered: boolean
          schedule_times: string[]
          sort_order: number
          updated_at: string
          with_food: boolean
        }
        Insert: {
          active?: boolean
          child_id: string
          created_at?: string
          days_of_week?: number[] | null
          deleted_at?: string | null
          dose?: string | null
          helps_note?: string | null
          household_id: string
          icon?: string | null
          id?: string
          name: string
          parent_administered?: boolean
          schedule_times?: string[]
          sort_order?: number
          updated_at?: string
          with_food?: boolean
        }
        Update: {
          active?: boolean
          child_id?: string
          created_at?: string
          days_of_week?: number[] | null
          deleted_at?: string | null
          dose?: string | null
          helps_note?: string | null
          household_id?: string
          icon?: string | null
          id?: string
          name?: string
          parent_administered?: boolean
          schedule_times?: string[]
          sort_order?: number
          updated_at?: string
          with_food?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "medications_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "medications_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_dispatch_log: {
        Row: {
          created_at: string
          dose_key: string
          entity_id: string
          household_id: string
          id: string
          kind: string
        }
        Insert: {
          created_at?: string
          dose_key: string
          entity_id: string
          household_id: string
          id?: string
          kind: string
        }
        Update: {
          created_at?: string
          dose_key?: string
          entity_id?: string
          household_id?: string
          id?: string
          kind?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_dispatch_log_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          parent_id: string
          prefs: Json
          updated_at: string
        }
        Insert: {
          parent_id: string
          prefs?: Json
          updated_at?: string
        }
        Update: {
          parent_id?: string
          prefs?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_preferences_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          category: string
          child_id: string | null
          created_at: string
          detail_level: string
          household_id: string
          id: string
          parent_id: string
          ref: string | null
          route: string | null
          status: string
          tier: number
          title: string
        }
        Insert: {
          body: string
          category: string
          child_id?: string | null
          created_at?: string
          detail_level?: string
          household_id: string
          id?: string
          parent_id: string
          ref?: string | null
          route?: string | null
          status?: string
          tier?: number
          title: string
        }
        Update: {
          body?: string
          category?: string
          child_id?: string | null
          created_at?: string
          detail_level?: string
          household_id?: string
          id?: string
          parent_id?: string
          ref?: string | null
          route?: string | null
          status?: string
          tier?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pairing_requests: {
        Row: {
          child_id: string | null
          claimed_at: string | null
          code: string
          created_at: string
          device_nonce: string
          device_secret: string | null
          expires_at: string
          household_id: string | null
          id: string
          nickname: string | null
          status: string
        }
        Insert: {
          child_id?: string | null
          claimed_at?: string | null
          code: string
          created_at?: string
          device_nonce?: string
          device_secret?: string | null
          expires_at?: string
          household_id?: string | null
          id?: string
          nickname?: string | null
          status?: string
        }
        Update: {
          child_id?: string | null
          claimed_at?: string | null
          code?: string
          created_at?: string
          device_nonce?: string
          device_secret?: string | null
          expires_at?: string
          household_id?: string | null
          id?: string
          nickname?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "pairing_requests_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pairing_requests_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      people: {
        Row: {
          avatar: string | null
          color: string | null
          created_at: string
          deleted_at: string | null
          household_id: string
          id: string
          name: string
          photo_url: string | null
          profile_id: string | null
          role: string
          settings: Json
          sort_order: number
          updated_at: string
        }
        Insert: {
          avatar?: string | null
          color?: string | null
          created_at?: string
          deleted_at?: string | null
          household_id: string
          id?: string
          name: string
          photo_url?: string | null
          profile_id?: string | null
          role?: string
          settings?: Json
          sort_order?: number
          updated_at?: string
        }
        Update: {
          avatar?: string | null
          color?: string | null
          created_at?: string
          deleted_at?: string | null
          household_id?: string
          id?: string
          name?: string
          photo_url?: string | null
          profile_id?: string | null
          role?: string
          settings?: Json
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "people_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "people_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      person_completions: {
        Row: {
          client_op_id: string | null
          created_at: string
          household_id: string
          id: string
          person_id: string
          step_id: string | null
        }
        Insert: {
          client_op_id?: string | null
          created_at?: string
          household_id: string
          id?: string
          person_id: string
          step_id?: string | null
        }
        Update: {
          client_op_id?: string | null
          created_at?: string
          household_id?: string
          id?: string
          person_id?: string
          step_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "person_completions_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "person_completions_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "person_completions_step_id_fkey"
            columns: ["step_id"]
            isOneToOne: false
            referencedRelation: "routine_steps"
            referencedColumns: ["id"]
          },
        ]
      }
      photos: {
        Row: {
          caption: string | null
          created_at: string
          deleted_at: string | null
          favorite: boolean
          height: number | null
          household_id: string
          id: string
          path_display: string
          path_thumb: string
          show_on_wall: boolean
          taken_at: string | null
          updated_at: string
          uploaded_by: string | null
          width: number | null
        }
        Insert: {
          caption?: string | null
          created_at?: string
          deleted_at?: string | null
          favorite?: boolean
          height?: number | null
          household_id: string
          id?: string
          path_display: string
          path_thumb: string
          show_on_wall?: boolean
          taken_at?: string | null
          updated_at?: string
          uploaded_by?: string | null
          width?: number | null
        }
        Update: {
          caption?: string | null
          created_at?: string
          deleted_at?: string | null
          favorite?: boolean
          height?: number | null
          household_id?: string
          id?: string
          path_display?: string
          path_thumb?: string
          show_on_wall?: boolean
          taken_at?: string | null
          updated_at?: string
          uploaded_by?: string | null
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "photos_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "photos_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      plus_subscriptions: {
        Row: {
          created_at: string
          current_period_end: string | null
          household_id: string
          id: string
          plan: Database["public"]["Enums"]["plus_plan"] | null
          status: string
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          current_period_end?: string | null
          household_id: string
          id?: string
          plan?: Database["public"]["Enums"]["plus_plan"] | null
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          current_period_end?: string | null
          household_id?: string
          id?: string
          plan?: Database["public"]["Enums"]["plus_plan"] | null
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "plus_subscriptions_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: true
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string | null
          id: string
          must_change_password: boolean
          role: Database["public"]["Enums"]["user_role"]
        }
        Insert: {
          created_at?: string
          full_name?: string | null
          id: string
          must_change_password?: boolean
          role?: Database["public"]["Enums"]["user_role"]
        }
        Update: {
          created_at?: string
          full_name?: string | null
          id?: string
          must_change_password?: boolean
          role?: Database["public"]["Enums"]["user_role"]
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          active: boolean
          auth: string
          created_at: string
          device_label: string | null
          endpoint: string
          household_id: string
          id: string
          last_success_at: string | null
          p256dh: string
          parent_id: string
          platform: string | null
        }
        Insert: {
          active?: boolean
          auth: string
          created_at?: string
          device_label?: string | null
          endpoint: string
          household_id: string
          id?: string
          last_success_at?: string | null
          p256dh: string
          parent_id: string
          platform?: string | null
        }
        Update: {
          active?: boolean
          auth?: string
          created_at?: string
          device_label?: string | null
          endpoint?: string
          household_id?: string
          id?: string
          last_success_at?: string | null
          p256dh?: string
          parent_id?: string
          platform?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_subscriptions_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      recipes: {
        Row: {
          created_at: string
          deleted_at: string | null
          emoji: string | null
          household_id: string
          id: string
          ingredients: Json
          minutes: number | null
          notes: string | null
          servings: number | null
          source_url: string | null
          steps: string | null
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          emoji?: string | null
          household_id: string
          id?: string
          ingredients?: Json
          minutes?: number | null
          notes?: string | null
          servings?: number | null
          source_url?: string | null
          steps?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          emoji?: string | null
          household_id?: string
          id?: string
          ingredients?: Json
          minutes?: number | null
          notes?: string | null
          servings?: number | null
          source_url?: string | null
          steps?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recipes_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      referrals: {
        Row: {
          created_at: string
          id: string
          referred_contact: string | null
          referred_name: string
          referring_customer_id: string | null
          status: Database["public"]["Enums"]["referral_status"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          referred_contact?: string | null
          referred_name: string
          referring_customer_id?: string | null
          status?: Database["public"]["Enums"]["referral_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          referred_contact?: string | null
          referred_name?: string
          referring_customer_id?: string | null
          status?: Database["public"]["Enums"]["referral_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "referrals_referring_customer_id_fkey"
            columns: ["referring_customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      reminders: {
        Row: {
          child_id: string | null
          created_at: string
          deleted_at: string | null
          done: boolean
          due_date: string
          household_id: string
          id: string
          repeat_rule: string | null
          snoozed_until: string | null
          title: string
          updated_at: string
        }
        Insert: {
          child_id?: string | null
          created_at?: string
          deleted_at?: string | null
          done?: boolean
          due_date: string
          household_id: string
          id?: string
          repeat_rule?: string | null
          snoozed_until?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          child_id?: string | null
          created_at?: string
          deleted_at?: string | null
          done?: boolean
          due_date?: string
          household_id?: string
          id?: string
          repeat_rule?: string | null
          snoozed_until?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminders_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminders_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      requests: {
        Row: {
          amount: number | null
          body: string | null
          child_id: string
          client_op_id: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          household_id: string
          id: string
          kind: string
          response_note: string | null
          status: string
          updated_at: string
        }
        Insert: {
          amount?: number | null
          body?: string | null
          child_id: string
          client_op_id?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          household_id: string
          id?: string
          kind: string
          response_note?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number | null
          body?: string | null
          child_id?: string
          client_op_id?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          household_id?: string
          id?: string
          kind?: string
          response_note?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "requests_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "requests_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      reward_log: {
        Row: {
          child_id: string
          chore_id: string | null
          client_op_id: string | null
          created_at: string
          deleted_at: string | null
          delta: number
          id: string
          reason: string | null
          step_id: string | null
          store_item_id: string | null
        }
        Insert: {
          child_id: string
          chore_id?: string | null
          client_op_id?: string | null
          created_at?: string
          deleted_at?: string | null
          delta: number
          id?: string
          reason?: string | null
          step_id?: string | null
          store_item_id?: string | null
        }
        Update: {
          child_id?: string
          chore_id?: string | null
          client_op_id?: string | null
          created_at?: string
          deleted_at?: string | null
          delta?: number
          id?: string
          reason?: string | null
          step_id?: string | null
          store_item_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reward_log_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_log_chore_id_fkey"
            columns: ["chore_id"]
            isOneToOne: false
            referencedRelation: "chores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_log_step_id_fkey"
            columns: ["step_id"]
            isOneToOne: false
            referencedRelation: "routine_steps"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_log_store_item_id_fkey"
            columns: ["store_item_id"]
            isOneToOne: false
            referencedRelation: "store_items"
            referencedColumns: ["id"]
          },
        ]
      }
      rewards: {
        Row: {
          child_id: string
          created_at: string
          id: string
          points_total: number
          updated_at: string
        }
        Insert: {
          child_id: string
          created_at?: string
          id?: string
          points_total?: number
          updated_at?: string
        }
        Update: {
          child_id?: string
          created_at?: string
          id?: string
          points_total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rewards_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: true
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
        ]
      }
      routine_child_overrides: {
        Row: {
          child_id: string
          created_at: string
          deleted_at: string | null
          enabled: boolean
          household_id: string
          id: string
          routine_id: string
          time_offset_min: number
          updated_at: string
        }
        Insert: {
          child_id: string
          created_at?: string
          deleted_at?: string | null
          enabled?: boolean
          household_id: string
          id?: string
          routine_id: string
          time_offset_min?: number
          updated_at?: string
        }
        Update: {
          child_id?: string
          created_at?: string
          deleted_at?: string | null
          enabled?: boolean
          household_id?: string
          id?: string
          routine_id?: string
          time_offset_min?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "routine_child_overrides_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routine_child_overrides_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routine_child_overrides_routine_id_fkey"
            columns: ["routine_id"]
            isOneToOne: false
            referencedRelation: "routines"
            referencedColumns: ["id"]
          },
        ]
      }
      routine_steps: {
        Row: {
          choice_options: Json | null
          created_at: string
          deleted_at: string | null
          duration_min: number | null
          hint: string | null
          icon: string | null
          id: string
          is_fun: boolean
          kind: string
          label: string
          order_index: number
          photo_url: string | null
          read_aloud: string | null
          reward_points: number
          routine_id: string
          sensory_note: string | null
          start_time: string | null
          step_type: Database["public"]["Enums"]["step_type"]
          substeps: Json | null
          support_level: number
          updated_at: string
          why_note: string | null
        }
        Insert: {
          choice_options?: Json | null
          created_at?: string
          deleted_at?: string | null
          duration_min?: number | null
          hint?: string | null
          icon?: string | null
          id?: string
          is_fun?: boolean
          kind?: string
          label: string
          order_index?: number
          photo_url?: string | null
          read_aloud?: string | null
          reward_points?: number
          routine_id: string
          sensory_note?: string | null
          start_time?: string | null
          step_type?: Database["public"]["Enums"]["step_type"]
          substeps?: Json | null
          support_level?: number
          updated_at?: string
          why_note?: string | null
        }
        Update: {
          choice_options?: Json | null
          created_at?: string
          deleted_at?: string | null
          duration_min?: number | null
          hint?: string | null
          icon?: string | null
          id?: string
          is_fun?: boolean
          kind?: string
          label?: string
          order_index?: number
          photo_url?: string | null
          read_aloud?: string | null
          reward_points?: number
          routine_id?: string
          sensory_note?: string | null
          start_time?: string | null
          step_type?: Database["public"]["Enums"]["step_type"]
          substeps?: Json | null
          support_level?: number
          updated_at?: string
          why_note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "routine_steps_routine_id_fkey"
            columns: ["routine_id"]
            isOneToOne: false
            referencedRelation: "routines"
            referencedColumns: ["id"]
          },
        ]
      }
      routine_templates: {
        Row: {
          content: Json
          created_at: string
          deleted_at: string | null
          description: string | null
          emoji: string | null
          household_id: string | null
          id: string
          name: string
          need_tags: string[] | null
          sort_order: number
          updated_at: string
        }
        Insert: {
          content: Json
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          emoji?: string | null
          household_id?: string | null
          id?: string
          name: string
          need_tags?: string[] | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          content?: Json
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          emoji?: string | null
          household_id?: string | null
          id?: string
          name?: string
          need_tags?: string[] | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "routine_templates_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      routines: {
        Row: {
          active: boolean
          assigned_child_ids: string[] | null
          celebration_style: string | null
          child_id: string | null
          created_at: string
          days_of_week: number[] | null
          deleted_at: string | null
          end_time: string | null
          household_id: string | null
          id: string
          name: string
          person_id: string | null
          schedule_template_id: string | null
          scope: string
          sensory_intensity: string | null
          sort_order: number
          start_time: string | null
          strict_order: boolean
          together: boolean
          type: Database["public"]["Enums"]["routine_type"]
          updated_at: string
          with_child_id: string | null
        }
        Insert: {
          active?: boolean
          assigned_child_ids?: string[] | null
          celebration_style?: string | null
          child_id?: string | null
          created_at?: string
          days_of_week?: number[] | null
          deleted_at?: string | null
          end_time?: string | null
          household_id?: string | null
          id?: string
          name: string
          person_id?: string | null
          schedule_template_id?: string | null
          scope?: string
          sensory_intensity?: string | null
          sort_order?: number
          start_time?: string | null
          strict_order?: boolean
          together?: boolean
          type?: Database["public"]["Enums"]["routine_type"]
          updated_at?: string
          with_child_id?: string | null
        }
        Update: {
          active?: boolean
          assigned_child_ids?: string[] | null
          celebration_style?: string | null
          child_id?: string | null
          created_at?: string
          days_of_week?: number[] | null
          deleted_at?: string | null
          end_time?: string | null
          household_id?: string | null
          id?: string
          name?: string
          person_id?: string | null
          schedule_template_id?: string | null
          scope?: string
          sensory_intensity?: string | null
          sort_order?: number
          start_time?: string | null
          strict_order?: boolean
          together?: boolean
          type?: Database["public"]["Enums"]["routine_type"]
          updated_at?: string
          with_child_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "routines_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routines_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routines_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routines_schedule_template_id_fkey"
            columns: ["schedule_template_id"]
            isOneToOne: false
            referencedRelation: "schedule_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "routines_with_child_id_fkey"
            columns: ["with_child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
        ]
      }
      schedule_templates: {
        Row: {
          created_at: string
          days_of_week: number[] | null
          deleted_at: string | null
          end_time: string | null
          household_id: string
          id: string
          name: string
          sort_order: number
          start_time: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          days_of_week?: number[] | null
          deleted_at?: string | null
          end_time?: string | null
          household_id: string
          id?: string
          name: string
          sort_order?: number
          start_time?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          days_of_week?: number[] | null
          deleted_at?: string | null
          end_time?: string | null
          household_id?: string
          id?: string
          name?: string
          sort_order?: number
          start_time?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "schedule_templates_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      skill_progress: {
        Row: {
          child_id: string
          created_at: string
          household_id: string
          id: string
          last_date: string | null
          level_earned: number
          step_id: string
          streak: number
          updated_at: string
        }
        Insert: {
          child_id: string
          created_at?: string
          household_id: string
          id?: string
          last_date?: string | null
          level_earned?: number
          step_id: string
          streak?: number
          updated_at?: string
        }
        Update: {
          child_id?: string
          created_at?: string
          household_id?: string
          id?: string
          last_date?: string | null
          level_earned?: number
          step_id?: string
          streak?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "skill_progress_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "skill_progress_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "skill_progress_step_id_fkey"
            columns: ["step_id"]
            isOneToOne: false
            referencedRelation: "routine_steps"
            referencedColumns: ["id"]
          },
        ]
      }
      step_library: {
        Row: {
          category: string | null
          created_at: string
          default_points: number
          deleted_at: string | null
          household_id: string | null
          icon: string | null
          id: string
          kind: string
          label: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          category?: string | null
          created_at?: string
          default_points?: number
          deleted_at?: string | null
          household_id?: string | null
          icon?: string | null
          id?: string
          kind?: string
          label: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          category?: string | null
          created_at?: string
          default_points?: number
          deleted_at?: string | null
          household_id?: string | null
          icon?: string | null
          id?: string
          kind?: string
          label?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "step_library_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      slips: {
        Row: {
          child_id: string
          client_op_id: string | null
          created_at: string
          deleted_at: string | null
          emoji: string | null
          fix: string | null
          fixed_at: string | null
          fixed_by: string | null
          happened_at: string
          household_id: string
          id: string
          label: string
          level: number
          logged_by: string | null
          note: string | null
          rule_id: string | null
          sent_back_at: string | null
          updated_at: string
          via: string
        }
        Insert: {
          child_id: string
          client_op_id?: string | null
          created_at?: string
          deleted_at?: string | null
          emoji?: string | null
          fix?: string | null
          fixed_at?: string | null
          fixed_by?: string | null
          happened_at?: string
          household_id: string
          id?: string
          label: string
          level?: number
          logged_by?: string | null
          note?: string | null
          rule_id?: string | null
          sent_back_at?: string | null
          updated_at?: string
          via?: string
        }
        Update: {
          child_id?: string
          client_op_id?: string | null
          created_at?: string
          deleted_at?: string | null
          emoji?: string | null
          fix?: string | null
          fixed_at?: string | null
          fixed_by?: string | null
          happened_at?: string
          household_id?: string
          id?: string
          label?: string
          level?: number
          logged_by?: string | null
          note?: string | null
          rule_id?: string | null
          sent_back_at?: string | null
          updated_at?: string
          via?: string
        }
        Relationships: [
          {
            foreignKeyName: "slips_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "slips_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "slips_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "house_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      store_items: {
        Row: {
          child_id: string | null
          cost_points: number
          created_at: string
          deleted_at: string | null
          emoji: string | null
          enabled: boolean
          household_id: string
          id: string
          image_url: string | null
          kind: string
          label: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          child_id?: string | null
          cost_points?: number
          created_at?: string
          deleted_at?: string | null
          emoji?: string | null
          enabled?: boolean
          household_id: string
          id?: string
          image_url?: string | null
          kind?: string
          label: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          child_id?: string | null
          cost_points?: number
          created_at?: string
          deleted_at?: string | null
          emoji?: string | null
          enabled?: boolean
          household_id?: string
          id?: string
          image_url?: string | null
          kind?: string
          label?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_items_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "store_items_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      tides_insights: {
        Row: {
          child_id: string
          created_at: string
          household_id: string
          id: string
          pattern: Json | null
          period_end: string | null
          period_start: string | null
          status: string
          suggestion: string | null
          summary: string | null
        }
        Insert: {
          child_id: string
          created_at?: string
          household_id: string
          id?: string
          pattern?: Json | null
          period_end?: string | null
          period_start?: string | null
          status?: string
          suggestion?: string | null
          summary?: string | null
        }
        Update: {
          child_id?: string
          created_at?: string
          household_id?: string
          id?: string
          pattern?: Json | null
          period_end?: string | null
          period_start?: string | null
          status?: string
          suggestion?: string | null
          summary?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tides_insights_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tides_insights_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      voice_interactions: {
        Row: {
          action: string | null
          child_id: string | null
          created_at: string
          distress: boolean
          household_id: string
          id: string
          reply: string | null
          transcript: string | null
        }
        Insert: {
          action?: string | null
          child_id?: string | null
          created_at?: string
          distress?: boolean
          household_id: string
          id?: string
          reply?: string | null
          transcript?: string | null
        }
        Update: {
          action?: string | null
          child_id?: string | null
          created_at?: string
          distress?: boolean
          household_id?: string
          id?: string
          reply?: string | null
          transcript?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "voice_interactions_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voice_interactions_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      waitlist: {
        Row: {
          created_at: string
          email: string
          id: string
          kids_count: number | null
          name: string
          town: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          kids_count?: number | null
          name: string
          town?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          kids_count?: number | null
          name?: string
          town?: string | null
        }
        Relationships: []
      }
      wall_commands: {
        Row: {
          body: string | null
          child_id: string | null
          created_at: string
          created_by: string | null
          emoji: string | null
          expires_at: string
          household_id: string
          id: string
          kind: string
          payload: Json
        }
        Insert: {
          body?: string | null
          child_id?: string | null
          created_at?: string
          created_by?: string | null
          emoji?: string | null
          expires_at?: string
          household_id: string
          id?: string
          kind: string
          payload?: Json
        }
        Update: {
          body?: string | null
          child_id?: string | null
          created_at?: string
          created_by?: string | null
          emoji?: string | null
          expires_at?: string
          household_id?: string
          id?: string
          kind?: string
          payload?: Json
        }
        Relationships: [
          {
            foreignKeyName: "wall_commands_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_commands_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      wall_messages: {
        Row: {
          author_label: string | null
          body: string
          bonus_points: number
          child_id: string | null
          created_at: string
          deleted_at: string | null
          emoji: string | null
          expires_at: string | null
          household_id: string
          id: string
          pinned: boolean
          updated_at: string
        }
        Insert: {
          author_label?: string | null
          body: string
          bonus_points?: number
          child_id?: string | null
          created_at?: string
          deleted_at?: string | null
          emoji?: string | null
          expires_at?: string | null
          household_id: string
          id?: string
          pinned?: boolean
          updated_at?: string
        }
        Update: {
          author_label?: string | null
          body?: string
          bonus_points?: number
          child_id?: string | null
          created_at?: string
          deleted_at?: string | null
          emoji?: string | null
          expires_at?: string | null
          household_id?: string
          id?: string
          pinned?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wall_messages_child_id_fkey"
            columns: ["child_id"]
            isOneToOne: false
            referencedRelation: "children"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wall_messages_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      calendar_ingest: {
        Args: {
          p_cancel?: Json
          p_full?: boolean
          p_rows: Json
          p_source: string
        }
        Returns: Json
      }
      calendar_push_results: {
        Args: { p_household: string; p_results: Json }
        Returns: number
      }
      child_is_mine: { Args: { c: string }; Returns: boolean }
      bin_settle: { Args: { p_child: string }; Returns: number }
      chore_mark_apply: {
        Args: {
          p_at: string
          p_chore: string
          p_day: string
          p_household: string
          p_member: string
          p_op: string
        }
        Returns: string
      }
      founder_active_count: { Args: never; Returns: number }
      gen_lantern_code: { Args: never; Returns: string }
      hard_delete_child: { Args: { p_child: string }; Returns: undefined }
      household_is_mine: { Args: { hh: string }; Returns: boolean }
      is_admin: { Args: never; Returns: boolean }
      kiosk_nudge: { Args: { p_household: string }; Returns: undefined }
      kiosk_ground_time_off: {
        Args: { p_child: string; p_op: string; p_secret: string }
        Returns: Json
      }
      kiosk_snapshot: {
        Args: { p_household: string; p_since: string }
        Returns: Json
      }
      learn_balance: { Args: { p_child: string }; Returns: number }
      learn_snapshot: {
        Args: { p_household: string; p_tz: string }
        Returns: Json
      }
      legacy_to_rrule: { Args: { p: string }; Returns: string }
      photo_purge_candidates: {
        Args: { p_limit?: number }
        Returns: {
          name: string
          photo_id: string
          reason: string
        }[]
      }
      photo_purge_finish: { Args: { p_limit?: number }; Returns: number }
      reset_household: { Args: { p_household: string }; Returns: undefined }
      routine_is_mine: { Args: { r: string }; Returns: boolean }
      rpc_founder_spots_remaining: { Args: never; Returns: Json }
      rpc_kiosk_device_state: {
        Args: { p_app_version?: string; p_secret: string }
        Returns: Json
      }
      rpc_kiosk_pair: { Args: { p_code: string }; Returns: Json }
      rpc_kiosk_photo_paths: {
        Args: { p_ids: string[]; p_secret: string }
        Returns: {
          id: string
          path_display: string
          path_thumb: string
          updated_at: string
        }[]
      }
      rpc_kiosk_pull: {
        Args: { p_secret: string; p_since?: string }
        Returns: Json
      }
      rpc_kiosk_push: {
        Args: { p_payload: Json; p_secret: string }
        Returns: Json
      }
      rpc_kiosk_reset_points: { Args: { p_secret: string }; Returns: Json }
      rpc_lantern_claim: {
        Args: { p_child_id: string; p_code: string; p_nickname: string }
        Returns: Json
      }
      rpc_lantern_poll: { Args: { p_nonce: string }; Returns: Json }
      rpc_lantern_request_code: { Args: never; Returns: Json }
      rpc_learn_sync: {
        Args: { p_events?: Json; p_results?: Json; p_secret: string }
        Returns: Json
      }
      rpc_issue_consequence: {
        Args: { p_do: string; p_slip: string }
        Returns: string
      }
      rpc_mark_chore: {
        Args: {
          p_chore: string
          p_day: string
          p_done?: boolean
          p_member: string
        }
        Returns: string
      }
      rpc_parent_adjust_points: {
        Args: { p_child: string; p_delta: number; p_reason?: string }
        Returns: number
      }
      rpc_public_builds: {
        Args: never
        Returns: {
          founder_price: number
          id: string
          is_default: boolean
          name: string
          screen_size: string
          sort_order: number
          standard_price: number
        }[]
      }
      rpc_reserve_founder_spot: { Args: { p: Json }; Returns: Json }
      rrule_to_legacy: { Args: { p: string }; Returns: string }
      rrule_until: { Args: { p: string }; Returns: string }
      rpc_undo_consequence: { Args: { p_id: string }; Returns: boolean }
      consequence_issue: {
        Args: { p_do: string; p_rung: number; p_slip: string }
        Returns: string
      }
      consequence_undo: { Args: { p_id: string }; Returns: boolean }
      slip_apply: {
        Args: { p_household: string; p_item: Json }
        Returns: boolean
      }
      slip_charge: {
        Args: { p_key: string; p_slip: string; p_stars: number }
        Returns: number
      }
      slip_good_day: {
        Args: { p_child: string; p_day: string; p_stars: number }
        Returns: boolean
      }
      notifications_age_out: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      kid_miles: {
        Args: { p_child: string }
        Returns: number
      }
      kid_star_pace: {
        Args: { p_child: string }
        Returns: number
      }
      reward_miles: {
        Args: { p_delta: number; p_step: string; p_chore: string; p_store: string; p_reason: string }
        Returns: number
      }
      rpc_kids_voyage: {
        Args: { p_household: string }
        Returns: { child_id: string; miles: number; per_day: number }[]
      }
      voyage_week_bonus: {
        Args: { p_child: string; p_monday: string; p_stars: number }
        Returns: boolean
      }
      slips_left_undone: {
        Args: { p_child: string; p_day: string }
        Returns: number
      }
      storage_household_is_mine: { Args: { p_name: string }; Returns: boolean }
      storage_member_is_mine: { Args: { p_name: string }; Returns: boolean }
    }
    Enums: {
      calm_tool_type: "breathing" | "feelings" | "break" | "social_story"
      customer_status: "lead" | "scheduled" | "installed"
      founder_signup_status:
        | "reserved"
        | "approved"
        | "scheduled"
        | "invoiced"
        | "active"
        | "released"
        | "waitlist"
      pairing_status: "pending" | "paired"
      plus_plan: "monthly" | "annual"
      referral_status: "pending" | "contacted" | "converted" | "declined"
      routine_type: "schedule" | "first_then"
      step_type: "task" | "first" | "then"
      user_role: "admin" | "parent"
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
      calm_tool_type: ["breathing", "feelings", "break", "social_story"],
      customer_status: ["lead", "scheduled", "installed"],
      founder_signup_status: [
        "reserved",
        "approved",
        "scheduled",
        "invoiced",
        "active",
        "released",
        "waitlist",
      ],
      pairing_status: ["pending", "paired"],
      plus_plan: ["monthly", "annual"],
      referral_status: ["pending", "contacted", "converted", "declined"],
      routine_type: ["schedule", "first_then"],
      step_type: ["task", "first", "then"],
      user_role: ["admin", "parent"],
    },
  },
} as const
