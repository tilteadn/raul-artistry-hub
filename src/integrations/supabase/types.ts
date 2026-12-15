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
    PostgrestVersion: "12.2.3"
  }
  public: {
    Tables: {
      site_content: {
        Row: {
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          value: Json
        }
        Update: {
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      admin_users: {
        Row: {
          created_at: string
          note: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          note?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          note?: string | null
          user_id?: string
        }
        Relationships: []
      }
      artworks: {
        Row: {
          collection: string
          created_at: string
          description: string | null
          dimensions: string | null
          featured: boolean
          for_sale: boolean
          id: string
          image_url: string
          orientation: string | null
          original_available: boolean | null
          original_price: number | null
          print_details: string | null
          print_dimensions: string | null
          print_for_sale: boolean
          print_price: number | null
          sale_type: string | null
          show_in_gallery: boolean
          subtitle: string | null
          technique: string | null
          thumbnail_url: string | null
          title: string
          updated_at: string
          year: string | null
        }
        ComputedFields: never
        Insert: {
          collection: string
          created_at?: string
          description?: string | null
          dimensions?: string | null
          featured?: boolean
          for_sale?: boolean
          id?: string
          image_url: string
          orientation?: string | null
          original_available?: boolean | null
          original_price?: number | null
          print_details?: string | null
          print_dimensions?: string | null
          print_for_sale?: boolean
          print_price?: number | null
          sale_type?: string | null
          show_in_gallery?: boolean
          subtitle?: string | null
          technique?: string | null
          thumbnail_url?: string | null
          title: string
          updated_at?: string
          year?: string | null
        }
        Update: {
          collection?: string
          created_at?: string
          description?: string | null
          dimensions?: string | null
          featured?: boolean
          for_sale?: boolean
          id?: string
          image_url?: string
          orientation?: string | null
          original_available?: boolean | null
          original_price?: number | null
          print_details?: string | null
          print_dimensions?: string | null
          print_for_sale?: boolean
          print_price?: number | null
          sale_type?: string | null
          show_in_gallery?: boolean
          subtitle?: string | null
          technique?: string | null
          thumbnail_url?: string | null
          title?: string
          updated_at?: string
          year?: string | null
        }
        Relationships: []
      }
      storage_request_log: {
        Row: {
          captured_at: string
          colo: string | null
          id: number
          ip: string | null
          is_thumbnail: boolean | null
          method: string | null
          object_path: string | null
          object_size: number | null
          status: number | null
          ts: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          captured_at?: string
          colo?: string | null
          id?: number
          ip?: string | null
          is_thumbnail?: boolean | null
          method?: string | null
          object_path?: string | null
          object_size?: number | null
          status?: number | null
          ts: string
          user_agent?: string | null
        }
        Update: {
          captured_at?: string
          colo?: string | null
          id?: number
          ip?: string | null
          is_thumbnail?: boolean | null
          method?: string | null
          object_path?: string | null
          object_size?: number | null
          status?: number | null
          ts?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      visitor_stats_countries: {
        Row: {
          country: string
          created_at: string
          id: string
          updated_at: string
          visits: number
        }
        ComputedFields: never
        Insert: {
          country: string
          created_at?: string
          id?: string
          updated_at?: string
          visits?: number
        }
        Update: {
          country?: string
          created_at?: string
          id?: string
          updated_at?: string
          visits?: number
        }
        Relationships: []
      }
      visitor_stats_monthly: {
        Row: {
          created_at: string
          id: string
          month: string
          updated_at: string
          visits: number
          year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          month: string
          updated_at?: string
          visits?: number
          year: number
        }
        Update: {
          created_at?: string
          id?: string
          month?: string
          updated_at?: string
          visits?: number
          year?: number
        }
        Relationships: []
      }
      visitors: {
        Row: {
          browser: string | null
          city: string | null
          country: string
          created_at: string
          device: string | null
          id: string
          path: string
        }
        ComputedFields: never
        Insert: {
          browser?: string | null
          city?: string | null
          country: string
          created_at?: string
          device?: string | null
          id?: string
          path: string
        }
        Update: {
          browser?: string | null
          city?: string | null
          country?: string
          created_at?: string
          device?: string | null
          id?: string
          path?: string
        }
        Relationships: []
      }
    }
    Views: {
      artworks_ordered: {
        Row: Database["public"]["Tables"]["artworks"]["Row"] & {
          series_key: string | null
          series_number: number | null
          series_latest: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      egress_daily: {
        Row: {
          bytes: number | null
          day: string | null
          megabytes: number | null
          original_requests: number | null
          requests: number | null
          thumbnail_requests: number | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      track_visit: {
        Args: {
          p_browser?: string
          p_city?: string
          p_country: string
          p_device?: string
          p_path: string
        }
        Returns: undefined
      }
      visitor_stats_summary: {
        Args: { p_tz?: string }
        Returns: Json
      }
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
