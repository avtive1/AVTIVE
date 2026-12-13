/**
 * TypeScript database schema aligned with the versioned SQL migrations in
 * supabase/migrations/202612090001_core_application_tables.sql.
 * Regenerate with Supabase CLI (`supabase gen types typescript`) after applying
 * approved migrations to verify exact live parity.
 */
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type TableDef<
  Row extends Record<string, unknown>,
  Insert extends Record<string, unknown>,
  Update extends Record<string, unknown>,
> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      profiles: TableDef<
        {
          id: string;
          name: string | null;
          title: string | null;
          about: string | null;
          avatar_url: string | null;
          cover_url: string | null;
          username_slug: string | null;
          is_public: boolean;
          organization: string | null;
          location: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id: string;
          name?: string | null;
          title?: string | null;
          about?: string | null;
          avatar_url?: string | null;
          cover_url?: string | null;
          username_slug?: string | null;
          is_public?: boolean;
          organization?: string | null;
          location?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          name?: string | null;
          title?: string | null;
          about?: string | null;
          avatar_url?: string | null;
          cover_url?: string | null;
          username_slug?: string | null;
          is_public?: boolean;
          organization?: string | null;
          location?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      contact_information: TableDef<
        {
          id: string;
          user_id: string;
          email: string | null;
          country_code: string | null;
          phone: string | null;
          address: string | null;
          website: string | null;
          additional_emails: Json;
          additional_phones: Json;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          email?: string | null;
          country_code?: string | null;
          phone?: string | null;
          address?: string | null;
          website?: string | null;
          additional_emails?: Json;
          additional_phones?: Json;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          email?: string | null;
          country_code?: string | null;
          phone?: string | null;
          address?: string | null;
          website?: string | null;
          additional_emails?: Json;
          additional_phones?: Json;
          created_at?: string;
          updated_at?: string;
        }
      >;
      social_links: TableDef<
        {
          id: string;
          user_id: string;
          platform: string;
          username: string;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          platform: string;
          username: string;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          platform?: string;
          username?: string;
          created_at?: string;
          updated_at?: string;
        }
      >;
      profile_expertise_skills: TableDef<
        {
          id: string;
          user_id: string;
          services: Json;
          portfolio_links: Json;
          cover_letter: string | null;
          skills: Json;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          services?: Json;
          portfolio_links?: Json;
          cover_letter?: string | null;
          skills?: Json;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          services?: Json;
          portfolio_links?: Json;
          cover_letter?: string | null;
          skills?: Json;
          created_at?: string;
          updated_at?: string;
        }
      >;
      user_settings: TableDef<
        {
          id: string;
          user_id: string;
          language: string;
          subscription_theme: string;
          vcard_theme: string;
          pending_connection_reminder_enabled: boolean;
          pending_connection_reminder_delay_minutes: number;
          active_workspace_id: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          language?: string;
          subscription_theme?: string;
          vcard_theme?: string;
          pending_connection_reminder_enabled?: boolean;
          pending_connection_reminder_delay_minutes?: number;
          active_workspace_id?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          language?: string;
          subscription_theme?: string;
          vcard_theme?: string;
          pending_connection_reminder_enabled?: boolean;
          pending_connection_reminder_delay_minutes?: number;
          active_workspace_id?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      user_entitlements: TableDef<
        {
          user_id: string;
          tier: string;
          created_at: string;
          updated_at: string;
        },
        {
          user_id: string;
          tier?: string;
          created_at?: string;
          updated_at?: string;
        },
        {
          user_id?: string;
          tier?: string;
          created_at?: string;
          updated_at?: string;
        }
      >;
      sharing_configs: TableDef<
        {
          id: string;
          user_id: string;
          qr_color: string;
          qr_style: string;
          qr_logo_url: string | null;
          badge_type: string;
          badge_fields: Json;
          badge_cta: string;
          vb_color: string;
          vb_fields: Json;
          vb_source: string;
          vb_image_url: string;
          sig_avatar_url: string | null;
          sig_banner_url: string | null;
          sig_link_url: string | null;
          sig_fields: Json;
          sig_disclaimer: string;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          qr_color?: string;
          qr_style?: string;
          qr_logo_url?: string | null;
          badge_type?: string;
          badge_fields?: Json;
          badge_cta?: string;
          vb_color?: string;
          vb_fields?: Json;
          vb_source?: string;
          vb_image_url?: string;
          sig_avatar_url?: string | null;
          sig_banner_url?: string | null;
          sig_link_url?: string | null;
          sig_fields?: Json;
          sig_disclaimer?: string;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          qr_color?: string;
          qr_style?: string;
          qr_logo_url?: string | null;
          badge_type?: string;
          badge_fields?: Json;
          badge_cta?: string;
          vb_color?: string;
          vb_fields?: Json;
          vb_source?: string;
          vb_image_url?: string;
          sig_avatar_url?: string | null;
          sig_banner_url?: string | null;
          sig_link_url?: string | null;
          sig_fields?: Json;
          sig_disclaimer?: string;
          created_at?: string;
          updated_at?: string;
        }
      >;
      company_profiles: TableDef<
        {
          id: string;
          user_id: string;
          company_name: string | null;
          website_url: string | null;
          title: string | null;
          description: string | null;
          logo_url: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          company_name?: string | null;
          website_url?: string | null;
          title?: string | null;
          description?: string | null;
          logo_url?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          company_name?: string | null;
          website_url?: string | null;
          title?: string | null;
          description?: string | null;
          logo_url?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      company_contacts: TableDef<
        {
          id: string;
          user_id: string;
          email: string | null;
          country_code: string | null;
          phone: string | null;
          address: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          email?: string | null;
          country_code?: string | null;
          phone?: string | null;
          address?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          email?: string | null;
          country_code?: string | null;
          phone?: string | null;
          address?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      company_social_links: TableDef<
        {
          id: string;
          user_id: string;
          platform: string;
          username: string;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          platform: string;
          username: string;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          platform?: string;
          username?: string;
          created_at?: string;
          updated_at?: string;
        }
      >;
      connections: TableDef<
        {
          id: string;
          user_id: string;
          workspace_id: string | null;
          contact_name: string;
          contact_title: string | null;
          contact_company: string | null;
          contact_email: string | null;
          contact_phone: string | null;
          contact_website: string | null;
          contact_handle: string | null;
          location: string | null;
          meeting_at: string;
          source: string;
          status: string;
          follow_up_status: string;
          notes: string | null;
          card_scan_image_path: string | null;
          dedupe_key: string | null;
          response_token_hash: string | null;
          responded_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          workspace_id?: string | null;
          contact_name: string;
          contact_title?: string | null;
          contact_company?: string | null;
          contact_email?: string | null;
          contact_phone?: string | null;
          contact_website?: string | null;
          contact_handle?: string | null;
          location?: string | null;
          meeting_at?: string;
          source: string;
          status?: string;
          follow_up_status?: string;
          notes?: string | null;
          card_scan_image_path?: string | null;
          dedupe_key?: string | null;
          response_token_hash?: string | null;
          responded_at?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          workspace_id?: string | null;
          contact_name?: string;
          contact_title?: string | null;
          contact_company?: string | null;
          contact_email?: string | null;
          contact_phone?: string | null;
          contact_website?: string | null;
          contact_handle?: string | null;
          location?: string | null;
          meeting_at?: string;
          source?: string;
          status?: string;
          follow_up_status?: string;
          notes?: string | null;
          card_scan_image_path?: string | null;
          dedupe_key?: string | null;
          response_token_hash?: string | null;
          responded_at?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      lead_capture_configs: TableDef<
        {
          id: string;
          user_id: string;
          enabled: boolean;
          header_text: string;
          disclaimer_text: string;
          button_text: string;
          fields: Json;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          enabled?: boolean;
          header_text?: string;
          disclaimer_text?: string;
          button_text?: string;
          fields?: Json;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          enabled?: boolean;
          header_text?: string;
          disclaimer_text?: string;
          button_text?: string;
          fields?: Json;
          created_at?: string;
          updated_at?: string;
        }
      >;
      lead_submissions: TableDef<
        {
          id: string;
          owner_user_id: string;
          connection_id: string | null;
          source: string;
          client_submission_id: string;
          visitor_name: string;
          visitor_email: string | null;
          visitor_phone: string | null;
          custom_fields: Json;
          communication_consent: boolean;
          opted_out_at: string | null;
          submitted_offline_at: string | null;
          created_at: string;
        },
        {
          id?: string;
          owner_user_id: string;
          connection_id?: string | null;
          source: string;
          client_submission_id: string;
          visitor_name: string;
          visitor_email?: string | null;
          visitor_phone?: string | null;
          custom_fields?: Json;
          communication_consent?: boolean;
          opted_out_at?: string | null;
          submitted_offline_at?: string | null;
          created_at?: string;
        },
        {
          id?: string;
          owner_user_id?: string;
          connection_id?: string | null;
          source?: string;
          client_submission_id?: string;
          visitor_name?: string;
          visitor_email?: string | null;
          visitor_phone?: string | null;
          custom_fields?: Json;
          communication_consent?: boolean;
          opted_out_at?: string | null;
          submitted_offline_at?: string | null;
          created_at?: string;
        }
      >;
      follow_up_configs: TableDef<
        {
          id: string;
          user_id: string;
          message_enabled: boolean;
          message_platform: string;
          message_from_header: string;
          message_body: string;
          message_cta: string;
          message_delay_minutes: number;
          message_extra_fields: Json;
          email_enabled: boolean;
          email_to: string;
          email_cc: string;
          email_subject: string;
          email_body: string;
          email_delay_minutes: number;
          email_extra_fields: Json;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          message_enabled?: boolean;
          message_platform?: string;
          message_from_header?: string;
          message_body?: string;
          message_cta?: string;
          message_delay_minutes?: number;
          message_extra_fields?: Json;
          email_enabled?: boolean;
          email_to?: string;
          email_cc?: string;
          email_subject?: string;
          email_body?: string;
          email_delay_minutes?: number;
          email_extra_fields?: Json;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          message_enabled?: boolean;
          message_platform?: string;
          message_from_header?: string;
          message_body?: string;
          message_cta?: string;
          message_delay_minutes?: number;
          message_extra_fields?: Json;
          email_enabled?: boolean;
          email_to?: string;
          email_cc?: string;
          email_subject?: string;
          email_body?: string;
          email_delay_minutes?: number;
          email_extra_fields?: Json;
          created_at?: string;
          updated_at?: string;
        }
      >;
      reminders: TableDef<
        {
          id: string;
          user_id: string;
          workspace_id: string | null;
          reminder_type: string;
          connection_id: string | null;
          person_name: string;
          title: string | null;
          remind_at: string;
          status: string;
          error_message: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          workspace_id?: string | null;
          reminder_type: string;
          connection_id?: string | null;
          person_name: string;
          title?: string | null;
          remind_at: string;
          status?: string;
          error_message?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          workspace_id?: string | null;
          reminder_type?: string;
          connection_id?: string | null;
          person_name?: string;
          title?: string | null;
          remind_at?: string;
          status?: string;
          error_message?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      scheduled_jobs: TableDef<
        {
          id: string;
          user_id: string;
          job_type: string;
          connection_id: string | null;
          lead_submission_id: string | null;
          reminder_id: string | null;
          idempotency_key: string;
          scheduled_for: string;
          status: string;
          attempts: number;
          last_error: string | null;
          payload: Json;
          processed_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          job_type: string;
          connection_id?: string | null;
          lead_submission_id?: string | null;
          reminder_id?: string | null;
          idempotency_key: string;
          scheduled_for: string;
          status?: string;
          attempts?: number;
          last_error?: string | null;
          payload?: Json;
          processed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          job_type?: string;
          connection_id?: string | null;
          lead_submission_id?: string | null;
          reminder_id?: string | null;
          idempotency_key?: string;
          scheduled_for?: string;
          status?: string;
          attempts?: number;
          last_error?: string | null;
          payload?: Json;
          processed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      notifications: TableDef<
        {
          id: string;
          user_id: string;
          type: string;
          title: string;
          body: string;
          connection_id: string | null;
          read_at: string | null;
          created_at: string;
        },
        {
          id?: string;
          user_id: string;
          type: string;
          title: string;
          body: string;
          connection_id?: string | null;
          read_at?: string | null;
          created_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          type?: string;
          title?: string;
          body?: string;
          connection_id?: string | null;
          read_at?: string | null;
          created_at?: string;
        }
      >;
      public_rate_limits: TableDef<
        {
          bucket_key: string;
          window_start: string;
          hit_count: number;
        },
        {
          bucket_key: string;
          window_start?: string;
          hit_count?: number;
        },
        {
          bucket_key?: string;
          window_start?: string;
          hit_count?: number;
        }
      >;
      meeting_notes: TableDef<
        {
          id: string;
          user_id: string;
          workspace_id: string | null;
          connection_id: string | null;
          title: string;
          meeting_date: string;
          raw_input: string;
          structured_notes: Json;
          provider_used: string | null;
          external_source: string | null;
          external_id: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          workspace_id?: string | null;
          connection_id?: string | null;
          title: string;
          meeting_date?: string;
          raw_input: string;
          structured_notes?: Json;
          provider_used?: string | null;
          external_source?: string | null;
          external_id?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          workspace_id?: string | null;
          connection_id?: string | null;
          title?: string;
          meeting_date?: string;
          raw_input?: string;
          structured_notes?: Json;
          provider_used?: string | null;
          external_source?: string | null;
          external_id?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      linked_accounts: TableDef<
        {
          id: string;
          user_id: string;
          provider: string;
          provider_account_id: string;
          account_handle: string | null;
          profile_url: string | null;
          status: string;
          connected_at: string;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          provider: string;
          provider_account_id: string;
          account_handle?: string | null;
          profile_url?: string | null;
          status?: string;
          connected_at?: string;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          provider?: string;
          provider_account_id?: string;
          account_handle?: string | null;
          profile_url?: string | null;
          status?: string;
          connected_at?: string;
          created_at?: string;
          updated_at?: string;
        }
      >;
      linked_account_secrets: TableDef<
        {
          id: string;
          linked_account_id: string;
          encrypted_access_token: string;
          encrypted_refresh_token: string | null;
          expires_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          linked_account_id: string;
          encrypted_access_token: string;
          encrypted_refresh_token?: string | null;
          expires_at?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          linked_account_id?: string;
          encrypted_access_token?: string;
          encrypted_refresh_token?: string | null;
          expires_at?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      workspaces: TableDef<
        {
          id: string;
          owner_user_id: string;
          name: string;
          slug: string;
          description: string | null;
          icon_url: string | null;
          is_personal: boolean;
          archived_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          owner_user_id: string;
          name: string;
          slug: string;
          description?: string | null;
          icon_url?: string | null;
          is_personal?: boolean;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          owner_user_id?: string;
          name?: string;
          slug?: string;
          description?: string | null;
          icon_url?: string | null;
          is_personal?: boolean;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      workspace_members: TableDef<
        {
          id: string;
          workspace_id: string;
          user_id: string;
          role: string;
          invited_by: string | null;
          joined_at: string;
        },
        {
          id?: string;
          workspace_id: string;
          user_id: string;
          role: string;
          invited_by?: string | null;
          joined_at?: string;
        },
        {
          id?: string;
          workspace_id?: string;
          user_id?: string;
          role?: string;
          invited_by?: string | null;
          joined_at?: string;
        }
      >;
      workspace_invitations: TableDef<
        {
          id: string;
          workspace_id: string;
          email: string;
          role: string;
          token_hash: string;
          invited_by: string;
          status: string;
          expires_at: string;
          responded_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          workspace_id: string;
          email: string;
          role: string;
          token_hash: string;
          invited_by: string;
          status?: string;
          expires_at: string;
          responded_at?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          workspace_id?: string;
          email?: string;
          role?: string;
          token_hash?: string;
          invited_by?: string;
          status?: string;
          expires_at?: string;
          responded_at?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
      workspace_cards: TableDef<
        {
          id: string;
          workspace_id: string;
          username_slug: string | null;
          is_public: boolean;
          name: string | null;
          title: string | null;
          organization: string | null;
          location: string | null;
          about: string | null;
          avatar_url: string | null;
          cover_url: string | null;
          vcard_theme: string;
          contact_email: string | null;
          contact_country_code: string | null;
          contact_phone: string | null;
          contact_address: string | null;
          contact_website: string | null;
          additional_emails: Json;
          additional_phones: Json;
          social_links: Json;
          services: Json;
          skills: Json;
          portfolio_links: Json;
          cover_letter: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          workspace_id: string;
          username_slug?: string | null;
          is_public?: boolean;
          name?: string | null;
          title?: string | null;
          organization?: string | null;
          location?: string | null;
          about?: string | null;
          avatar_url?: string | null;
          cover_url?: string | null;
          vcard_theme?: string;
          contact_email?: string | null;
          contact_country_code?: string | null;
          contact_phone?: string | null;
          contact_address?: string | null;
          contact_website?: string | null;
          additional_emails?: Json;
          additional_phones?: Json;
          social_links?: Json;
          services?: Json;
          skills?: Json;
          portfolio_links?: Json;
          cover_letter?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          workspace_id?: string;
          username_slug?: string | null;
          is_public?: boolean;
          name?: string | null;
          title?: string | null;
          organization?: string | null;
          location?: string | null;
          about?: string | null;
          avatar_url?: string | null;
          cover_url?: string | null;
          vcard_theme?: string;
          contact_email?: string | null;
          contact_country_code?: string | null;
          contact_phone?: string | null;
          contact_address?: string | null;
          contact_website?: string | null;
          additional_emails?: Json;
          additional_phones?: Json;
          social_links?: Json;
          services?: Json;
          skills?: Json;
          portfolio_links?: Json;
          cover_letter?: string | null;
          created_at?: string;
          updated_at?: string;
        }
      >;
    };
    Views: Record<string, never>;
    Functions: {
      get_public_card: {
        Args: { p_slug: string };
        Returns: Json;
      };
      submit_public_lead: {
        Args: {
          p_slug: string;
          p_rate_key: string;
          p_source: string;
          p_client_submission_id: string;
          p_visitor_name: string;
          p_visitor_email?: string | null;
          p_visitor_phone?: string | null;
          p_location?: string | null;
          p_custom_fields?: Json;
          p_communication_consent?: boolean;
          p_submitted_offline_at?: string | null;
          p_response_token_hash?: string | null;
        };
        Returns: Json;
      };
      get_connection_invite_summary: {
        Args: { p_token_hash: string };
        Returns: Json;
      };
      respond_to_connection: {
        Args: {
          p_token_hash: string;
          p_decision: string;
        };
        Returns: Json;
      };
      match_public_profile_from_card: {
        Args: {
          p_avtive_slug?: string | null;
          p_email?: string | null;
          p_phone?: string | null;
        };
        Returns: Json;
      };
      get_workspace_invitation_preview: {
        Args: { p_token_hash: string };
        Returns: Json;
      };
      respond_to_workspace_invitation: {
        Args: {
          p_token_hash: string;
          p_decision: string;
        };
        Returns: Json;
      };
      get_workspace_member_directory: {
        Args: { p_workspace_id: string };
        Returns: Json;
      };
      check_public_rate_limit: {
        Args: {
          p_bucket_key: string;
          p_max_hits?: number;
          p_window_seconds?: number;
        };
        Returns: Json;
      };
    };
  };
};
