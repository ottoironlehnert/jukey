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
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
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
  public: {
    Tables: {
      bids: {
        Row: {
          amount_cents: number
          created_at: string
          id: string
          is_outbid: boolean
          queue_id: string
          user_id: string
        }
        Insert: {
          amount_cents: number
          created_at?: string
          id?: string
          is_outbid?: boolean
          queue_id: string
          user_id: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          id?: string
          is_outbid?: boolean
          queue_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bids_queue_id_fkey"
            columns: ["queue_id"]
            isOneToOne: false
            referencedRelation: "queue"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bids_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      player_tokens: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          label: string | null
          last_seen_at: string | null
          token_hash: string
          venue_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          label?: string | null
          last_seen_at?: string | null
          token_hash: string
          venue_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          label?: string | null
          last_seen_at?: string | null
          token_hash?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_tokens_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      pricing_audit: {
        Row: {
          base_cents: number
          computed_at: string
          day_mult: number
          final_cents: number
          id: string
          queue_mult: number
          time_mult: number
          venue_baseline: number
          venue_id: string
        }
        Insert: {
          base_cents: number
          computed_at?: string
          day_mult: number
          final_cents: number
          id?: string
          queue_mult: number
          time_mult: number
          venue_baseline: number
          venue_id: string
        }
        Update: {
          base_cents?: number
          computed_at?: string
          day_mult?: number
          final_cents?: number
          id?: string
          queue_mult?: number
          time_mult?: number
          venue_baseline?: number
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pricing_audit_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      processed_webhooks: {
        Row: {
          event_id: string
          event_type: string
          metadata: Json | null
          processed_at: string
        }
        Insert: {
          event_id: string
          event_type: string
          metadata?: Json | null
          processed_at?: string
        }
        Update: {
          event_id?: string
          event_type?: string
          metadata?: Json | null
          processed_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          credit_balance_cents: number
          display_name: string | null
          email: string
          id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          credit_balance_cents?: number
          display_name?: string | null
          email: string
          id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          credit_balance_cents?: number
          display_name?: string | null
          email?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      queue: {
        Row: {
          current_bid_cents: number
          finished_at: string | null
          id: string
          original_bid_cents: number
          queued_at: string
          song_id: string
          staff_code_id: string | null
          started_playing_at: string | null
          status: Database["public"]["Enums"]["queue_status"]
          user_id: string
          venue_id: string
        }
        Insert: {
          current_bid_cents: number
          finished_at?: string | null
          id?: string
          original_bid_cents: number
          queued_at?: string
          song_id: string
          staff_code_id?: string | null
          started_playing_at?: string | null
          status?: Database["public"]["Enums"]["queue_status"]
          user_id: string
          venue_id: string
        }
        Update: {
          current_bid_cents?: number
          finished_at?: string | null
          id?: string
          original_bid_cents?: number
          queued_at?: string
          song_id?: string
          staff_code_id?: string | null
          started_playing_at?: string | null
          status?: Database["public"]["Enums"]["queue_status"]
          user_id?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "queue_song_id_fkey"
            columns: ["song_id"]
            isOneToOne: false
            referencedRelation: "songs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "queue_staff_code_id_fkey"
            columns: ["staff_code_id"]
            isOneToOne: false
            referencedRelation: "staff_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "queue_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "queue_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      songs: {
        Row: {
          artist: string
          banned_globally: boolean
          created_at: string
          duration_seconds: number
          external_id: string
          id: string
          metadata: Json | null
          source: string
          thumbnail_url: string | null
          title: string
        }
        Insert: {
          artist: string
          banned_globally?: boolean
          created_at?: string
          duration_seconds: number
          external_id: string
          id?: string
          metadata?: Json | null
          source?: string
          thumbnail_url?: string | null
          title: string
        }
        Update: {
          artist?: string
          banned_globally?: boolean
          created_at?: string
          duration_seconds?: number
          external_id?: string
          id?: string
          metadata?: Json | null
          source?: string
          thumbnail_url?: string | null
          title?: string
        }
        Relationships: []
      }
      staff_codes: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          staff_name: string
          venue_id: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          staff_name: string
          venue_id: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          staff_name?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_codes_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      transactions: {
        Row: {
          amount_cents: number
          created_at: string
          id: string
          metadata: Json | null
          queue_id: string | null
          stripe_payment_intent_id: string | null
          stripe_transfer_id: string | null
          type: Database["public"]["Enums"]["transaction_type"]
          user_id: string | null
          venue_id: string | null
        }
        Insert: {
          amount_cents: number
          created_at?: string
          id?: string
          metadata?: Json | null
          queue_id?: string | null
          stripe_payment_intent_id?: string | null
          stripe_transfer_id?: string | null
          type: Database["public"]["Enums"]["transaction_type"]
          user_id?: string | null
          venue_id?: string | null
        }
        Update: {
          amount_cents?: number
          created_at?: string
          id?: string
          metadata?: Json | null
          queue_id?: string | null
          stripe_payment_intent_id?: string | null
          stripe_transfer_id?: string | null
          type?: Database["public"]["Enums"]["transaction_type"]
          user_id?: string | null
          venue_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "transactions_queue_id_fkey"
            columns: ["queue_id"]
            isOneToOne: false
            referencedRelation: "queue"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_artist_blocklist: {
        Row: {
          artist: string
          blocked_at: string
          venue_id: string
        }
        Insert: {
          artist: string
          blocked_at?: string
          venue_id: string
        }
        Update: {
          artist?: string
          blocked_at?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_artist_blocklist_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_payouts: {
        Row: {
          created_at: string
          fees_cents: number
          gross_cents: number
          id: string
          licensing_cents: number
          paid_at: string | null
          period_end: string
          period_start: string
          platform_share_cents: number
          staff_kickback_cents: number
          status: Database["public"]["Enums"]["payout_status"]
          stripe_transfer_id: string | null
          venue_id: string
          venue_share_cents: number
        }
        Insert: {
          created_at?: string
          fees_cents: number
          gross_cents: number
          id?: string
          licensing_cents: number
          paid_at?: string | null
          period_end: string
          period_start: string
          platform_share_cents: number
          staff_kickback_cents: number
          status?: Database["public"]["Enums"]["payout_status"]
          stripe_transfer_id?: string | null
          venue_id: string
          venue_share_cents: number
        }
        Update: {
          created_at?: string
          fees_cents?: number
          gross_cents?: number
          id?: string
          licensing_cents?: number
          paid_at?: string | null
          period_end?: string
          period_start?: string
          platform_share_cents?: number
          staff_kickback_cents?: number
          status?: Database["public"]["Enums"]["payout_status"]
          stripe_transfer_id?: string | null
          venue_id?: string
          venue_share_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "venue_payouts_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_player_status: {
        Row: {
          current_queue_id: string | null
          last_heartbeat_at: string
          player_token_id: string | null
          state: string
          updated_at: string
          venue_id: string
        }
        Insert: {
          current_queue_id?: string | null
          last_heartbeat_at?: string
          player_token_id?: string | null
          state?: string
          updated_at?: string
          venue_id: string
        }
        Update: {
          current_queue_id?: string | null
          last_heartbeat_at?: string
          player_token_id?: string | null
          state?: string
          updated_at?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_player_status_current_queue_id_fkey"
            columns: ["current_queue_id"]
            isOneToOne: false
            referencedRelation: "queue"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_player_status_player_token_id_fkey"
            columns: ["player_token_id"]
            isOneToOne: false
            referencedRelation: "player_tokens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_player_status_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: true
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_song_blocklist: {
        Row: {
          blocked_at: string
          blocked_by: string | null
          reason: string | null
          song_id: string
          venue_id: string
        }
        Insert: {
          blocked_at?: string
          blocked_by?: string | null
          reason?: string | null
          song_id: string
          venue_id: string
        }
        Update: {
          blocked_at?: string
          blocked_by?: string | null
          reason?: string | null
          song_id?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_song_blocklist_blocked_by_fkey"
            columns: ["blocked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_song_blocklist_song_id_fkey"
            columns: ["song_id"]
            isOneToOne: false
            referencedRelation: "songs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_song_blocklist_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_users: {
        Row: {
          created_at: string
          role: Database["public"]["Enums"]["venue_role"]
          user_id: string
          venue_id: string
        }
        Insert: {
          created_at?: string
          role?: Database["public"]["Enums"]["venue_role"]
          user_id: string
          venue_id: string
        }
        Update: {
          created_at?: string
          role?: Database["public"]["Enums"]["venue_role"]
          user_id?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_users_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_users_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venues: {
        Row: {
          address: string | null
          base_price_cents: number
          city: string
          country: string
          created_at: string
          id: string
          is_active: boolean
          is_pilot: boolean
          join_code: string
          learned_multiplier: number
          max_bid_cents: number
          name: string
          opening_hours: Json | null
          pilot_ends_at: string | null
          rev_share_bartender: number
          rev_share_venue: number
          slug: string
          stripe_connect_account_id: string | null
          timezone: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          base_price_cents?: number
          city?: string
          country?: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_pilot?: boolean
          join_code?: string
          learned_multiplier?: number
          max_bid_cents?: number
          name: string
          opening_hours?: Json | null
          pilot_ends_at?: string | null
          rev_share_bartender?: number
          rev_share_venue?: number
          slug: string
          stripe_connect_account_id?: string | null
          timezone?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          base_price_cents?: number
          city?: string
          country?: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_pilot?: boolean
          join_code?: string
          learned_multiplier?: number
          max_bid_cents?: number
          name?: string
          opening_hours?: Json | null
          pilot_ends_at?: string | null
          rev_share_bartender?: number
          rev_share_venue?: number
          slug?: string
          stripe_connect_account_id?: string | null
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_block_song: {
        Args: {
          p_blocked_by?: string
          p_reason?: string
          p_song_id: string
          p_venue_id: string
        }
        Returns: Json
      }
      admin_refund: {
        Args: {
          p_amount_cents: number
          p_queue_id?: string
          p_reason: string
          p_user_id: string
        }
        Returns: Json
      }
      admin_skip_queue: {
        Args: { p_queue_id: string; p_reason?: string; p_venue_id: string }
        Returns: Json
      }
      claim_next_queue: { Args: { p_venue_id: string }; Returns: Json }
      claim_venue: { Args: { p_code: string }; Returns: Json }
      complete_playing: {
        Args: { p_queue_id: string; p_venue_id: string }
        Returns: Json
      }
      compute_payout: {
        Args: {
          p_period_end: string
          p_period_start: string
          p_venue_id: string
        }
        Returns: Json
      }
      create_payout: {
        Args: {
          p_period_end: string
          p_period_start: string
          p_venue_id: string
        }
        Returns: Json
      }
      gen_join_code: { Args: never; Returns: string }
      generate_player_token: {
        Args: { p_label?: string; p_venue_id: string }
        Returns: string
      }
      grant_credits: {
        Args: {
          p_amount_cents: number
          p_payment_intent: string
          p_user_id: string
        }
        Returns: Json
      }
      heartbeat_player: {
        Args: {
          p_current_queue_id?: string
          p_state: string
          p_token_id: string
        }
        Returns: Json
      }
      mark_payout_paid: {
        Args: { p_payout_id: string; p_stripe_transfer_id?: string }
        Returns: Json
      }
      mark_webhook_processed: {
        Args: { p_event_id: string; p_event_type: string; p_metadata?: Json }
        Returns: Json
      }
      money_summary: {
        Args: { p_period_end: string; p_period_start: string }
        Returns: Json
      }
      place_bid: {
        Args: {
          p_bid_cents: number
          p_min_required: number
          p_song_external_id: string
          p_staff_code?: string
          p_user_id: string
          p_venue_id: string
        }
        Returns: Json
      }
      reconcile_user_balance: { Args: { p_user_id: string }; Returns: Json }
      regenerate_join_code: { Args: { p_venue_id: string }; Returns: string }
      revoke_player_token: { Args: { p_token_id: string }; Returns: Json }
      skip_playing: {
        Args: { p_queue_id: string; p_venue_id: string }
        Returns: Json
      }
      stale_player_venues: {
        Args: { p_threshold?: string }
        Returns: {
          current_queue_id: string
          last_heartbeat_at: string
          name: string
          opening_hours: Json
          slug: string
          state: string
          timezone: string
          venue_id: string
        }[]
      }
      user_is_venue_member: { Args: { p_venue_id: string }; Returns: boolean }
      validate_player_token: {
        Args: { p_token: string }
        Returns: {
          token_id: string
          venue_id: string
        }[]
      }
    }
    Enums: {
      payout_status: "pending" | "processing" | "paid" | "failed"
      queue_status:
        | "queued"
        | "playing"
        | "played"
        | "skipped"
        | "cancelled"
        | "refunded"
      transaction_type:
        | "credit_purchase"
        | "bid_spend"
        | "outbid_refund"
        | "admin_refund"
        | "venue_payout"
        | "staff_kickback"
      venue_role: "owner" | "manager" | "staff"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  storage: {
    Tables: {
      buckets: {
        Row: {
          allowed_mime_types: string[] | null
          avif_autodetection: boolean | null
          created_at: string | null
          file_size_limit: number | null
          id: string
          name: string
          owner: string | null
          owner_id: string | null
          public: boolean | null
          type: Database["storage"]["Enums"]["buckettype"]
          updated_at: string | null
        }
        Insert: {
          allowed_mime_types?: string[] | null
          avif_autodetection?: boolean | null
          created_at?: string | null
          file_size_limit?: number | null
          id: string
          name: string
          owner?: string | null
          owner_id?: string | null
          public?: boolean | null
          type?: Database["storage"]["Enums"]["buckettype"]
          updated_at?: string | null
        }
        Update: {
          allowed_mime_types?: string[] | null
          avif_autodetection?: boolean | null
          created_at?: string | null
          file_size_limit?: number | null
          id?: string
          name?: string
          owner?: string | null
          owner_id?: string | null
          public?: boolean | null
          type?: Database["storage"]["Enums"]["buckettype"]
          updated_at?: string | null
        }
        Relationships: []
      }
      buckets_analytics: {
        Row: {
          created_at: string
          deleted_at: string | null
          format: string
          id: string
          name: string
          type: Database["storage"]["Enums"]["buckettype"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          format?: string
          id?: string
          name: string
          type?: Database["storage"]["Enums"]["buckettype"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          format?: string
          id?: string
          name?: string
          type?: Database["storage"]["Enums"]["buckettype"]
          updated_at?: string
        }
        Relationships: []
      }
      buckets_vectors: {
        Row: {
          created_at: string
          id: string
          type: Database["storage"]["Enums"]["buckettype"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          id: string
          type?: Database["storage"]["Enums"]["buckettype"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          type?: Database["storage"]["Enums"]["buckettype"]
          updated_at?: string
        }
        Relationships: []
      }
      migrations: {
        Row: {
          executed_at: string | null
          hash: string
          id: number
          name: string
        }
        Insert: {
          executed_at?: string | null
          hash: string
          id: number
          name: string
        }
        Update: {
          executed_at?: string | null
          hash?: string
          id?: number
          name?: string
        }
        Relationships: []
      }
      objects: {
        Row: {
          bucket_id: string | null
          created_at: string | null
          id: string
          last_accessed_at: string | null
          metadata: Json | null
          name: string | null
          owner: string | null
          owner_id: string | null
          path_tokens: string[] | null
          updated_at: string | null
          user_metadata: Json | null
          version: string | null
        }
        Insert: {
          bucket_id?: string | null
          created_at?: string | null
          id?: string
          last_accessed_at?: string | null
          metadata?: Json | null
          name?: string | null
          owner?: string | null
          owner_id?: string | null
          path_tokens?: string[] | null
          updated_at?: string | null
          user_metadata?: Json | null
          version?: string | null
        }
        Update: {
          bucket_id?: string | null
          created_at?: string | null
          id?: string
          last_accessed_at?: string | null
          metadata?: Json | null
          name?: string | null
          owner?: string | null
          owner_id?: string | null
          path_tokens?: string[] | null
          updated_at?: string | null
          user_metadata?: Json | null
          version?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "objects_bucketId_fkey"
            columns: ["bucket_id"]
            isOneToOne: false
            referencedRelation: "buckets"
            referencedColumns: ["id"]
          },
        ]
      }
      s3_multipart_uploads: {
        Row: {
          bucket_id: string
          created_at: string
          id: string
          in_progress_size: number
          key: string
          metadata: Json | null
          owner_id: string | null
          upload_signature: string
          user_metadata: Json | null
          version: string
        }
        Insert: {
          bucket_id: string
          created_at?: string
          id: string
          in_progress_size?: number
          key: string
          metadata?: Json | null
          owner_id?: string | null
          upload_signature: string
          user_metadata?: Json | null
          version: string
        }
        Update: {
          bucket_id?: string
          created_at?: string
          id?: string
          in_progress_size?: number
          key?: string
          metadata?: Json | null
          owner_id?: string | null
          upload_signature?: string
          user_metadata?: Json | null
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "s3_multipart_uploads_bucket_id_fkey"
            columns: ["bucket_id"]
            isOneToOne: false
            referencedRelation: "buckets"
            referencedColumns: ["id"]
          },
        ]
      }
      s3_multipart_uploads_parts: {
        Row: {
          bucket_id: string
          created_at: string
          etag: string
          id: string
          key: string
          owner_id: string | null
          part_number: number
          size: number
          upload_id: string
          version: string
        }
        Insert: {
          bucket_id: string
          created_at?: string
          etag: string
          id?: string
          key: string
          owner_id?: string | null
          part_number: number
          size?: number
          upload_id: string
          version: string
        }
        Update: {
          bucket_id?: string
          created_at?: string
          etag?: string
          id?: string
          key?: string
          owner_id?: string | null
          part_number?: number
          size?: number
          upload_id?: string
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "s3_multipart_uploads_parts_bucket_id_fkey"
            columns: ["bucket_id"]
            isOneToOne: false
            referencedRelation: "buckets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "s3_multipart_uploads_parts_upload_id_fkey"
            columns: ["upload_id"]
            isOneToOne: false
            referencedRelation: "s3_multipart_uploads"
            referencedColumns: ["id"]
          },
        ]
      }
      vector_indexes: {
        Row: {
          bucket_id: string
          created_at: string
          data_type: string
          dimension: number
          distance_metric: string
          id: string
          metadata_configuration: Json | null
          name: string
          updated_at: string
        }
        Insert: {
          bucket_id: string
          created_at?: string
          data_type: string
          dimension: number
          distance_metric: string
          id?: string
          metadata_configuration?: Json | null
          name: string
          updated_at?: string
        }
        Update: {
          bucket_id?: string
          created_at?: string
          data_type?: string
          dimension?: number
          distance_metric?: string
          id?: string
          metadata_configuration?: Json | null
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "vector_indexes_bucket_id_fkey"
            columns: ["bucket_id"]
            isOneToOne: false
            referencedRelation: "buckets_vectors"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      allow_any_operation: {
        Args: { expected_operations: string[] }
        Returns: boolean
      }
      allow_only_operation: {
        Args: { expected_operation: string }
        Returns: boolean
      }
      can_insert_object: {
        Args: { bucketid: string; metadata: Json; name: string; owner: string }
        Returns: undefined
      }
      extension: { Args: { name: string }; Returns: string }
      filename: { Args: { name: string }; Returns: string }
      foldername: { Args: { name: string }; Returns: string[] }
      get_common_prefix: {
        Args: { p_delimiter: string; p_key: string; p_prefix: string }
        Returns: string
      }
      get_size_by_bucket: {
        Args: never
        Returns: {
          bucket_id: string
          size: number
        }[]
      }
      list_multipart_uploads_with_delimiter: {
        Args: {
          bucket_id: string
          delimiter_param: string
          max_keys?: number
          next_key_token?: string
          next_upload_token?: string
          prefix_param: string
        }
        Returns: {
          created_at: string
          id: string
          key: string
        }[]
      }
      list_objects_with_delimiter: {
        Args: {
          _bucket_id: string
          delimiter_param: string
          max_keys?: number
          next_token?: string
          prefix_param: string
          sort_order?: string
          start_after?: string
        }
        Returns: {
          created_at: string
          id: string
          last_accessed_at: string
          metadata: Json
          name: string
          updated_at: string
        }[]
      }
      operation: { Args: never; Returns: string }
      search: {
        Args: {
          bucketname: string
          levels?: number
          limits?: number
          offsets?: number
          prefix: string
          search?: string
          sortcolumn?: string
          sortorder?: string
        }
        Returns: {
          created_at: string
          id: string
          last_accessed_at: string
          metadata: Json
          name: string
          updated_at: string
        }[]
      }
      search_by_timestamp: {
        Args: {
          p_bucket_id: string
          p_level: number
          p_limit: number
          p_prefix: string
          p_sort_column: string
          p_sort_column_after: string
          p_sort_order: string
          p_start_after: string
        }
        Returns: {
          created_at: string
          id: string
          key: string
          last_accessed_at: string
          metadata: Json
          name: string
          updated_at: string
        }[]
      }
      search_v2: {
        Args: {
          bucket_name: string
          levels?: number
          limits?: number
          prefix: string
          sort_column?: string
          sort_column_after?: string
          sort_order?: string
          start_after?: string
        }
        Returns: {
          created_at: string
          id: string
          key: string
          last_accessed_at: string
          metadata: Json
          name: string
          updated_at: string
        }[]
      }
    }
    Enums: {
      buckettype: "STANDARD" | "ANALYTICS" | "VECTOR"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      payout_status: ["pending", "processing", "paid", "failed"],
      queue_status: [
        "queued",
        "playing",
        "played",
        "skipped",
        "cancelled",
        "refunded",
      ],
      transaction_type: [
        "credit_purchase",
        "bid_spend",
        "outbid_refund",
        "admin_refund",
        "venue_payout",
        "staff_kickback",
      ],
      venue_role: ["owner", "manager", "staff"],
    },
  },
  storage: {
    Enums: {
      buckettype: ["STANDARD", "ANALYTICS", "VECTOR"],
    },
  },
} as const
