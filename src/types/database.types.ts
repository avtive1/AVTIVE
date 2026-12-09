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
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          language?: string;
          subscription_theme?: string;
          vcard_theme?: string;
          created_at?: string;
          updated_at?: string;
        },
        {
          id?: string;
          user_id?: string;
          language?: string;
          subscription_theme?: string;
          vcard_theme?: string;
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
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
  };
};
