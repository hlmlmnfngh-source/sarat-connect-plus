export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

// Generated from the live Speeds database on 2026-12-01 with the Supabase
// type generator, plus the objects added by the pending migrations
// 20261130200000 (seller_subscriptions, orders.commission_rate,
// services.featured_rank), 20261201000000 (order_status 'revision') and
// 20261201000100 (contact_messages). Regenerate after applying migrations.
export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      categories: {
        Row: {
          created_at: string
          icon: string | null
          id: string
          name_ar: string
          name_en: string
          parent_id: string | null
          services_count: number | null
          slug: string
          sort_order: number | null
        }
        Insert: {
          created_at?: string
          icon?: string | null
          id?: string
          name_ar: string
          name_en: string
          parent_id?: string | null
          services_count?: number | null
          slug: string
          sort_order?: number | null
        }
        Update: {
          created_at?: string
          icon?: string | null
          id?: string
          name_ar?: string
          name_en?: string
          parent_id?: string | null
          services_count?: number | null
          slug?: string
          sort_order?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_messages: {
        Row: {
          created_at: string
          email: string
          id: string
          message: string
          name: string
          subject: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          message: string
          name: string
          subject?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          message?: string
          name?: string
          subject?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      conversations: {
        Row: {
          created_at: string
          id: string
          last_message: string | null
          last_message_at: string | null
          user_a: string
          user_b: string
        }
        Insert: {
          created_at?: string
          id?: string
          last_message?: string | null
          last_message_at?: string | null
          user_a: string
          user_b: string
        }
        Update: {
          created_at?: string
          id?: string
          last_message?: string | null
          last_message_at?: string | null
          user_a?: string
          user_b?: string
        }
        Relationships: []
      }
      favorites: {
        Row: {
          collection_name: string | null
          created_at: string
          id: string
          service_id: string
          user_id: string
        }
        Insert: {
          collection_name?: string | null
          created_at?: string
          id?: string
          service_id: string
          user_id: string
        }
        Update: {
          collection_name?: string | null
          created_at?: string
          id?: string
          service_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorites_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          attachments: string[] | null
          content: string
          conversation_id: string
          created_at: string
          id: string
          is_read: boolean | null
          receiver_id: string
          sender_id: string
        }
        Insert: {
          attachments?: string[] | null
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          is_read?: boolean | null
          receiver_id: string
          sender_id: string
        }
        Update: {
          attachments?: string[] | null
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          is_read?: boolean | null
          receiver_id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          is_read: boolean | null
          link: string | null
          message: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_read?: boolean | null
          link?: string | null
          message?: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_read?: boolean | null
          link?: string | null
          message?: string | null
          title?: string
          type?: Database["public"]["Enums"]["notification_type"]
          user_id?: string
        }
        Relationships: []
      }
      order_deliveries: {
        Row: {
          attachments: string[] | null
          created_at: string
          id: string
          message: string
          order_id: string
          seller_id: string
        }
        Insert: {
          attachments?: string[] | null
          created_at?: string
          id?: string
          message: string
          order_id: string
          seller_id: string
        }
        Update: {
          attachments?: string[] | null
          created_at?: string
          id?: string
          message?: string
          order_id?: string
          seller_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_deliveries_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_revisions: {
        Row: {
          created_at: string
          id: string
          message: string
          order_id: string
          requested_by: string
        }
        Insert: {
          created_at?: string
          id?: string
          message: string
          order_id: string
          requested_by: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          order_id?: string
          requested_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_revisions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          buyer_id: string
          commission_rate: number
          completed_at: string | null
          created_at: string
          deadline: string | null
          delivered_at: string | null
          id: string
          package_type: Database["public"]["Enums"]["package_type"] | null
          paid_at: string | null
          price: number
          project_id: string | null
          refunded_at: string | null
          requirements: string | null
          seller_id: string
          service_id: string | null
          status: Database["public"]["Enums"]["order_status"]
          stripe_payment_intent_id: string | null
          stripe_refund_id: string | null
          stripe_session_id: string | null
          updated_at: string
        }
        Insert: {
          buyer_id: string
          commission_rate?: number
          completed_at?: string | null
          created_at?: string
          deadline?: string | null
          delivered_at?: string | null
          id?: string
          package_type?: Database["public"]["Enums"]["package_type"] | null
          paid_at?: string | null
          price: number
          project_id?: string | null
          refunded_at?: string | null
          requirements?: string | null
          seller_id: string
          service_id?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          stripe_payment_intent_id?: string | null
          stripe_refund_id?: string | null
          stripe_session_id?: string | null
          updated_at?: string
        }
        Update: {
          buyer_id?: string
          commission_rate?: number
          completed_at?: string | null
          created_at?: string
          deadline?: string | null
          delivered_at?: string | null
          id?: string
          package_type?: Database["public"]["Enums"]["package_type"] | null
          paid_at?: string | null
          price?: number
          project_id?: string | null
          refunded_at?: string | null
          requirements?: string | null
          seller_id?: string
          service_id?: string | null
          status?: Database["public"]["Enums"]["order_status"]
          stripe_payment_intent_id?: string | null
          stripe_refund_id?: string | null
          stripe_session_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          account_type: Database["public"]["Enums"]["account_type"] | null
          avatar_url: string | null
          bio: string | null
          cover_url: string | null
          created_at: string
          email_verified: boolean
          full_name: string | null
          id: string
          identity_document_path: string | null
          is_verified: boolean | null
          languages: string[] | null
          portfolio_samples: string[]
          rating: number | null
          response_time_hours: number | null
          reviews_count: number | null
          seller_level: Database["public"]["Enums"]["seller_level"] | null
          skills: string[] | null
          stripe_account_id: string | null
          stripe_charges_enabled: boolean
          stripe_onboarded: boolean
          stripe_payouts_enabled: boolean
          total_earnings: number | null
          total_orders: number | null
          updated_at: string
          username: string | null
          verification_notes: string | null
          verification_reviewed_at: string | null
          verification_status: string
          verification_submitted_at: string | null
          years_experience: number | null
        }
        Insert: {
          account_type?: Database["public"]["Enums"]["account_type"] | null
          avatar_url?: string | null
          bio?: string | null
          cover_url?: string | null
          created_at?: string
          email_verified?: boolean
          full_name?: string | null
          id: string
          identity_document_path?: string | null
          is_verified?: boolean | null
          languages?: string[] | null
          portfolio_samples?: string[]
          rating?: number | null
          response_time_hours?: number | null
          reviews_count?: number | null
          seller_level?: Database["public"]["Enums"]["seller_level"] | null
          skills?: string[] | null
          stripe_account_id?: string | null
          stripe_charges_enabled?: boolean
          stripe_onboarded?: boolean
          stripe_payouts_enabled?: boolean
          total_earnings?: number | null
          total_orders?: number | null
          updated_at?: string
          username?: string | null
          verification_notes?: string | null
          verification_reviewed_at?: string | null
          verification_status?: string
          verification_submitted_at?: string | null
          years_experience?: number | null
        }
        Update: {
          account_type?: Database["public"]["Enums"]["account_type"] | null
          avatar_url?: string | null
          bio?: string | null
          cover_url?: string | null
          created_at?: string
          email_verified?: boolean
          full_name?: string | null
          id?: string
          identity_document_path?: string | null
          is_verified?: boolean | null
          languages?: string[] | null
          portfolio_samples?: string[]
          rating?: number | null
          response_time_hours?: number | null
          reviews_count?: number | null
          seller_level?: Database["public"]["Enums"]["seller_level"] | null
          skills?: string[] | null
          stripe_account_id?: string | null
          stripe_charges_enabled?: boolean
          stripe_onboarded?: boolean
          stripe_payouts_enabled?: boolean
          total_earnings?: number | null
          total_orders?: number | null
          updated_at?: string
          username?: string | null
          verification_notes?: string | null
          verification_reviewed_at?: string | null
          verification_status?: string
          verification_submitted_at?: string | null
          years_experience?: number | null
        }
        Relationships: []
      }
      projects: {
        Row: {
          attachments: string[] | null
          budget_max: number
          budget_min: number
          buyer_id: string
          category_id: string | null
          created_at: string
          deadline_days: number
          description: string
          id: string
          proposals_count: number | null
          skills_required: string[] | null
          status: Database["public"]["Enums"]["project_status"]
          title: string
          updated_at: string
          views: number | null
        }
        Insert: {
          attachments?: string[] | null
          budget_max: number
          budget_min: number
          buyer_id: string
          category_id?: string | null
          created_at?: string
          deadline_days: number
          description: string
          id?: string
          proposals_count?: number | null
          skills_required?: string[] | null
          status?: Database["public"]["Enums"]["project_status"]
          title: string
          updated_at?: string
          views?: number | null
        }
        Update: {
          attachments?: string[] | null
          budget_max?: number
          budget_min?: number
          buyer_id?: string
          category_id?: string | null
          created_at?: string
          deadline_days?: number
          description?: string
          id?: string
          proposals_count?: number | null
          skills_required?: string[] | null
          status?: Database["public"]["Enums"]["project_status"]
          title?: string
          updated_at?: string
          views?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "projects_buyer_id_fkey"
            columns: ["buyer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      proposals: {
        Row: {
          cover_letter: string
          created_at: string
          delivery_days: number
          freelancer_id: string
          id: string
          portfolio_samples: string[] | null
          price: number
          project_id: string
          status: Database["public"]["Enums"]["proposal_status"]
          updated_at: string
        }
        Insert: {
          cover_letter: string
          created_at?: string
          delivery_days: number
          freelancer_id: string
          id?: string
          portfolio_samples?: string[] | null
          price: number
          project_id: string
          status?: Database["public"]["Enums"]["proposal_status"]
          updated_at?: string
        }
        Update: {
          cover_letter?: string
          created_at?: string
          delivery_days?: number
          freelancer_id?: string
          id?: string
          portfolio_samples?: string[] | null
          price?: number
          project_id?: string
          status?: Database["public"]["Enums"]["proposal_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "proposals_freelancer_id_fkey"
            columns: ["freelancer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          comment: string | null
          created_at: string
          id: string
          order_id: string
          rating: number
          review_type: string
          reviewee_id: string
          reviewer_id: string
        }
        Insert: {
          comment?: string | null
          created_at?: string
          id?: string
          order_id: string
          rating: number
          review_type: string
          reviewee_id: string
          reviewer_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          id?: string
          order_id?: string
          rating?: number
          review_type?: string
          reviewee_id?: string
          reviewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      seller_subscriptions: {
        Row: {
          cancel_at_period_end: boolean
          created_at: string
          current_period_end: string | null
          plan: string
          status: string
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          plan?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          plan?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      service_packages: {
        Row: {
          created_at: string
          delivery_days: number
          description: string | null
          features: string[] | null
          id: string
          package_type: Database["public"]["Enums"]["package_type"]
          price: number
          revisions: number | null
          service_id: string
          title: string
        }
        Insert: {
          created_at?: string
          delivery_days: number
          description?: string | null
          features?: string[] | null
          id?: string
          package_type: Database["public"]["Enums"]["package_type"]
          price: number
          revisions?: number | null
          service_id: string
          title: string
        }
        Update: {
          created_at?: string
          delivery_days?: number
          description?: string | null
          features?: string[] | null
          id?: string
          package_type?: Database["public"]["Enums"]["package_type"]
          price?: number
          revisions?: number | null
          service_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_packages_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      services: {
        Row: {
          category_id: string | null
          created_at: string
          delivery_days: number
          description: string
          featured_rank: number
          features: string[] | null
          gallery_images: string[] | null
          id: string
          is_quick: boolean | null
          moderation_note: string | null
          orders_count: number | null
          price: number
          rating: number | null
          reviewed_at: string | null
          reviewed_by: string | null
          reviews_count: number | null
          revisions: number | null
          seller_id: string
          status: Database["public"]["Enums"]["service_status"]
          tags: string[] | null
          title: string
          updated_at: string
          views: number | null
        }
        Insert: {
          category_id?: string | null
          created_at?: string
          delivery_days?: number
          description: string
          featured_rank?: number
          features?: string[] | null
          gallery_images?: string[] | null
          id?: string
          is_quick?: boolean | null
          moderation_note?: string | null
          orders_count?: number | null
          price: number
          rating?: number | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviews_count?: number | null
          revisions?: number | null
          seller_id: string
          status?: Database["public"]["Enums"]["service_status"]
          tags?: string[] | null
          title: string
          updated_at?: string
          views?: number | null
        }
        Update: {
          category_id?: string | null
          created_at?: string
          delivery_days?: number
          description?: string
          featured_rank?: number
          features?: string[] | null
          gallery_images?: string[] | null
          id?: string
          is_quick?: boolean | null
          moderation_note?: string | null
          orders_count?: number | null
          price?: number
          rating?: number | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          reviews_count?: number | null
          revisions?: number | null
          seller_id?: string
          status?: Database["public"]["Enums"]["service_status"]
          tags?: string[] | null
          title?: string
          updated_at?: string
          views?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "services_seller_id_fkey"
            columns: ["seller_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "services_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      store_categories: {
        Row: {
          created_at: string
          icon: string | null
          id: string
          image_url: string | null
          is_active: boolean
          name: string
          parent_id: string | null
          slug: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          icon?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          name: string
          parent_id?: string | null
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          icon?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          name?: string
          parent_id?: string | null
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "store_categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "store_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      store_orders: {
        Row: {
          address: string
          admin_note: string | null
          city: string
          cost_total: number
          country: string
          created_at: string
          currency: string
          customer_name: string
          id: string
          items: Json
          notes: string | null
          order_number: number
          owner_notified_at: string | null
          phone: string
          shipping_total: number
          status: string
          subtotal: number
          total: number
          updated_at: string
        }
        Insert: {
          address: string
          admin_note?: string | null
          city: string
          cost_total?: number
          country: string
          created_at?: string
          currency?: string
          customer_name: string
          id?: string
          items: Json
          notes?: string | null
          owner_notified_at?: string | null
          phone: string
          shipping_total?: number
          status?: string
          subtotal: number
          total: number
          updated_at?: string
        }
        Update: {
          address?: string
          admin_note?: string | null
          city?: string
          cost_total?: number
          country?: string
          created_at?: string
          currency?: string
          customer_name?: string
          id?: string
          items?: Json
          notes?: string | null
          owner_notified_at?: string | null
          phone?: string
          shipping_total?: number
          status?: string
          subtotal?: number
          total?: number
          updated_at?: string
        }
        Relationships: []
      }
      store_products: {
        Row: {
          category: string
          category_id: string | null
          compare_at_price: number | null
          cost_price: number
          created_at: string
          description: string
          id: string
          images: string[]
          is_active: boolean
          name: string
          price: number
          shipping_fee: number
          slug: string
          sort_order: number
          stock: number
          supplier: string
          supplier_sku: string | null
          updated_at: string
          video_url: string | null
        }
        Insert: {
          category?: string
          category_id?: string | null
          compare_at_price?: number | null
          cost_price?: number
          created_at?: string
          description?: string
          id?: string
          images?: string[]
          is_active?: boolean
          name: string
          price: number
          shipping_fee?: number
          slug: string
          sort_order?: number
          stock?: number
          supplier?: string
          supplier_sku?: string | null
          updated_at?: string
          video_url?: string | null
        }
        Update: {
          category?: string
          category_id?: string | null
          compare_at_price?: number | null
          cost_price?: number
          created_at?: string
          description?: string
          id?: string
          images?: string[]
          is_active?: boolean
          name?: string
          price?: number
          shipping_fee?: number
          slug?: string
          sort_order?: number
          stock?: number
          supplier?: string
          supplier_sku?: string | null
          updated_at?: string
          video_url?: string | null
        }
        Relationships: []
      }
      stripe_events: {
        Row: {
          id: string
          processed_at: string
          type: string
        }
        Insert: {
          id: string
          processed_at?: string
          type: string
        }
        Update: {
          id?: string
          processed_at?: string
          type?: string
        }
        Relationships: []
      }
      transactions: {
        Row: {
          amount: number
          created_at: string
          currency: string
          description: string | null
          id: string
          reference_id: string | null
          status: Database["public"]["Enums"]["transaction_status"]
          stripe_payment_intent_id: string | null
          stripe_refund_id: string | null
          stripe_session_id: string | null
          type: Database["public"]["Enums"]["transaction_type"]
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          currency?: string
          description?: string | null
          id?: string
          reference_id?: string | null
          status?: Database["public"]["Enums"]["transaction_status"]
          stripe_payment_intent_id?: string | null
          stripe_refund_id?: string | null
          stripe_session_id?: string | null
          type: Database["public"]["Enums"]["transaction_type"]
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          description?: string | null
          id?: string
          reference_id?: string | null
          status?: Database["public"]["Enums"]["transaction_status"]
          stripe_payment_intent_id?: string | null
          stripe_refund_id?: string | null
          stripe_session_id?: string | null
          type?: Database["public"]["Enums"]["transaction_type"]
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      wallet_accounts: {
        Row: {
          available_balance: number
          created_at: string
          currency: string
          pending_balance: number
          updated_at: string
          user_id: string
        }
        Insert: {
          available_balance?: number
          created_at?: string
          currency?: string
          pending_balance?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          available_balance?: number
          created_at?: string
          currency?: string
          pending_balance?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      wallet_ledger: {
        Row: {
          amount: number
          bucket: string
          created_at: string
          currency: string
          description: string | null
          entry_type: string
          external_reference: string | null
          id: string
          order_id: string | null
          transaction_id: string | null
          user_id: string
        }
        Insert: {
          amount: number
          bucket: string
          created_at?: string
          currency?: string
          description?: string | null
          entry_type: string
          external_reference?: string | null
          id?: string
          order_id?: string | null
          transaction_id?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          bucket?: string
          created_at?: string
          currency?: string
          description?: string | null
          entry_type?: string
          external_reference?: string | null
          id?: string
          order_id?: string | null
          transaction_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_ledger_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_ledger_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      withdrawal_requests: {
        Row: {
          amount: number
          created_at: string
          id: string
          notes: string | null
          processed_at: string | null
          status: Database["public"]["Enums"]["withdrawal_status"]
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          notes?: string | null
          processed_at?: string | null
          status?: Database["public"]["Enums"]["withdrawal_status"]
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          notes?: string | null
          processed_at?: string | null
          status?: Database["public"]["Enums"]["withdrawal_status"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      track_store_order: {
        Args: { p_order_number: number; p_phone: string }
        Returns: {
          created_at: string
          currency: string
          order_number: number
          status: string
          total: number
        }[]
      }
      admin_store_products: {
        Args: never
        Returns: Database["public"]["Tables"]["store_products"]["Row"][]
      }
      place_store_order: {
        Args: {
          p_address: string
          p_city: string
          p_country: string
          p_customer_name: string
          p_items: Json
          p_notes: string | null
          p_phone: string
        }
        Returns: {
          order_id: string
          order_number: number
          total: number
        }[]
      }
      complete_order_and_release: {
        Args: { p_order_id: string }
        Returns: Json
      }
      get_my_financials: {
        Args: never
        Returns: {
          total_earnings: number
          total_orders: number
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      record_refund_accounting: {
        Args: {
          p_currency?: string
          p_order_id: string
          p_payment_intent_id: string
          p_refund_amount: number
          p_refund_id: string
        }
        Returns: Json
      }
      record_seller_pending_payment: {
        Args: {
          p_currency?: string
          p_gross_amount: number
          p_order_id: string
          p_stripe_event_id: string
          p_stripe_payment_intent_id: string
          p_stripe_session_id: string
        }
        Returns: Json
      }
      release_seller_pending_payment: {
        Args: { p_order_id: string }
        Returns: Json
      }
      request_withdrawal: { Args: { p_amount: number }; Returns: Json }
      request_withdrawal_internal: {
        Args: { p_amount: number; p_user_id: string }
        Returns: Json
      }
      reverse_withdrawal: {
        Args: { p_reason?: string; p_withdrawal_id: string }
        Returns: Json
      }
    }
    Enums: {
      account_type: "buyer" | "seller" | "both"
      app_role: "admin" | "moderator" | "user"
      notification_type:
        | "order"
        | "message"
        | "review"
        | "proposal"
        | "payment"
        | "system"
      order_status:
        | "pending"
        | "active"
        | "delivered"
        | "revision"
        | "completed"
        | "cancelled"
        | "disputed"
      package_type: "basic" | "standard" | "premium"
      project_status: "open" | "in_progress" | "completed" | "cancelled"
      proposal_status: "pending" | "accepted" | "rejected" | "withdrawn"
      seller_level: "new" | "active" | "pro" | "elite"
      service_status: "draft" | "active" | "paused" | "rejected"
      transaction_status: "pending" | "completed" | "failed"
      transaction_type: "earning" | "withdrawal" | "purchase" | "refund"
      withdrawal_status: "pending" | "approved" | "paid" | "rejected"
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
      account_type: ["buyer", "seller", "both"],
      app_role: ["admin", "moderator", "user"],
      notification_type: [
        "order",
        "message",
        "review",
        "proposal",
        "payment",
        "system",
      ],
      order_status: [
        "pending",
        "active",
        "delivered",
        "revision",
        "completed",
        "cancelled",
        "disputed",
      ],
      package_type: ["basic", "standard", "premium"],
      project_status: ["open", "in_progress", "completed", "cancelled"],
      proposal_status: ["pending", "accepted", "rejected", "withdrawn"],
      seller_level: ["new", "active", "pro", "elite"],
      service_status: ["draft", "active", "paused", "rejected"],
      transaction_status: ["pending", "completed", "failed"],
      transaction_type: ["earning", "withdrawal", "purchase", "refund"],
      withdrawal_status: ["pending", "approved", "paid", "rejected"],
    },
  },
} as const
