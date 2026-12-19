export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      admin_users: {
        Row: {
          created_at: string;
          role: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          role?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          role?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      download_tokens: {
        Row: {
          asset_key: string;
          created_at: string;
          download_count: number;
          expires_at: string;
          id: string;
          last_downloaded_at: string | null;
          lead_id: string;
          max_downloads: number;
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          asset_key: string;
          created_at?: string;
          download_count?: number;
          expires_at: string;
          id?: string;
          last_downloaded_at?: string | null;
          lead_id: string;
          max_downloads?: number;
          token_hash: string;
        };
        Update: {
          asset_key?: string;
          created_at?: string;
          download_count?: number;
          expires_at?: string;
          id?: string;
          last_downloaded_at?: string | null;
          lead_id?: string;
          max_downloads?: number;
          token_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'download_tokens_lead_id_fkey';
            columns: ['lead_id'];
            isOneToOne: false;
            referencedRelation: 'leads';
            referencedColumns: ['id'];
          },
        ];
      };
      email_deliveries: {
        Row: {
          attempts: number;
          created_at: string;
          id: string;
          idempotency_key: string;
          last_error: string | null;
          lead_id: string;
          max_attempts: number;
          next_retry_at: string | null;
          provider_message_id: string | null;
          status: string;
          template: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          created_at?: string;
          id?: string;
          idempotency_key: string;
          last_error?: string | null;
          lead_id: string;
          max_attempts?: number;
          next_retry_at?: string | null;
          provider_message_id?: string | null;
          status?: string;
          template: string;
          updated_at?: string;
        };
        Update: {
          attempts?: number;
          created_at?: string;
          id?: string;
          idempotency_key?: string;
          last_error?: string | null;
          lead_id?: string;
          max_attempts?: number;
          next_retry_at?: string | null;
          provider_message_id?: string | null;
          status?: string;
          template?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'email_deliveries_lead_id_fkey';
            columns: ['lead_id'];
            isOneToOne: false;
            referencedRelation: 'leads';
            referencedColumns: ['id'];
          },
        ];
      };
      feedback_messages: {
        Row: {
          created_at: string;
          email: string | null;
          id: string;
          message: string;
          name: string;
          status: string;
          topic: string;
          updated_at: string;
          visitor_hash: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email?: string | null;
          id?: string;
          message: string;
          name: string;
          status?: string;
          topic: string;
          updated_at?: string;
          visitor_hash: string;
        };
        Update: {
          created_at?: string;
          email?: string | null;
          id?: string;
          message?: string;
          name?: string;
          status?: string;
          topic?: string;
          updated_at?: string;
          visitor_hash?: string;
        };
        Relationships: [];
      };
      leads: {
        Row: {
          consent_source: string | null;
          consent_version: string | null;
          consented_at: string | null;
          created_at: string;
          email: string;
          id: string;
          marketing_consent: boolean;
          source: string | null;
          status: string;
          unsubscribed_at: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          consent_source?: string | null;
          consent_version?: string | null;
          consented_at?: string | null;
          created_at?: string;
          email: string;
          id?: string;
          marketing_consent?: boolean;
          source?: string | null;
          status?: string;
          unsubscribed_at?: string | null;
          updated_at?: string;
        };
        Update: {
          consent_source?: string | null;
          consent_version?: string | null;
          consented_at?: string | null;
          created_at?: string;
          email?: string;
          id?: string;
          marketing_consent?: boolean;
          source?: string | null;
          status?: string;
          unsubscribed_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      planner_posts: {
        Row: {
          author_credit: string;
          category: string;
          comments_count: number;
          content_format: string;
          cover_storage_key: string | null;
          created_at: string;
          description: string;
          file_size_bytes: number;
          id: string;
          likes_count: number;
          original_filename: string;
          page_count: number | null;
          post_date: string;
          published_at: string | null;
          sha256_hex: string;
          slug: string;
          status: string;
          storage_driver: string;
          storage_key: string;
          title: string;
          updated_at: string;
          uploaded_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          author_credit?: string;
          category: string;
          comments_count?: number;
          content_format?: string;
          cover_storage_key?: string | null;
          created_at?: string;
          description?: string;
          file_size_bytes: number;
          id?: string;
          likes_count?: number;
          original_filename: string;
          page_count?: number | null;
          post_date: string;
          published_at?: string | null;
          sha256_hex: string;
          slug: string;
          status?: string;
          storage_driver: string;
          storage_key: string;
          title: string;
          updated_at?: string;
          uploaded_by?: string | null;
        };
        Update: {
          author_credit?: string;
          category?: string;
          comments_count?: number;
          content_format?: string;
          cover_storage_key?: string | null;
          created_at?: string;
          description?: string;
          file_size_bytes?: number;
          id?: string;
          likes_count?: number;
          original_filename?: string;
          page_count?: number | null;
          post_date?: string;
          published_at?: string | null;
          sha256_hex?: string;
          slug?: string;
          status?: string;
          storage_driver?: string;
          storage_key?: string;
          title?: string;
          updated_at?: string;
          uploaded_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'planner_posts_uploaded_by_fkey';
            columns: ['uploaded_by'];
            isOneToOne: false;
            referencedRelation: 'admin_users';
            referencedColumns: ['user_id'];
          },
        ];
      };
      post_comments: {
        Row: {
          body: string;
          created_at: string;
          display_name: string;
          id: string;
          moderated_at: string | null;
          moderated_by: string | null;
          post_id: string;
          status: string;
          updated_at: string;
          visitor_hash: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          created_at?: string;
          display_name: string;
          id?: string;
          moderated_at?: string | null;
          moderated_by?: string | null;
          post_id: string;
          status?: string;
          updated_at?: string;
          visitor_hash: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          display_name?: string;
          id?: string;
          moderated_at?: string | null;
          moderated_by?: string | null;
          post_id?: string;
          status?: string;
          updated_at?: string;
          visitor_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'post_comments_moderated_by_fkey';
            columns: ['moderated_by'];
            isOneToOne: false;
            referencedRelation: 'admin_users';
            referencedColumns: ['user_id'];
          },
          {
            foreignKeyName: 'post_comments_post_id_fkey';
            columns: ['post_id'];
            isOneToOne: false;
            referencedRelation: 'planner_posts';
            referencedColumns: ['id'];
          },
        ];
      };
      post_likes: {
        Row: {
          created_at: string;
          id: string;
          post_id: string;
          visitor_hash: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          post_id: string;
          visitor_hash: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          post_id?: string;
          visitor_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'post_likes_post_id_fkey';
            columns: ['post_id'];
            isOneToOne: false;
            referencedRelation: 'planner_posts';
            referencedColumns: ['id'];
          },
        ];
      };
      webhook_events: {
        Row: {
          created_at: string;
          event_id: string;
          event_type: string;
          id: string;
          payload: NonNullable<Json>;
          processed_at: string | null;
          provider: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_id: string;
          event_type: string;
          id?: string;
          payload?: NonNullable<Json>;
          processed_at?: string | null;
          provider: string;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          event_type?: string;
          id?: string;
          payload?: NonNullable<Json>;
          processed_at?: string | null;
          provider?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      claim_retry_deliveries: {
        Args: { p_limit?: number };
        Returns: {
          attempts: number;
          created_at: string;
          id: string;
          idempotency_key: string;
          last_error: string | null;
          lead_id: string;
          max_attempts: number;
          next_retry_at: string | null;
          provider_message_id: string | null;
          status: string;
          template: string;
          updated_at: string;
        }[];
        SetofOptions: {
          from: '*';
          to: 'email_deliveries';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      consume_download_token: {
        Args: { p_token_hash: string };
        Returns: {
          asset_key: string;
          download_count: number;
          expires_at: string;
          id: string;
          last_downloaded_at: string;
          lead_id: string;
          max_downloads: number;
        }[];
      };
      moderate_post_comment: {
        Args: {
          p_admin_id: string;
          p_comment_id: string;
          p_new_status: string;
        };
        Returns: {
          body: string;
          created_at: string;
          display_name: string;
          id: string;
          moderated_at: string | null;
          moderated_by: string | null;
          post_id: string;
          status: string;
          updated_at: string;
          visitor_hash: string;
        }[];
        SetofOptions: {
          from: '*';
          to: 'post_comments';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      toggle_post_like: {
        Args: { p_post_id: string; p_visitor_hash: string };
        Returns: {
          liked: boolean;
          likes_count: number;
        }[];
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  'public'
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] &
        DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] &
        DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const;
