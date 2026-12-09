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
          usage: "daily" | "bank";
          publish_date: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          type: string;
          payload: unknown;
          status?: "draft" | "approved";
          usage?: "daily" | "bank";
          publish_date?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          type?: string;
          payload?: unknown;
          status?: "draft" | "approved";
          usage?: "daily" | "bank";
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
      profiles: {
        Row: {
          id: string;
          display_name: string | null;
          timezone: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name?: string | null;
          timezone?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          display_name?: string | null;
          timezone?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_stats: {
        Row: {
          user_id: string;
          total_xp: number;
          xp_day: string | null;
          xp_today: number;
          xp_updated_at: string;
          current_streak: number;
          best_streak: number;
          streak_last_day: string | null;
          freezes_available: number;
          frozen_days: string[];
          xp_week_start: string | null;
          xp_week: number;
          weekly_xp_updated_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          total_xp?: number;
          xp_day?: string | null;
          xp_today?: number;
          xp_updated_at?: string;
          current_streak?: number;
          best_streak?: number;
          streak_last_day?: string | null;
          freezes_available?: number;
          frozen_days?: string[];
          xp_week_start?: string | null;
          xp_week?: number;
          weekly_xp_updated_at?: string;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          total_xp?: number;
          xp_day?: string | null;
          xp_today?: number;
          xp_updated_at?: string;
          current_streak?: number;
          best_streak?: number;
          streak_last_day?: string | null;
          freezes_available?: number;
          frozen_days?: string[];
          xp_week_start?: string | null;
          xp_week?: number;
          weekly_xp_updated_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      game_progress: {
        Row: {
          user_id: string;
          game: string;
          best_level: number;
          best_score: number;
          solves: number;
          plays: number;
          unlocked: unknown;
          best_length: number;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          game: string;
          best_level?: number;
          best_score?: number;
          solves?: number;
          plays?: number;
          unlocked?: unknown;
          best_length?: number;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          game?: string;
          best_level?: number;
          best_score?: number;
          solves?: number;
          plays?: number;
          unlocked?: unknown;
          best_length?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      game_results: {
        Row: {
          id: number;
          user_id: string;
          game: string;
          platform_day: string;
          mode: string | null;
          score: number;
          payload: unknown;
          xp_awarded: number;
          source: "gameplay" | "import";
          created_at: string;
        };
        Insert: {
          id?: number;
          user_id: string;
          game: string;
          platform_day: string;
          mode?: string | null;
          score?: number;
          payload?: unknown;
          xp_awarded?: number;
          source?: "gameplay" | "import";
          created_at?: string;
        };
        Update: {
          id?: number;
          user_id?: string;
          game?: string;
          platform_day?: string;
          mode?: string | null;
          score?: number;
          payload?: unknown;
          xp_awarded?: number;
          source?: "gameplay" | "import";
          created_at?: string;
        };
        Relationships: [];
      };
      daily_challenge_completions: {
        Row: {
          user_id: string;
          challenge_date: string;
          bonus_xp: number;
          completed_at: string;
        };
        Insert: {
          user_id: string;
          challenge_date: string;
          bonus_xp?: number;
          completed_at?: string;
        };
        Update: {
          user_id?: string;
          challenge_date?: string;
          bonus_xp?: number;
          completed_at?: string;
        };
        Relationships: [];
      };
      user_milestones: {
        Row: {
          user_id: string;
          milestone: string;
          xp_awarded: number;
          awarded_at: string;
        };
        Insert: {
          user_id: string;
          milestone: string;
          xp_awarded?: number;
          awarded_at?: string;
        };
        Update: {
          user_id?: string;
          milestone?: string;
          xp_awarded?: number;
          awarded_at?: string;
        };
        Relationships: [];
      };
      achievements: {
        Row: {
          key: string;
          title: string;
          description: string;
        };
        Insert: {
          key: string;
          title: string;
          description: string;
        };
        Update: {
          key?: string;
          title?: string;
          description?: string;
        };
        Relationships: [];
      };
      user_achievements: {
        Row: {
          user_id: string;
          achievement_key: string;
          unlocked_at: string;
        };
        Insert: {
          user_id: string;
          achievement_key: string;
          unlocked_at?: string;
        };
        Update: {
          user_id?: string;
          achievement_key?: string;
          unlocked_at?: string;
        };
        Relationships: [];
      };
      sudoku_puzzles: {
        Row: {
          id: number;
          size: number;
          payload: unknown;
          solution: unknown;
          status: "draft" | "approved";
          created_at: string;
        };
        Insert: {
          id?: number;
          size: number;
          payload: unknown;
          solution: unknown;
          status?: "draft" | "approved";
          created_at?: string;
        };
        Update: {
          id?: number;
          size?: number;
          payload?: unknown;
          solution?: unknown;
          status?: "draft" | "approved";
          created_at?: string;
        };
        Relationships: [];
      };
      logic_puzzles: {
        Row: {
          id: number;
          size: number;
          payload: unknown;
          solution: unknown;
          xp_reward: number;
          status: "draft" | "approved";
          created_at: string;
        };
        Insert: {
          id?: number;
          size: number;
          payload: unknown;
          solution: unknown;
          xp_reward: number;
          status?: "draft" | "approved";
          created_at?: string;
        };
        Update: {
          id?: number;
          size?: number;
          payload?: unknown;
          solution?: unknown;
          xp_reward?: number;
          status?: "draft" | "approved";
          created_at?: string;
        };
        Relationships: [];
      };
      blitz_questions: {
        Row: {
          id: number;
          type: string;
          tier: number;
          payload: unknown;
          answer: string;
          status: "draft" | "approved";
          created_at: string;
        };
        Insert: {
          id?: number;
          type: string;
          tier: number;
          payload: unknown;
          answer: string;
          status?: "draft" | "approved";
          created_at?: string;
        };
        Update: {
          id?: number;
          type?: string;
          tier?: number;
          payload?: unknown;
          answer?: string;
          status?: "draft" | "approved";
          created_at?: string;
        };
        Relationships: [];
      };
      blitz_runs: {
        Row: {
          id: string;
          user_id: string;
          week_start: string;
          question_ids: number[];
          started_at: string;
          closed_at: string | null;
          status: "open" | "closed" | "expired";
          score: number;
          max_combo: number;
          correct: number;
          wrong: number;
          combo: number;
          answered_ids: number[];
        };
        Insert: {
          id?: string;
          user_id: string;
          week_start: string;
          question_ids: number[];
          started_at?: string;
          closed_at?: string | null;
          status?: "open" | "closed" | "expired";
          score?: number;
          max_combo?: number;
          correct?: number;
          wrong?: number;
          combo?: number;
          answered_ids?: number[];
        };
        Update: {
          id?: string;
          user_id?: string;
          week_start?: string;
          question_ids?: number[];
          started_at?: string;
          closed_at?: string | null;
          status?: "open" | "closed" | "expired";
          score?: number;
          max_combo?: number;
          correct?: number;
          wrong?: number;
          combo?: number;
          answered_ids?: number[];
        };
        Relationships: [];
      };
      daily_drafts: {
        Row: {
          user_id: string;
          platform_day: string;
          draft: unknown;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          platform_day: string;
          draft: unknown;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          platform_day?: string;
          draft?: unknown;
          updated_at?: string;
        };
        Relationships: [];
      };
      daily_bundles: {
        Row: {
          platform_day: string;
          logic_puzzle_id: number;
          created_at: string;
        };
        Insert: {
          platform_day: string;
          logic_puzzle_id: number;
          created_at?: string;
        };
        Update: {
          platform_day?: string;
          logic_puzzle_id?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      api_rate_limits: {
        Row: {
          rate_key: string;
          window_start_ms: number;
          request_count: number;
          expires_at: string;
        };
        Insert: {
          rate_key: string;
          window_start_ms: number;
          request_count?: number;
          expires_at: string;
        };
        Update: {
          rate_key?: string;
          window_start_ms?: number;
          request_count?: number;
          expires_at?: string;
        };
        Relationships: [];
      };
      consumed_session_nonces: {
        Row: {
          nonce: string;
          user_id: string;
          game: string;
          consumed_at: string;
          expires_at: string;
        };
        Insert: {
          nonce: string;
          user_id: string;
          game: string;
          consumed_at?: string;
          expires_at: string;
        };
        Update: {
          nonce?: string;
          user_id?: string;
          game?: string;
          consumed_at?: string;
          expires_at?: string;
        };
        Relationships: [];
      };
      friend_challenges: {
        Row: {
          code: string;
          game: "speed_blitz" | "word_connections" | "sudoku" | "logic_grid";
          seed_or_puzzle_id: string;
          creator_user_id: string | null;
          creator_display_name: string;
          creator_score: number;
          creator_metrics: unknown;
          payload: unknown;
          created_at: string;
          expires_at: string;
        };
        Insert: {
          code: string;
          game: "speed_blitz" | "word_connections" | "sudoku" | "logic_grid";
          seed_or_puzzle_id: string;
          creator_user_id?: string | null;
          creator_display_name: string;
          creator_score: number;
          creator_metrics?: unknown;
          payload?: unknown;
          created_at?: string;
          expires_at: string;
        };
        Update: {
          code?: string;
          game?: "speed_blitz" | "word_connections" | "sudoku" | "logic_grid";
          seed_or_puzzle_id?: string;
          creator_user_id?: string | null;
          creator_display_name?: string;
          creator_score?: number;
          creator_metrics?: unknown;
          payload?: unknown;
          created_at?: string;
          expires_at?: string;
        };
        Relationships: [];
      };
      leagues: {
        Row: {
          id: string;
          name: string;
          invite_code: string;
          creator_user_id: string;
          max_members: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          invite_code: string;
          creator_user_id: string;
          max_members?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          invite_code?: string;
          creator_user_id?: string;
          max_members?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      league_members: {
        Row: {
          league_id: string;
          user_id: string;
          role: "owner" | "member";
          joined_at: string;
        };
        Insert: {
          league_id: string;
          user_id: string;
          role?: "owner" | "member";
          joined_at?: string;
        };
        Update: {
          league_id?: string;
          user_id?: string;
          role?: "owner" | "member";
          joined_at?: string;
        };
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          id: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          preferred_hour: number;
          timezone: string;
          daily_reminder_enabled: boolean;
          friday_blitz_enabled: boolean;
          last_daily_sent_date: string | null;
          last_friday_sent_date: string | null;
          failure_count: number;
          last_error_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          preferred_hour?: number;
          timezone?: string;
          daily_reminder_enabled?: boolean;
          friday_blitz_enabled?: boolean;
          last_daily_sent_date?: string | null;
          last_friday_sent_date?: string | null;
          failure_count?: number;
          last_error_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          endpoint?: string;
          p256dh?: string;
          auth?: string;
          preferred_hour?: number;
          timezone?: string;
          daily_reminder_enabled?: boolean;
          friday_blitz_enabled?: boolean;
          last_daily_sent_date?: string | null;
          last_friday_sent_date?: string | null;
          failure_count?: number;
          last_error_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      record_game_result: {
        Args: {
          p_user: string;
          p_game: string;
          p_platform_day: string;
          p_mode: string | null;
          p_payload: unknown;
          p_score: number;
        };
        Returns: {
          result_id: number;
          base_xp: number;
          xp_awarded: number;
          total_xp: number;
          streak: { current: number; best: number };
          new_milestones: number[];
          challenge_credited: boolean;
          new_achievements: string[];
          freezes_available?: number;
          freeze_used?: boolean;
        };
      };
      record_blitz_answer: {
        Args: {
          p_user: string;
          p_run_id: string;
          p_question_id: number;
          p_answer: string;
        };
        Returns: {
          correct: boolean;
          points: number;
          score: number;
          combo: number;
          max_combo: number;
        };
      };
      close_blitz_run: {
        Args: { p_user: string; p_run_id: string };
        Returns: {
          run_id: string;
          score: number;
          max_combo: number;
          correct: number;
          wrong: number;
          progression: {
            result_id: number;
            base_xp: number;
            xp_awarded: number;
            total_xp: number;
            streak: { current: number; best: number };
            new_milestones: number[];
            challenge_credited: boolean;
            new_achievements: string[];
            freezes_available?: number;
            freeze_used?: boolean;
          };
        };
      };
      get_leaderboard: {
        Args: {
          p_game: string;
          p_category: string | null;
          p_week_start: string | null;
        };
        Returns: Array<{
          userId: string;
          displayName: string;
          value: number;
          achievedAt: string | null;
        }>;
      };
      get_leaderboards_me: {
        Args: {
          p_user: string;
          p_week_start: string;
        };
        Returns: unknown;
      };
      import_local_progress: {
        Args: { p_user: string; p_payload: unknown };
        Returns: {
          imported_days: number;
          matrix_imported: boolean;
          streak: { current: number; best: number };
        };
      };
      draw_blitz_questions: {
        Args: {
          p_t1: number;
          p_t2: number;
          p_t3: number;
        };
        Returns: Array<{
          id: number;
          tier: number;
          payload: unknown;
        }>;
      };
      get_logic_catalog: {
        Args: {
          p_user_id: string | null;
        };
        Returns: Array<{
          id: number;
          size: number;
          title: string;
          solved: boolean;
        }>;
      };
      get_me_summary: {
        Args: {
          p_user: string;
          p_today: string;
        };
        Returns: unknown;
      };
      get_word_connections_next: {
        Args: {
          p_user_id: string | null;
          p_today: string;
          p_exclude_id: string | null;
        };
        Returns: unknown;
      };
      get_sudoku_solves: {
        Args: {
          p_user_id: string;
        };
        Returns: unknown;
      };
      get_daily_state: {
        Args: {
          p_user: string;
          p_today: string;
        };
        Returns: unknown;
      };
      get_blitz_state: {
        Args: {
          p_user: string;
          p_week_start: string;
          p_day_start: string;
          p_day_end: string;
        };
        Returns: unknown;
      };
      get_daily_logic_candidates: {
        Args: {
          p_size: number;
        };
        Returns: Array<{
          id: number;
          size: number;
          direct_clues: number;
        }>;
      };
      get_nback_state: {
        Args: {
          p_user_id: string;
        };
        Returns: unknown;
      };
      start_blitz_run: {
        Args: {
          p_user_id: string;
          p_week_start: string;
          p_day_start_utc: string;
          p_day_end_utc: string;
          p_max_runs?: number;
          p_t1?: number;
          p_t2?: number;
          p_t3?: number;
        };
        Returns: unknown;
      };
      get_or_pin_daily_logic: {
        Args: {
          p_platform_day: string;
          p_size: number;
          p_difficulty: string;
          p_rand: number;
        };
        Returns: Array<{
          id: number;
          size: number;
          payload: unknown;
        }>;
      };
      check_rate_limit: {
        Args: {
          p_key: string;
          p_max_requests: number;
          p_window_ms: number;
        };
        Returns: {
          allowed: boolean;
          remaining: number;
          reset_at_ms: number;
          retry_after_seconds: number;
        };
      };
      claim_session_nonce: {
        Args: {
          p_nonce: string;
          p_user_id: string;
          p_game: string;
          p_expires_at: string;
        };
        Returns: boolean;
      };
      release_session_nonce: {
        Args: {
          p_nonce: string;
          p_user_id: string;
        };
        Returns: undefined;
      };
      upsert_daily_draft: {
        Args: {
          p_user: string;
          p_platform_day: string;
          p_draft: unknown;
        };
        Returns: {
          saved: boolean;
        };
      };
      get_user_solved_puzzle_ids: {
        Args: {
          p_user: string;
          p_game: string;
        };
        Returns: Array<{
          puzzle_id: string;
        }>;
      };
      cleanup_expired_retention_rows: {
        Args: Record<string, never>;
        Returns: unknown;
      };
      create_friend_challenge: {
        Args: {
          p_code: string;
          p_game: string;
          p_seed_or_puzzle_id: string;
          p_creator_user_id: string | null;
          p_creator_display_name: string;
          p_creator_score: number;
          p_creator_metrics?: unknown;
          p_payload?: unknown;
          p_expires_at?: string;
        };
        Returns: unknown;
      };
      get_friend_challenge: {
        Args: {
          p_code: string;
        };
        Returns: unknown;
      };
      get_blitz_questions_by_ids: {
        Args: {
          p_ids: number[];
        };
        Returns: Array<{
          id: number;
          tier: number;
          payload: unknown;
        }>;
      };
      start_blitz_duel_run: {
        Args: {
          p_user_id: string;
          p_week_start: string;
          p_day_start_utc: string;
          p_day_end_utc: string;
          p_max_runs?: number;
          p_question_ids: number[];
        };
        Returns: unknown;
      };
      cleanup_expired_friend_challenges: {
        Args: Record<string, never>;
        Returns: number;
      };
      create_private_league: {
        Args: {
          p_user_id: string;
          p_name: string;
          p_invite_code: string;
        };
        Returns: unknown;
      };
      join_private_league: {
        Args: {
          p_user_id: string;
          p_invite_code: string;
        };
        Returns: unknown;
      };
      leave_private_league: {
        Args: {
          p_user_id: string;
          p_league_id: string;
        };
        Returns: unknown;
      };
      get_user_leagues: {
        Args: {
          p_user_id: string;
        };
        Returns: unknown;
      };
      get_league_leaderboards: {
        Args: {
          p_user_id: string;
          p_league_id: string;
          p_today: string;
          p_week_start: string;
        };
        Returns: unknown;
      };
      get_push_preferences: {
        Args: {
          p_user_id: string;
        };
        Returns: unknown;
      };
      upsert_push_subscription: {
        Args: {
          p_user_id: string;
          p_endpoint: string;
          p_p256dh: string;
          p_auth: string;
          p_preferred_hour: number;
          p_timezone: string;
          p_daily_enabled: boolean;
          p_friday_enabled: boolean;
        };
        Returns: unknown;
      };
      update_push_preferences: {
        Args: {
          p_user_id: string;
          p_preferred_hour: number;
          p_timezone: string;
          p_daily_enabled: boolean;
          p_friday_enabled: boolean;
        };
        Returns: unknown;
      };
      delete_push_subscription: {
        Args: {
          p_user_id: string;
          p_endpoint?: string | null;
        };
        Returns: unknown;
      };
      get_due_push_reminders: {
        Args: {
          p_riyadh_date: string;
          p_riyadh_hour: number;
          p_is_friday: boolean;
          p_limit?: number;
        };
        Returns: unknown;
      };
      record_push_delivery_outcomes: {
        Args: {
          p_outcomes: unknown;
        };
        Returns: unknown;
      };
    };
  };
};
