/**
 * Database types for the tables created in supabase/migrations.
 * JSON columns stay unknown until a route validates them with Zod.
 */
export type Database = {
  public: {
    Tables: {
      puzzles: {
        Row: {
          id: string;
          type: string;
          payload: unknown;
          status: "draft" | "approved";
          publish_date: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          type: string;
          payload: unknown;
          status?: "draft" | "approved";
          publish_date?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          type?: string;
          payload?: unknown;
          status?: "draft" | "approved";
          publish_date?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      events: {
        Row: {
          id: number;
          anon_id: string;
          event: string;
          props: unknown;
          puzzle_date: string | null;
          created_at: string;
        };
        Insert: {
          id?: never;
          anon_id: string;
          event: string;
          props?: unknown;
          puzzle_date?: string | null;
          created_at?: string;
        };
        Update: {
          id?: never;
          anon_id?: string;
          event?: string;
          props?: unknown;
          puzzle_date?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
  };
};
