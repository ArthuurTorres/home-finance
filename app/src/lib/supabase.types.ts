export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type TransactionTypeRow = 'income' | 'expense'

export interface Database {
  public: {
    Tables: {
      households: {
        Row: {
          id: string
          name: string
          invite_code: string
          owner_id: string
          created_at: string
        }
        Insert: {
          id?: string
          name: string
          invite_code: string
          owner_id: string
          created_at?: string
        }
        Update: {
          id?: string
          name?: string
          invite_code?: string
          owner_id?: string
          created_at?: string
        }
        Relationships: []
      }
      household_members: {
        Row: {
          household_id: string
          user_id: string
          role: 'owner' | 'member'
          joined_at: string
        }
        Insert: {
          household_id: string
          user_id: string
          role?: 'owner' | 'member'
          joined_at?: string
        }
        Update: {
          household_id?: string
          user_id?: string
          role?: 'owner' | 'member'
          joined_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          user_id: string
          display_name: string | null
          phone: string | null
          avatar: string | null
          color: string | null
          onboarded_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          user_id: string
          display_name?: string | null
          phone?: string | null
          avatar?: string | null
          color?: string | null
          onboarded_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          display_name?: string | null
          phone?: string | null
          avatar?: string | null
          color?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      expenses: {
        Row: {
          id: string
          user_id: string
          owner_id: string
          household_id: string
          scope: 'house' | 'personal'
          description: string
          date: string
          amount_cents: number
          due_day: number
          installments: number
          paid_installments: number
          is_paid: boolean
          is_recurring: boolean
          category: string
          card_id: string
          bank_id: string | null
          type: TransactionTypeRow
          member_id: string | null
          essentiality: 'essential' | 'necessary' | 'extra' | null
          tags: string[]
          privacy: 'family' | 'personal' | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          user_id?: string
          owner_id?: string
          household_id?: string
          scope?: 'house' | 'personal'
          description: string
          date: string
          amount_cents: number
          due_day: number
          installments?: number
          paid_installments?: number
          is_paid?: boolean
          is_recurring?: boolean
          category: string
          card_id: string
          bank_id?: string | null
          type?: TransactionTypeRow
          member_id?: string | null
          essentiality?: 'essential' | 'necessary' | 'extra' | null
          tags?: string[]
          privacy?: 'family' | 'personal' | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          household_id?: string
          owner_id?: string
          scope?: 'house' | 'personal'
          description?: string
          date?: string
          amount_cents?: number
          due_day?: number
          installments?: number
          paid_installments?: number
          is_paid?: boolean
          is_recurring?: boolean
          category?: string
          card_id?: string
          bank_id?: string | null
          type?: TransactionTypeRow
          member_id?: string | null
          essentiality?: 'essential' | 'necessary' | 'extra' | null
          tags?: string[]
          privacy?: 'family' | 'personal' | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      banks: {
        Row: {
          user_id: string
          owner_id: string
          household_id: string
          scope: 'house' | 'personal'
          id: string
          name: string
          color: string
          created_at: string
        }
        Insert: {
          user_id?: string
          owner_id?: string
          household_id?: string
          scope?: 'house' | 'personal'
          id: string
          name: string
          color: string
          created_at?: string
        }
        Update: {
          user_id?: string
          owner_id?: string
          household_id?: string
          scope?: 'house' | 'personal'
          id?: string
          name?: string
          color?: string
          created_at?: string
        }
        Relationships: []
      }
      cards: {
        Row: {
          user_id: string
          owner_id: string
          household_id: string
          scope: 'house' | 'personal'
          id: string
          name: string
          color: string
          limit_cents: number | null
          closing_day: number | null
          due_day: number | null
          bank_id: string | null
          created_at: string
        }
        Insert: {
          user_id?: string
          owner_id?: string
          household_id?: string
          scope?: 'house' | 'personal'
          id: string
          name: string
          color: string
          limit_cents?: number | null
          closing_day?: number | null
          due_day?: number | null
          bank_id?: string | null
          created_at?: string
        }
        Update: {
          user_id?: string
          owner_id?: string
          household_id?: string
          scope?: 'house' | 'personal'
          id?: string
          name?: string
          color?: string
          limit_cents?: number | null
          closing_day?: number | null
          due_day?: number | null
          bank_id?: string | null
          created_at?: string
        }
        Relationships: []
      }
      categories: {
        Row: {
          user_id: string
          owner_id: string
          household_id: string
          scope: 'house' | 'personal'
          name: string
          icon: string | null
          created_at: string
        }
        Insert: {
          user_id?: string
          owner_id?: string
          household_id?: string
          scope?: 'house' | 'personal'
          name: string
          icon?: string | null
          created_at?: string
        }
        Update: {
          user_id?: string
          owner_id?: string
          household_id?: string
          scope?: 'house' | 'personal'
          name?: string
          icon?: string | null
          created_at?: string
        }
        Relationships: []
      }
      members: {
        Row: {
          id: string
          user_id: string
          household_id: string
          name: string
          color: string
          avatar: string | null
          created_at: string
        }
        Insert: {
          id: string
          user_id?: string
          household_id?: string
          name: string
          color: string
          avatar?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          household_id?: string
          name?: string
          color?: string
          avatar?: string | null
          created_at?: string
        }
        Relationships: []
      }
      budgets: {
        Row: {
          user_id: string
          owner_id: string
          household_id: string
          scope: 'house' | 'personal'
          category: string
          limit_cents: number
        }
        Insert: {
          user_id?: string
          owner_id?: string
          household_id?: string
          scope?: 'house' | 'personal'
          category: string
          limit_cents: number
        }
        Update: {
          user_id?: string
          owner_id?: string
          household_id?: string
          scope?: 'house' | 'personal'
          category?: string
          limit_cents?: number
        }
        Relationships: []
      }
      goals: {
        Row: {
          id: string
          user_id: string
          owner_id: string
          household_id: string
          scope: 'house' | 'personal'
          name: string
          target_cents: number
          current_cents: number
          deadline: string | null
          color: string | null
          created_at: string
        }
        Insert: {
          id: string
          user_id?: string
          owner_id?: string
          household_id?: string
          scope?: 'house' | 'personal'
          name: string
          target_cents: number
          current_cents?: number
          deadline?: string | null
          color?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          owner_id?: string
          household_id?: string
          scope?: 'house' | 'personal'
          name?: string
          target_cents?: number
          current_cents?: number
          deadline?: string | null
          color?: string | null
          created_at?: string
        }
        Relationships: []
      }
      preferences: {
        Row: {
          user_id: string
          dashboard_order: string[]
          active_member_id: string | null
          updated_at: string
        }
        Insert: {
          user_id?: string
          dashboard_order?: string[]
          active_member_id?: string | null
          updated_at?: string
        }
        Update: {
          user_id?: string
          dashboard_order?: string[]
          active_member_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: {
      my_household_ids: { Args: Record<string, never>; Returns: string[] }
      create_household: { Args: { p_name?: string }; Returns: string }
      join_household: { Args: { p_code: string }; Returns: string }
      preview_household_invite: {
        Args: { p_code: string }
        Returns: Array<{ id: string; name: string; member_count: number }>
      }
      check_email_registered: {
        Args: { p_email: string }
        Returns: boolean
      }
      leave_household: { Args: Record<string, never>; Returns: undefined }
      rename_household: { Args: { p_name: string }; Returns: undefined }
      regenerate_invite_code: { Args: Record<string, never>; Returns: string }
      ensure_profile: { Args: { p_display_name?: string }; Returns: undefined }
      update_my_profile: { Args: { p_phone?: string; p_avatar?: string; p_color?: string }; Returns: Database['public']['Tables']['profiles']['Row'] }
      remove_household_member: { Args: { p_user_id: string }; Returns: undefined }
      transfer_household_ownership: { Args: { p_user_id: string }; Returns: undefined }
      finish_onboarding: { Args: Record<string, never>; Returns: undefined }
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}