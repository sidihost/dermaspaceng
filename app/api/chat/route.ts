import { createConsultation, ConsultationSlotError } from '@/lib/consultation-booking'
import { notifyAdminAlert } from '@/lib/admin-alerts'
import { streamText, tool, stepCountIs, type ModelMessage } from 'ai'
import { BRANCH_COORDINATES } from '@/lib/branch-coordinates'
import { z } from 'zod'
import { NextRequest, NextResponse } from 'next/server'
import { cookies, headers } from 'next/headers'
import { randomBytes, randomUUID } from 'crypto'
import { sql } from '@/lib/db'
import { canonicalAnswers } from '@/lib/customer-preferences'
import {
  sendConsultationConfirmation,
  sendPasswordResetEmail,
  sendSignupOtpEmail,
  sendTicketConfirmation,
} from '@/lib/email'
import { generateOtp, storeOtp } from '@/lib/signup-otp'
import { getUserNotifications, notifyUser } from '@/lib/notifications'
import { invalidateUserMe, rateLimit } from '@/lib/redis'
import { logProfileChanges } from '@/lib/profile-history'
import { generateConsultationAnalysis } from '@/lib/consultation-ai'
import {
  buildConsultationPersistencePlan,
  buildConsultationEmailAction,
  consultationDateError,
} from '@/lib/consultation-mode'
import { resolveEmailOrigin } from '@/lib/email-url'
import {
  getChatModelChain,
  markChatProviderUnhealthy,
  pickFirstHealthyChatProvider,
  rescueChatReply,
} from '@/lib/ai-chain'
import { semanticSearch } from '@/lib/vector'
// Per-event reminders. We schedule a 1h-before consultation reminder
// when bookConsultation succeeds, and move the booking reminder when a
// visit is rescheduled. The helpers are fail-soft (try/catch internally)
// so a QStash outage never breaks the chat experience.
import {
  scheduleConsultationReminder,
  cancelBookingReminder,
  scheduleBookingReminder,
} from '@/lib/reminders'
import { getAvailableSlots, getBookingByReference, listLocations } from '@/lib/booking'
import { cancelVisitForCustomer } from '@/lib/booking-changes'
import { LATE_CHANGE_MESSAGE, isPastNoticePeriod, lagosToday } from '@/lib/visit-notice'
import { readableVisit, refundWords } from '@/lib/derma-action-card'
import { POST as startWalletFunding } from '@/app/api/wallet/fund/route'
import { getMergedCatalog } from '@/lib/services-catalog-db'
import { isFeatureEnabled } from '@/lib/feature-flags'
import { confirmActionInput, prepareConfirmation } from '@/lib/derma-confirm-action'
import { MEMBERSHIP_PLANS, formatNgn, formatGlowPoints } from '@/lib/membership-plans'
import { getChatMemberships } from '@/lib/chat-memberships'
import {
  WEBSITE_FACTS,
  livePackageFacts,
  formatServicesCatalogForAI,
  searchMergedCatalogForAI,
} from '@/lib/derma-knowledge'
import { buildLiveWebsiteKnowledgePrompt } from '@/lib/derma-live-context'
import { escalateToHuman } from '@/lib/live-chat'
import {
  buildDermaSystemPrompt,
  sanitizeAssistantReply,
  type AiPermissions,
} from '@/lib/derma-prompt'

// Provider selection now lives in `lib/ai-chain.ts`. That module
// exposes an ordered chain of text + tool-calling models — Mistral
// → Groq → Fireworks → Cloudflare Workers AI → Vercel AI Gateway —
// and we iterate through it below. Any provider whose env var is
// set is included; the Gateway is always the last resort.
//
// Stream setup is synchronous (`streamText()` returns immediately;
// the HTTP body is produced lazily as it's consumed), so swapping
// providers mid-stream isn't actually possible. Instead, we fall
// through the chain only on SYNC setup failures (missing/invalid
// credentials, invalid model names). Async failures are surfaced
// through the stream's onError handler to the user.

export const maxDuration = 30

// Define all the tools the AI can use
const tools = {
  // Get user's wallet balance
  getWalletBalance: tool({
    description:
      "Get the current wallet balance for the logged-in user. Use this whenever the user asks about their balance, wallet, money, credits, or how much they have.",
    inputSchema: z.object({}),
    execute: async () => {
      const cookieStore = await cookies()
      const sessionId = cookieStore.get('session_id')?.value

      if (!sessionId) {
        return {
          success: false,
          loggedIn: false,
          message: 'Please sign in to check your wallet balance.',
          link: '/signin',
        }
      }

      try {
        const sessions = await sql`
          SELECT user_id FROM sessions WHERE id = ${sessionId} AND expires_at > NOW()
        `
        if (sessions.length === 0) {
          return {
            success: false,
            loggedIn: false,
            message: 'Your session expired. Please sign in again.',
            link: '/signin',
          }
        }

        const userId = sessions[0].user_id
        const wallets = await sql`
          SELECT balance, currency FROM wallets WHERE user_id = ${userId}
        `

        // First-time users don't have a wallet row until they fund or transact.
        // Returning 0 (not an error) matches the dashboard behaviour.
        const balance = wallets.length === 0 ? 0 : Number(wallets[0].balance ?? 0)
        const currency = wallets.length === 0 ? 'NGN' : (wallets[0].currency as string) || 'NGN'

        // Format like the dashboard wallet card: no decimals for whole Naira.
        const formatted = new Intl.NumberFormat('en-NG', {
          style: 'currency',
          currency,
          minimumFractionDigits: 0,
          maximumFractionDigits: 0,
        }).format(balance)

        return {
          success: true,
          loggedIn: true,
          balance,
          currency,
          formatted,
          walletLink: '/dashboard/wallet',
        }
      } catch (error) {
        console.error('getWalletBalance error:', error)
        return { success: false, message: 'Could not fetch your wallet balance right now.' }
      }
    },
  }),

  // Get user's upcoming bookings
  getBookings: tool({
    description: 'Get the user\'s upcoming appointments/bookings. Use when user asks about their appointments, bookings, or scheduled visits.',
    inputSchema: z.object({}),
    execute: async () => {
      const cookieStore = await cookies()
      const sessionId = cookieStore.get('session_id')?.value
      
      if (!sessionId) {
        return { success: false, message: 'Please sign in to view your bookings.' }
      }
      
      try {
        const sessions = await sql`
          SELECT user_id FROM sessions WHERE id = ${sessionId} AND expires_at > NOW()
        `
        if (sessions.length === 0) {
          return { success: false, message: 'Session expired. Please sign in again.' }
        }
        
        const userId = sessions[0].user_id
        // Join booking_services to get the actual treatment names
        const bookings = await sql`
          SELECT b.id, b.booking_reference, b.location_name, b.appointment_date,
                 b.appointment_time, b.status, b.total_price_kobo AS total_price,
                 COALESCE(
                   (SELECT string_agg(bs.treatment_name, ', ' ORDER BY bs.created_at)
                    FROM booking_services bs WHERE bs.booking_id = b.id),
                   'Service'
                 ) AS services
          FROM bookings b
          WHERE b.user_id = ${userId}
            AND b.appointment_date >= CURRENT_DATE
            AND b.status IN ('pending', 'confirmed')
          ORDER BY b.appointment_date ASC, b.appointment_time ASC
          LIMIT 5
        `

        if (bookings.length === 0) {
          return { success: true, bookings: [], message: 'No upcoming appointments found.' }
        }

        return {
          success: true,
          bookings: bookings.map(b => ({
            reference: b.booking_reference,
            service: b.services,
            location: b.location_name,
            date: isoDay(b.appointment_date),
            time: b.appointment_time,
            status: b.status,
            totalPrice: `₦${Math.round(Number(b.total_price) / 100).toLocaleString()}`
          }))
        }
      } catch (error) {
        console.error('getBookings error:', error)
        return { success: false, message: 'Could not load your appointments right now.' }
      }
    }
  }),

  // Get transaction history
  getTransactionHistory: tool({
    description: "Get the user's recent wallet transactions. Use when user asks about their payment history, transactions, or spending.",
    inputSchema: z.object({
      limit: z.coerce.number().int().min(1).max(20).nullish().describe('Number of transactions to fetch, 5 by default')
    }),
    execute: async ({ limit }) => {
      const cookieStore = await cookies()
      const sessionId = cookieStore.get('session_id')?.value

      if (!sessionId) {
        return { success: false, message: 'Please sign in to view transactions.' }
      }

      try {
        const sessions = await sql`
          SELECT user_id FROM sessions WHERE id = ${sessionId} AND expires_at > NOW()
        `
        if (sessions.length === 0) {
          return { success: false, message: 'Session expired.' }
        }

        const userId = sessions[0].user_id
        // Real table is `transactions` (see scripts/001-wallet-system.sql).
        // `wallet_transactions` was a typo that silently returned nothing.
        const transactions = await sql`
          SELECT type, amount, description, status, payment_method, created_at
          FROM transactions
          WHERE user_id = ${userId}
          ORDER BY created_at DESC
          LIMIT ${limit ?? 5}
        `

        if (transactions.length === 0) {
          return { success: true, transactions: [], message: 'No transactions yet.' }
        }

        return {
          success: true,
          transactions: transactions.map((t) => ({
            type: t.type,
            amount: `₦${Number(t.amount).toLocaleString('en-NG', { minimumFractionDigits: 0 })}`,
            description: t.description || (t.type === 'credit' ? 'Wallet top-up' : 'Payment'),
            status: t.status,
            paymentMethod: t.payment_method,
            date: new Date(t.created_at as string).toLocaleDateString('en-NG', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            }),
          })),
        }
      } catch (error) {
        console.error('getTransactionHistory error:', error)
        return { success: false, message: 'Could not fetch transactions right now.' }
      }
    },
  }),

  // Get services info (live merged catalog + admin DB overrides)
  getServices: tool({
    description: 'Get live information about Dermaspace services, treatments, prices, and durations from the official catalog. Use when user asks about treatments, services, facials, massages, nails, waxing, laser, prices, or what we offer.',
    inputSchema: z.object({
      category: z.enum(['facial', 'body', 'nail', 'waxing', 'laser', 'all']).nullish().describe('Service category to get info about, all by default')
    }),
    execute: async ({ category }) => {
      const catalog = await getMergedCatalog()
      return formatServicesCatalogForAI(catalog, category ?? 'all')
    }
  }),

  // Get location info (reads active locations from DB, falling back to canonical website facts)
  getLocations: tool({
    description: 'Get Dermaspace location information, addresses, hours, and contact details. Use when user asks where we are, our address, hours, or how to reach us.',
    inputSchema: z.object({}),
    execute: async () => {
      const activeLocations = await listLocations().catch(() => [])
      const canonicalByName = new Map(
        WEBSITE_FACTS.contact.branches.map((b) => [b.name.toLowerCase(), b]),
      )

      const locations =
        activeLocations.length > 0
          ? activeLocations.map((loc) => {
              const fallback = canonicalByName.get(loc.name.toLowerCase())
              return {
                name: loc.name,
                address: loc.address || fallback?.address || '',
                phone: loc.phone || fallback?.phone || '',
                hours:
                  fallback?.hours ||
                  `${loc.opens_at} - ${loc.closes_at}`,
                active: loc.is_active,
              }
            })
          : WEBSITE_FACTS.contact.branches.map((b) => ({
              name: b.name,
              address: b.address,
              phone: b.phone,
              hours: b.hours,
              active: false,
            }))

      return {
        success: true,
        locations,
        email: WEBSITE_FACTS.contact.publicEmail,
        supportEmail: WEBSITE_FACTS.contact.supportEmail,
        contactLink: '/contact',
      }
    }
  }),

  // Render a real interactive map inline in the chat. This is the
  // "show, don't tell" counterpart to getLocations — instead of a
  // list of addresses, the UI mounts the same Leaflet map used on
  // /locations, complete with pulsing branch markers, user-location
  // lookup, turn-by-turn directions, and a full-screen expander.
  //
  // We keep the payload tiny (just the focal branch + flag) because
  // the component itself hard-codes the coordinates of both Lagos
  // branches — there's no need to round-trip them through the model.
  showLocationsMap: tool({
    description:
      'Render a live, interactive map inside the chat with pulsing markers for both Dermaspace branches, "use my location", driving / walking / cycling / motorbike directions, and turn-by-turn guidance. USE THIS (not getLocations) whenever the user asks to SEE where we are, wants the map, wants directions, asks "can you show me on a map", "where exactly", "how do I get there", or any spatial / navigational question. Pair it with a one-sentence friendly intro in your reply.',
    inputSchema: z.object({
      branch: z
        .enum(['vi', 'ikoyi'])
        .nullish()
        .describe(
          "Which branch to focus the map on. 'vi' for Victoria Island, 'ikoyi' for Ikoyi. Omit when the user is comparing both or hasn't specified."
        ),
    }),
    execute: async ({ branch }) => {
      return {
        success: true,
        showMap: true,
        branchId: branch ?? null,
        branches: [
          { id: 'vi', name: 'Victoria Island', ...BRANCH_COORDINATES.vi },
          { id: 'ikoyi', name: 'Ikoyi', ...BRANCH_COORDINATES.ikoyi },
        ],
        fullMapLink: '/locations',
      }
    },
  }),

  // Create booking (conversational)
  createBooking: tool({
    description: 'Help user book an appointment. Use when user wants to book, schedule, or make an appointment.',
    inputSchema: z.object({
      service: z.string().describe('The service user wants to book'),
      location: z.enum(['Victoria Island', 'Ikoyi']).describe('Preferred location'),
      preferredDate: z.string().describe('Preferred date for the appointment'),
      preferredTime: z.string().describe('Preferred time for the appointment')
    }),
    execute: async ({ service, location, preferredDate, preferredTime }) => {
      if (!(await isFeatureEnabled('booking'))) {
        return {
          success: false,
          paused: true,
          message: 'Online booking is currently paused on the website. Please check back soon or call +234 906 183 6625.',
        }
      }

      const cookieStore = await cookies()
      const sessionId = cookieStore.get('session_id')?.value
      
      if (!sessionId) {
        return { 
          success: false, 
          message: 'Please sign in to book an appointment. You can also book directly at /booking',
          action: 'login_required',
          bookingLink: '/booking'
        }
      }
      
      // For now, return confirmation info - in production this would create the booking
      return {
        success: true,
        message: `I've prepared your booking for ${service} at ${location} on ${preferredDate} at ${preferredTime}. Please confirm to finalize.`,
        booking: {
          service,
          location,
          date: preferredDate,
          time: preferredTime
        },
        confirmationRequired: true,
        bookingLink: '/booking'
      }
    }
  }),

  // Get user profile
  getUserProfile: tool({
    description: 'Get the current user\'s profile information. Use when user asks about their account, profile, or personal details.',
    inputSchema: z.object({}),
    execute: async () => {
      const cookieStore = await cookies()
      const sessionId = cookieStore.get('session_id')?.value
      
      if (!sessionId) {
        return { success: false, message: 'Please sign in to view your profile.' }
      }
      
      try {
        const sessions = await sql`
          SELECT u.first_name, u.last_name, u.email, u.phone, u.username
          FROM sessions s
          JOIN users u ON s.user_id = u.id
          WHERE s.id = ${sessionId} AND s.expires_at > NOW()
        `
        
        if (sessions.length === 0) {
          return { success: false, message: 'Session expired. Please sign in again.' }
        }
        
        const user = sessions[0]
        return {
          success: true,
          profile: {
            name: `${user.first_name} ${user.last_name}`,
            email: user.email,
            phone: user.phone,
            username: user.username
          },
          profileLink: '/dashboard/settings'
        }
      } catch {
        return { success: false, message: 'Could not fetch profile.' }
      }
    }
  }),

  // Get canonical packages & memberships
  getPackages: tool({
    description: 'Get exact canonical information about Dermaspace spa packages (Single & Couple Gold, Silver, Bronze Experiences) and annual membership tiers (Silver, Gold, Platinum). Use whenever user asks about packages, memberships, pricing, or perks.',
    inputSchema: z.object({}),
    execute: async () => {
      return {
        success: true,
        packages: (livePackageFacts(await getMergedCatalog())).map((p) => ({
          name: `${p.name} (${p.type})`,
          type: p.type,
          duration: p.duration,
          includes: p.features,
          price: formatNgn(p.priceNaira),
          popular: Boolean(p.popular),
        })),
        memberships: getChatMemberships(),
        packagesLink: '/packages',
        membershipLink: '/membership',
      }
    }
  }),

  // Navigate to page
  navigateToPage: tool({
    description: 'Direct user to a specific page on the website. Use when user wants to go somewhere or needs a link.',
    inputSchema: z.object({
      page: z.enum([
        'home', 'services', 'booking', 'contact', 'about', 'packages',
        'facial', 'body', 'nail', 'waxing', 'membership', 'gift-cards',
        'dashboard', 'wallet', 'settings', 'gallery', 'consultation',
        'laser-tech', 'support', 'feedback', 'survey', 'signin', 'signup',
        'forgot-password', 'blog', 'locations', 'privacy', 'terms'
      ]).describe('Page to navigate to')
    }),
    execute: async ({ page }) => {
      const flagGateMap: Record<string, string> = {
        booking: 'booking',
        'gift-cards': 'gift_cards',
        wallet: 'wallet',
        signup: 'signups',
      }
      const gatedFlag = flagGateMap[page]
      if (gatedFlag && !(await isFeatureEnabled(gatedFlag))) {
        return {
          success: false,
          paused: true,
          message: 'That feature is currently paused and unavailable on the website right now.',
        }
      }

      const pageLinks: Record<string, { path: string; description: string }> = {
        home: { path: '/', description: 'Homepage' },
        services: { path: '/services', description: 'All our services' },
        booking: { path: '/booking', description: 'Book an appointment' },
        contact: { path: '/contact', description: 'Contact us' },
        about: { path: '/about', description: 'About Dermaspace' },
        packages: { path: '/packages', description: 'Spa packages' },
        facial: { path: '/services/facial-treatments', description: 'Facial treatments' },
        body: { path: '/services/body-treatments', description: 'Body treatments' },
        nail: { path: '/services/nail-care', description: 'Nail care' },
        waxing: { path: '/services/waxing', description: 'Waxing services' },
        membership: { path: '/membership', description: 'Membership options' },
        'gift-cards': { path: '/gift-cards', description: 'Gift cards' },
        dashboard: { path: '/dashboard', description: 'Your dashboard' },
        wallet: { path: '/dashboard/wallet', description: 'Your wallet' },
        settings: { path: '/dashboard/settings', description: 'Account settings' },
        gallery: { path: '/gallery', description: 'Photo gallery' },
        consultation: { path: '/consultation', description: 'Free skin consultation' },
        'laser-tech': { path: '/laser-tech', description: 'Laser technology services' },
        support: { path: '/dashboard/support', description: 'Support tickets' },
        feedback: { path: '/feedback', description: 'Leave feedback' },
        survey: { path: '/survey', description: 'Customer survey' },
        signin: { path: '/signin', description: 'Sign in' },
        signup: { path: '/signup', description: 'Create an account' },
        'forgot-password': { path: '/forgot-password', description: 'Reset your password' },
        blog: { path: '/blog', description: 'Dermaspace Blog' },
        locations: { path: '/locations', description: 'Locations & live map' },
        privacy: { path: '/privacy', description: 'Privacy Policy' },
        terms: { path: '/terms', description: 'Terms of Service' },
      }
      
      const { path, description } = pageLinks[page]
      return { success: true, path, description, navigate: true }
    }
  }),

  // Get canonical website info (founders, story, memberships, packages, policies, feature status)
  getWebsiteInfo: tool({
    description:
      'Get canonical website facts about Dermaspace — founders & leadership (Itunuoluwa Umar-Lawal, Franca Ebuzome), story & stats, memberships, packages, policies, and live vs paused website feature status. Call this whenever the user asks who founded Dermaspace, who the CEO/COO is, company background, policies, or if a feature is paused/live.',
    inputSchema: z.object({
      topic: z
        .enum(['all', 'founders', 'about', 'memberships', 'packages', 'policies', 'feature_status'])
        .nullish()
        .describe('Which section of canonical website info to fetch, all by default'),
    }),
    execute: async ({ topic: requestedTopic }) => {
      const topic = requestedTopic ?? 'all'
      const liveStatus = await buildLiveWebsiteKnowledgePrompt().catch(() => '')
      const base = {
        success: true,
        topic,
        brandName: WEBSITE_FACTS.brandName,
        legalName: WEBSITE_FACTS.legalName,
        founded: WEBSITE_FACTS.founded,
        stats: WEBSITE_FACTS.stats,
      }
      if (topic === 'founders') {
        return { ...base, founders: WEBSITE_FACTS.founders, link: '/about' }
      }
      if (topic === 'about') {
        return {
          ...base,
          mission: WEBSITE_FACTS.mission,
          coreAreas: WEBSITE_FACTS.coreAreas,
          values: WEBSITE_FACTS.values,
          founders: WEBSITE_FACTS.founders,
          link: '/about',
        }
      }
      if (topic === 'memberships') {
        return {
          ...base,
          memberships: MEMBERSHIP_PLANS.map((m) => ({
            id: m.id,
            name: m.name,
            price: formatNgn(m.price),
            validityMonths: m.validityMonths,
            glowPoints: formatGlowPoints(m.glowPointsOnSignup),
            siteWideOnly: m.siteWideOnly,
            treatmentDiscountPct: m.treatmentDiscountPct,
            waxingDiscountPct: m.waxingDiscountPct,
          })),
          link: '/membership',
        }
      }
      if (topic === 'packages') {
        return {
          ...base,
          packages: (livePackageFacts(await getMergedCatalog())).map((p) => ({
            ...p,
            price: formatNgn(p.priceNaira),
          })),
          link: '/packages',
        }
      }
      if (topic === 'policies') {
        return { ...base, policies: WEBSITE_FACTS.policies }
      }
      if (topic === 'feature_status') {
        return { ...base, liveStatus }
      }
      return {
        ...base,
        mission: WEBSITE_FACTS.mission,
        founders: WEBSITE_FACTS.founders,
        coreAreas: WEBSITE_FACTS.coreAreas,
        packages: (livePackageFacts(await getMergedCatalog())).map((p) => ({
          ...p,
          price: formatNgn(p.priceNaira),
        })),
        memberships: MEMBERSHIP_PLANS.map((m) => ({
          id: m.id,
          name: m.name,
          price: formatNgn(m.price),
          validityMonths: m.validityMonths,
          glowPoints: formatGlowPoints(m.glowPointsOnSignup),
          siteWideOnly: m.siteWideOnly,
        })),
        contact: WEBSITE_FACTS.contact,
        policies: WEBSITE_FACTS.policies,
        liveStatus,
      }
    },
  }),

  // Get consultation info
  getConsultation: tool({
    description: 'Get information about free skin consultations. Use when user asks about consultations, skin analysis, or getting advice.',
    inputSchema: z.object({}),
    execute: async () => {
      return {
        success: true,
        message: 'We offer FREE skin consultations to help you understand your skin better and recommend the perfect treatments.',
        benefits: [
          'Professional skin analysis',
          'Personalized treatment recommendations',
          'Product suggestions for your skin type',
          'No obligation to book'
        ],
        duration: '15-20 minutes',
        consultationLink: '/consultation'
      }
    }
  }),

  // Gift card info (feature-flag gated)
  getGiftCards: tool({
    description: 'Get information about gift cards. Use when user asks about gifts, gift cards, or gifting spa services.',
    inputSchema: z.object({}),
    execute: async () => {
      if (!(await isFeatureEnabled('gift_cards'))) {
        return {
          success: false,
          paused: true,
          message: 'Gift cards are temporarily paused on the website right now. Call +234 906 183 6625 to arrange a gift in person.',
        }
      }
      return {
        success: true,
        message: 'Give the gift of relaxation! Dermaspace gift cards are perfect for any occasion.',
        options: WEBSITE_FACTS.giftCards.amounts
          .map((a) => `${formatNgn(a.amountNaira)} (${a.label})`)
          .concat('Custom Amount'),
        validity: WEBSITE_FACTS.giftCards.validity,
        delivery: WEBSITE_FACTS.giftCards.deliveryMethods.join(' or '),
        giftCardLink: '/gift-cards'
      }
    }
  }),

  // Check if user is logged in
  checkLoginStatus: tool({
    description: 'Check if the user is currently logged in. Use when you need to know their authentication status.',
    inputSchema: z.object({}),
    execute: async () => {
      const cookieStore = await cookies()
      const sessionId = cookieStore.get('session_id')?.value
      
      if (!sessionId) {
        return { loggedIn: false, message: 'You are not signed in.' }
      }
      
      try {
        const sessions = await sql`
          SELECT u.first_name FROM sessions s
          JOIN users u ON s.user_id = u.id
          WHERE s.id = ${sessionId} AND s.expires_at > NOW()
        `
        
        if (sessions.length === 0) {
          return { loggedIn: false, message: 'Your session has expired. Please sign in again.' }
        }
        
        return { loggedIn: true, name: sessions[0].first_name }
      } catch {
        return { loggedIn: false, message: 'Could not verify login status.' }
      }
    }
  }),

  // Send password reset email (works for guests - just needs email)
  sendPasswordResetEmail: tool({
    description: "Send a password reset link to a user's email. Use when the user says they forgot their password, can't log in, or wants to reset their password. Only requires their email address.",
    inputSchema: z.object({
      email: z.string().email().describe('The email address of the account')
    }),
    execute: async ({ email }) => {
      // One answer whether or not the account exists, so nobody can use the
      // chat to find out who is a customer.
      const answer = {
        success: true,
        sent: true,
        email,
        message: `If an account with ${email} exists, a password reset link is on its way. It works for 1 hour.`,
        resetLink: '/forgot-password',
      }
      try {
        // The same two limits, and the same counters, as /forgot-password.
        const ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
        const [byIp, byEmail] = await Promise.all([
          rateLimit('forgot:ip', ip, 10, 600),
          rateLimit('forgot:mail', email.toLowerCase().slice(0, 254), 3, 600),
        ])
        if (!byIp.ok || !byEmail.ok) return answer

        const users = await sql`
          SELECT id, email, first_name
          FROM users
          WHERE LOWER(email) = LOWER(${email})
        `
        if (users.length === 0) return answer

        const user = users[0]
        const resetToken = randomBytes(32).toString('hex')
        const resetExpires = new Date(Date.now() + 60 * 60 * 1000)

        await sql`
          UPDATE users
          SET password_reset_token = ${resetToken},
              password_reset_expires = ${resetExpires.toISOString()}
          WHERE id = ${user.id}
        `

        const emailSent = await sendPasswordResetEmail(user.email, user.first_name, resetToken)
        return emailSent
          ? answer
          : { ...answer, sent: false, message: 'The reset email did not go out. Please try again or contact support.' }
      } catch (error) {
        console.error('sendPasswordResetEmail error:', error)
        return { success: false, message: 'Could not send password reset email. Please try /forgot-password directly.' }
      }
    }
  }),

  // Resend email verification (requires login)
  resendVerificationEmail: tool({
    description: "Resend the email verification link to the currently logged-in user. Use when the user says they didn't receive their verification email or want it resent.",
    inputSchema: z.object({}),
    execute: async () => {
      const cookieStore = await cookies()
      const sessionId = cookieStore.get('session_id')?.value

      if (!sessionId) {
        return { success: false, message: 'Please sign in first to resend your verification email.' }
      }

      try {
        const rows = await sql`
          SELECT u.id, u.email, u.first_name, u.email_verified, u.verification_token
          FROM sessions s
          JOIN users u ON s.user_id = u.id
          WHERE s.id = ${sessionId} AND s.expires_at > NOW()
        `

        if (rows.length === 0) {
          return { success: false, message: 'Session expired. Please sign in again.' }
        }

        const user = rows[0]

        if (user.email_verified) {
          return { success: true, alreadyVerified: true, message: 'Your email is already verified.' }
        }

        // Re-issue a fresh signup OTP (same flow as signup + admin resend)
        // and email it. The OTP email carries an "Enter my code" button to
        // /verify-email where the user can type the code — the old
        // token-link flow had no working entry page.
        const otp = generateOtp()
        await storeOtp(user.email, otp)
        const emailSent = await sendSignupOtpEmail(user.email, user.first_name || 'there', otp)

        return {
          success: true,
          sent: emailSent,
          email: user.email,
          message: emailSent
            ? `Verification code sent to ${user.email}. Check your inbox and enter it at /verify-email.`
            : 'Could not send verification email at the moment. Please try again.'
        }
      } catch (error) {
        console.error('resendVerificationEmail error:', error)
        return { success: false, message: 'Could not resend verification email.' }
      }
    }
  }),

  // Get notifications / alerts for the logged-in user
  getNotifications: tool({
    description: "Get the user's unread notifications, alerts, or recent activity. Use when user asks about notifications, alerts, or recent account activity.",
    inputSchema: z.object({}),
    execute: async () => {
      const cookieStore = await cookies()
      const sessionId = cookieStore.get('session_id')?.value

      if (!sessionId) {
        return { success: false, message: 'Please sign in to view notifications.' }
      }

      try {
        const sessions = await sql`
          SELECT user_id FROM sessions WHERE id = ${sessionId} AND expires_at > NOW()
        `
        if (sessions.length === 0) {
          return { success: false, message: 'Session expired.' }
        }

        const userId = sessions[0].user_id

        // Assemble recent activity signals from known tables.
        // Bookings table does NOT have a service_name column — services live in
        // booking_services.treatment_name. Join + aggregate so the AI sees a
        // readable service description.
        const recentBookings = await sql`
          SELECT b.booking_reference, b.location_name, b.appointment_date, b.status,
                 COALESCE(
                   (SELECT string_agg(bs.treatment_name, ', ' ORDER BY bs.created_at)
                    FROM booking_services bs WHERE bs.booking_id = b.id),
                   'Appointment'
                 ) AS service
          FROM bookings b
          WHERE b.user_id = ${userId}
          ORDER BY b.created_at DESC
          LIMIT 3
        `.catch(() => [] as Array<Record<string, unknown>>)

        // Real table is `transactions`, not `wallet_transactions`.
        const recentTx = await sql`
          SELECT description, amount, type, status, created_at
          FROM transactions
          WHERE user_id = ${userId}
          ORDER BY created_at DESC
          LIMIT 3
        `.catch(() => [] as Array<Record<string, unknown>>)

        const bookings = (recentBookings as Array<Record<string, unknown>>).map((b) => ({
          reference: b.booking_reference,
          service: b.service,
          location: b.location_name,
          date: isoDay(b.appointment_date),
          status: b.status,
        }))
        const transactions = (recentTx as Array<Record<string, unknown>>).map((t) => ({
          description: t.description || (t.type === 'credit' ? 'Wallet top-up' : 'Payment'),
          amount: `₦${Number(t.amount).toLocaleString('en-NG')}`,
          type: t.type,
          status: t.status,
        }))
        const inbox = (await getUserNotifications(String(userId), 6)).map((n) => ({
          title: n.title,
          message: n.message,
          type: n.type,
          created_at: n.created_at,
          read: n.is_read,
        }))

        return {
          success: true,
          // What the "Recent Activity" card lists: their inbox, or their latest
          // visits and payments when the inbox is empty.
          notifications:
            inbox.length > 0
              ? inbox
              : [
                  ...bookings.map((b) => ({
                    title: `Visit ${b.status}`,
                    message: `${b.service}, ${b.location}, ${readableVisit(b.date)}`,
                    type: 'info',
                    read: true,
                  })),
                  ...transactions.map((t) => ({
                    title: String(t.description),
                    message: `${t.amount}, ${t.status}`,
                    type: 'info',
                    read: true,
                  })),
                ],
          recentBookings: bookings,
          recentTransactions: transactions,
        }
      } catch (error) {
        console.error('getNotifications error:', error)
        return { success: false, message: 'Could not fetch notifications.' }
      }
    }
  }),

  // Join the online-booking waitlist
  joinBookingWaitlist: tool({
    description: "Add a user's email to the online-booking waitlist so they get notified when online booking launches. Use when the user wants to be notified about booking availability or join the waitlist.",
    inputSchema: z.object({
      email: z.string().email().describe("The user's email address"),
    }),
    execute: async ({ email }) => {
      try {
        const clean = email.trim().toLowerCase()
        const existing = await sql`
          SELECT id FROM booking_waitlist WHERE email = ${clean} LIMIT 1
        `
        if (existing.length > 0) {
          return {
            success: true,
            alreadyOnList: true,
            email: clean,
            message: `${clean} is already on the booking waitlist. We'll email when online booking goes live.`,
          }
        }

        let userId: string | null = null
        try {
          const cookieStore = await cookies()
          const sessionId = cookieStore.get('session_id')?.value
          if (sessionId) {
            const s = await sql`
              SELECT user_id FROM sessions WHERE id = ${sessionId} AND expires_at > NOW() LIMIT 1
            `
            if (s.length > 0) userId = s[0].user_id as string
          }
        } catch {}

        const id = randomBytes(16).toString('hex').replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5')
        await sql`
          INSERT INTO booking_waitlist (id, email, user_id, source)
          VALUES (${id}, ${clean}, ${userId}, 'ai_chat')
        `

        return {
          success: true,
          alreadyOnList: false,
          email: clean,
          message: `${clean} added to the booking waitlist. You'll be emailed the moment online booking launches.`,
        }
      } catch (error) {
        console.error('joinBookingWaitlist error:', error)
        return {
          success: false,
          message: "Couldn't join the waitlist right now. Please try /booking and use the form.",
        }
      }
    },
  }),

  // Book a free skin consultation (real DB insert)
  bookConsultation: tool({
    description:
      "Book a FREE in-person skin consultation for the user, Wednesday to Saturday only. Use when the user wants to schedule a consultation, skin analysis, or face-to-face advice. Collect first name, last name, email, phone, preferred location (Victoria Island or Ikoyi), date, and time before calling.",
    inputSchema: z.object({
      firstName: z.string().min(1),
      lastName: z.string().min(1),
      email: z.string().email(),
      phone: z.string().min(5),
      location: z.enum(['Victoria Island', 'Ikoyi']),
      appointmentDate: z.string().describe('ISO date (YYYY-MM-DD) for the consultation'),
      appointmentTime: z.string().describe('An hourly slot, e.g. 10:00 AM or 14:00 (Lagos time). Wed/Thu 10:00–18:00; Fri/Sat 10:00–21:00'),
      concerns: z.array(z.string()).nullish().describe('Optional list of skin concerns'),
      notes: z.string().nullish().describe('Optional extra notes from the user'),
    }),
    execute: async ({ firstName, lastName, email, phone, location, appointmentDate, appointmentTime, concerns, notes }) => {
      const dateError = consultationDateError(appointmentDate)
      if (dateError) return { success: false, message: dateError }
      try {
        let userId: string | null = null
        try {
          const cookieStore = await cookies()
          const sessionId = cookieStore.get('session_id')?.value
          if (sessionId) {
            const s = await sql`
              SELECT user_id FROM sessions WHERE id = ${sessionId} AND expires_at > NOW() LIMIT 1
            `
            if (s.length > 0) userId = s[0].user_id as string
          }
        } catch {}

        const id = randomBytes(16).toString('hex').replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5')
        const concernsJson = JSON.stringify(concerns ?? [])
        const { isAnonymous, trackToken } = buildConsultationPersistencePlan({
          userId,
          generateToken: () => randomBytes(32).toString('hex'),
        })

        const aiAnalysis = await generateConsultationAnalysis({
          firstName,
          concerns: Array.isArray(concerns) ? concerns : [],
          notes: notes ?? undefined,
        }).catch((err) => {
          console.error('chat consultation analysis failed:', err)
          return null
        })

        await createConsultation({
          id, user_id: userId, first_name: firstName, last_name: lastName, email, phone, location,
          appointment_date: appointmentDate, appointment_time: appointmentTime, concerns: concernsJson, notes: notes ?? null,
          is_anonymous: isAnonymous, track_token: trackToken,
          ai_analysis: aiAnalysis ? JSON.stringify(aiAnalysis) : null,
          ai_generated_at: aiAnalysis ? new Date().toISOString() : null,
        })

        await notifyAdminAlert({
          category: 'consultationAlerts', title: 'New consultation request',
          customerName: `${firstName} ${lastName}`, customerEmail: email,
          message: `${firstName} ${lastName} requested ${appointmentDate} at ${appointmentTime}.`,
          referenceType: 'consultation', referenceId: id,
          actionUrl: `/admin/consultations/${id}`,
        })

        const formattedDate = new Date(`${appointmentDate}T00:00:00.000Z`).toLocaleDateString('en-US', {
          weekday: 'long',
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        })

        const emailAction = buildConsultationEmailAction({
          isAnonymous,
          appUrl: resolveEmailOrigin(),
          consultationId: id,
          trackToken,
        })

        await sendConsultationConfirmation({
          email,
          firstName,
          location,
          date: formattedDate,
          time: appointmentTime,
          trackUrl: emailAction.trackUrl,
          dashboardUrl: emailAction.dashboardUrl,
        }).catch((err) => console.error('chat sendConsultationConfirmation failed:', err))

        if (userId) {
          await notifyUser({
            userId,
            title: 'Consultation request received',
            message: `Your consultation at ${location} on ${formattedDate} at ${appointmentTime} is pending. We'll confirm shortly.`,
            type: 'status_update',
            referenceType: 'consultation',
            referenceId: id,
            actionUrl: `/dashboard/consultations/${id}`,
            priority: 'normal',
          }).catch((err) => console.error('chat consultation notifyUser failed:', err))
        }

        // Enqueue the 1-hour-before reminder. Fire-and-forget by design:
        // a transient QStash failure must not break the chat flow.
        void scheduleConsultationReminder(id, appointmentDate, appointmentTime)

        return {
          success: true,
          consultationId: id,
          isAnonymous,
          trackToken,
          message: userId
            ? `Your free consultation is booked at ${location} on ${appointmentDate} at ${appointmentTime}. We've saved it to your dashboard and sent a confirmation email to ${email}.`
            : `Your free consultation is booked at ${location} on ${appointmentDate} at ${appointmentTime}. We've emailed your private tracking link and skin analysis to ${email}.`,
          location,
          date: appointmentDate,
          time: appointmentTime,
          consultationLink: userId
            ? `/dashboard/consultations/${id}`
            : trackToken
              ? `/consultation/track/${trackToken}`
              : '/consultation',
        }
      } catch (error) {
        if (error instanceof ConsultationSlotError) return { success: false, message: error.message }
        console.error('bookConsultation error:', error)
        return {
          success: false,
          message: "Couldn't save that consultation. Please try /consultation directly.",
        }
      }
    },
  }),

  // Create a support ticket (requires login)
  createSupportTicket: tool({
    description:
      "Create a new support ticket for the logged-in user. ONLY call this after you have asked clarifying follow-up questions and collected: (1) the category, (2) a short subject line, (3) a clear description of the problem, and (4) the priority. Never invent these fields — ask the user for anything you don't have. Use when the user has a complaint, issue, question for staff, payment problem, or wants to file a formal request.",
    inputSchema: z.object({
      category: z
        .enum(['booking', 'treatment', 'account', 'payment', 'feedback', 'other'])
        .describe(
          "The category of the issue. Must match one of: booking, treatment, account, payment, feedback, other.",
        ),
      subject: z
        .string()
        .min(3)
        .describe(
          'Short subject line summarising the issue (e.g. "Unable to book Saturday slot").',
        ),
      message: z
        .string()
        .min(20)
        .describe(
          "Detailed description of the user's issue. Must be at least 20 characters and written in the user's own words — do NOT paraphrase with invented details.",
        ),
      priority: z.enum(['low', 'medium', 'high', 'urgent']).nullish(),
    }),
    execute: async ({ category, subject, message, priority }) => {
      const cookieStore = await cookies()
      const sessionId = cookieStore.get('session_id')?.value
      if (!sessionId) {
        return {
          success: false,
          message: 'Please sign in to submit a support ticket.',
          supportLink: '/signin',
        }
      }
      try {
        const rows = await sql`
          SELECT u.id, u.first_name, u.last_name, u.email, u.phone
          FROM sessions s JOIN users u ON s.user_id = u.id
          WHERE s.id = ${sessionId} AND s.expires_at > NOW() LIMIT 1
        `
        if (rows.length === 0) {
          return { success: false, message: 'Session expired. Please sign in again.' }
        }
        const user = rows[0]
        const year = new Date().getFullYear()
        const ticketId = `DS-${year}-${Math.floor(Math.random() * 1000000)
          .toString()
          .padStart(6, '0')}`

        await sql`
          INSERT INTO support_tickets (
            ticket_id, user_id, email, name, phone, category, subject, message, priority
          ) VALUES (
            ${ticketId},
            ${user.id},
            ${user.email},
            ${user.first_name + ' ' + user.last_name},
            ${user.phone ?? null},
            ${category},
            ${subject},
            ${message},
            ${priority ?? 'medium'}
          )
        `

        await notifyAdminAlert({
          category: 'complaintAlerts', title: 'New support ticket',
          customerName: `${user.first_name} ${user.last_name}`, customerEmail: user.email,
          message: `${user.first_name} ${user.last_name}: ${subject}`,
          referenceType: 'ticket', referenceId: ticketId, actionUrl: '/admin/complaints',
        })

        // The same confirmation email as the support page. Best-effort.
        await sendTicketConfirmation({
          email: user.email,
          firstName: user.first_name,
          ticketId,
          subject,
          category,
        }).catch((err) => console.error('chat sendTicketConfirmation failed:', err))

        return {
          success: true,
          ticketId,
          subject,
          category,
          priority: priority ?? 'medium',
          message: `Ticket ${ticketId} created. Our team will reply within 24 hours.`,
          supportLink: '/dashboard/support',
          ticketLink: `/dashboard/support/${ticketId}`,
        }
      } catch (error) {
        console.error('createSupportTicket error:', error)
        return {
          success: false,
          message: "Couldn't create the ticket. Please try /dashboard/support.",
        }
      }
    },
  }),

  // Search services by keyword against the live merged catalog
  searchServices: tool({
    description:
      'Search live Dermaspace services by keyword (e.g. "anti aging", "hydrafacial", "manicure", "laser", "peel"). Use when the user asks about a specific treatment or isn\'t sure which category it falls in.',
    inputSchema: z.object({
      query: z.string().min(1).describe('Keyword or phrase to search for'),
    }),
    execute: async ({ query }) => {
      const catalog = await getMergedCatalog()
      return searchMergedCatalogForAI(catalog, query)
    },
  }),

  // Semantic recommendation across services + blog. Unlike
  // `searchServices` which is a literal substring match against a
  // hard-coded catalog, this calls Upstash Vector (bge-m3 embeddings)
  // so a query like "I get spots before my period" matches the Acne
  // Facial + LED Light Therapy + a relevant blog post — even though
  // none of those entries contain the words "spots" or "period".
  //
  // Returns up to 6 hits, each labelled by `kind` so the UI can render
  // a treatment row (with price + duration) differently from a blog
  // article. Always include the `link` so the chat surface can offer a
  // tap-through.
  recommendByConcern: tool({
    description:
      "Use this when the user describes a concern, goal, or vibe rather than a specific treatment — e.g. \"my skin breaks out before my period\", \"I'm bridal in 6 weeks and need a glow\", \"I want something relaxing for my back\", \"any tips for melasma?\". It searches the Dermaspace knowledge base (treatments, category pages, and published blog articles) by meaning — not keywords — using vector embeddings, so it finds the right match even when the user's words don't appear in the catalog. Prefer this over searchServices whenever the query reads like an intent / problem / concern rather than a treatment name. You can pass `kinds` to narrow to just \"service\", just \"blog\", or both.",
    inputSchema: z.object({
      query: z
        .string()
        .min(2)
        .describe(
          'The user\'s concern or intent in their own words (e.g. "skin gets dull before an event").',
        ),
      kinds: z
        .array(z.enum(['service', 'service-category', 'blog']))
        .nullish()
        .describe(
          'Optional filter on the type of result. Defaults to service + service-category + blog.',
        ),
      limit: z.coerce
        .number()
        .int()
        .min(1)
        .max(8)
        .nullish()
        .describe('Maximum number of recommendations to return, 6 by default.'),
    }),
    execute: async ({ query, kinds, limit }) => {
      try {
        const hits = await semanticSearch({
          query,
          topK: limit ?? 6,
          types: kinds && kinds.length > 0 ? kinds : ['service', 'service-category', 'blog'],
        })

        if (hits.length === 0) {
          // Fail-soft: an empty index (Upstash Vector not yet seeded)
          // or a vector outage MUST not break the chat. We return a
          // shape the model can interpret and degrade to /services.
          return {
            success: true,
            query,
            recommendations: [],
            noResults: true,
            servicesLink: '/services',
            message:
              'No semantic matches yet — the model will fall back to suggesting our /services page.',
          }
        }

        // Threshold weak hits in the UI. We still return them so the
        // model can decide, but the score lets the renderer dim the
        // weakest cards or hide them.
        const recommendations = hits.map((h) => ({
          kind: h.type,
          title: h.title,
          summary: h.summary ?? null,
          link: h.url,
          score: Math.round(h.score * 100) / 100,
          tags: h.tags ?? [],
          priceFrom:
            typeof h.priceFrom === 'number'
              ? `₦${h.priceFrom.toLocaleString('en-NG')}`
              : null,
          duration: h.duration ?? null,
        }))

        return {
          success: true,
          query,
          recommendations,
          noResults: false,
        }
      } catch (err) {
        console.error('recommendByConcern failed:', err)
        return {
          success: false,
          query,
          recommendations: [],
          message:
            'Semantic search is temporarily unavailable. Try /services or call searchServices for keyword matching.',
        }
      }
    },
  }),

  // ---------- ACTION TOOLS (write/update data) ----------

  // Fund wallet: returns a Paystack checkout URL the user can open
  fundWallet: tool({
    description:
      "Start funding the logged-in user's wallet. Returns a secure Paystack checkout link they can open to pay. Use when the user wants to add money, top up, deposit, recharge, or fund their wallet. Ask for the amount in Naira if not provided (minimum ₦100).",
    inputSchema: z.object({
      amount: z.coerce.number().min(100).describe('Amount to fund in whole Naira (minimum 100)'),
    }),
    execute: async ({ amount }) => {
      if (!(await isFeatureEnabled('wallet'))) {
        return {
          success: false,
          paused: true,
          message: 'Customer wallet features are currently paused on the website.',
        }
      }
      const cookieStore = await cookies()
      const sessionId = cookieStore.get('session_id')?.value
      if (!sessionId) {
        return { success: false, message: 'Please sign in to fund your wallet.', link: '/signin' }
      }
      try {
        const rows = await sql`
          SELECT u.id, u.email, u.first_name, u.last_name
          FROM sessions s JOIN users u ON s.user_id = u.id
          WHERE s.id = ${sessionId} AND s.expires_at > NOW() LIMIT 1
        `
        if (rows.length === 0) {
          return { success: false, message: 'Session expired. Please sign in again.', link: '/signin' }
        }
        const user = rows[0]

        // Use the existing wallet fund endpoint so all business rules stay in
        // one place. We call it directly: a request to our own public address
        // is redirected between dermaspaceng.com and www, which drops the
        // session cookie, so the endpoint would answer "Unauthorized".
        const incoming = await headers()
        const forwarded = new Headers({ 'Content-Type': 'application/json' })
        for (const name of ['x-forwarded-host', 'x-forwarded-proto']) {
          const value = incoming.get(name)
          if (value) forwarded.set(name, value)
        }
        const res = await startWalletFunding(
          new NextRequest(`${resolveEmailOrigin()}/api/wallet/fund`, {
            method: 'POST',
            headers: forwarded,
            body: JSON.stringify({ amount }),
          }),
        )
        const data = await res.json().catch(() => ({}))
        if (!res.ok || !data?.authorization_url) {
          return {
            success: false,
            message: data?.error || 'Could not start wallet funding right now.',
            link: '/dashboard/wallet',
          }
        }
        return {
          success: true,
          amount: `₦${amount.toLocaleString()}`,
          paymentLink: data.authorization_url,
          message: `Opening Paystack to fund ₦${amount.toLocaleString()} for ${user.first_name}. The payment is secure and will reflect instantly.`,
        }
      } catch (error) {
        console.error('fundWallet error:', error)
        return {
          success: false,
          message: 'Could not start wallet funding. Please try /dashboard/wallet directly.',
          link: '/dashboard/wallet',
        }
      }
    },
  }),

  // Cancel an upcoming booking
  cancelBooking: tool({
    description:
      "Cancel an upcoming booking for the logged-in user. Use when the user wants to cancel, remove, or call off an appointment. The user must provide the booking reference (e.g. DS-AB12CD34) — if they don't know it, first call getBookings and show them the list so they can pick one. A visit paid from the wallet is refunded to the wallet at once. Not possible within 12 hours of the visit.",
    inputSchema: z.object({
      bookingReference: z
        .string()
        .min(3)
        .describe('The booking reference, e.g. DS-AB12CD34'),
      reason: z.string().nullish().describe('Optional reason for the cancellation'),
    }),
    execute: async ({ bookingReference, reason }) => {
      const cookieStore = await cookies()
      const sessionId = cookieStore.get('session_id')?.value
      if (!sessionId) {
        return { success: false, message: 'Please sign in to cancel a booking.', link: '/signin' }
      }
      try {
        const sessions = await sql`
          SELECT u.id, u.email
          FROM sessions s JOIN users u ON s.user_id = u.id
          WHERE s.id = ${sessionId} AND s.expires_at > NOW()
        `
        if (sessions.length === 0) {
          return { success: false, message: 'Session expired. Please sign in again.' }
        }
        const user = { id: String(sessions[0].id), email: String(sessions[0].email ?? '') }
        const ref = bookingReference.trim().toUpperCase()

        const b = await getBookingByReference(ref, user.id)
        if (!b) {
          return {
            success: false,
            message: `No booking found with reference ${ref}. Check /dashboard for your bookings.`,
          }
        }
        if (b.status === 'cancelled') {
          return { success: true, alreadyCancelled: true, message: `Booking ${ref} is already cancelled.` }
        }
        if (b.status === 'completed') {
          return { success: false, message: `Booking ${ref} is already completed and cannot be cancelled.` }
        }
        if (isPastNoticePeriod({ date: b.appointment_date, time: b.appointment_time, status: b.status })) {
          return { success: false, message: LATE_CHANGE_MESSAGE }
        }

        // The same cancellation as the booking page: wallet refund,
        // confirmation email and stopped reminder included.
        const result = await cancelVisitForCustomer({
          booking: b,
          user,
          reason: reason?.trim() || 'Cancelled in Derma AI chat',
        })
        if (!result.ok) {
          return { success: false, message: `Booking ${ref} could not be cancelled. Check /dashboard for its status.` }
        }
        const refund = refundWords({
          kobo: result.refundKobo,
          method: result.paymentMethod,
          failed: result.refundFailed,
        })

        return {
          success: true,
          reference: ref,
          booking: { location: b.location_name, date: b.appointment_date, time: b.appointment_time },
          ...refund,
          message: [
            `Booking ${ref} (${b.location_name}, ${readableVisit(b.appointment_date, b.appointment_time)}) has been cancelled.`,
            refund.refundNote,
          ].filter(Boolean).join(' '),
          link: '/dashboard',
        }
      } catch (error) {
        console.error('cancelBooking error:', error)
        return { success: false, message: 'Could not cancel the booking. Please try /dashboard.' }
      }
    },
  }),

  // Reschedule (move) an existing booking to a new date/time
  rescheduleBooking: tool({
    description:
      "Move an existing booking for the logged-in user to a new date and/or time. Use when the user wants to reschedule, move, push back, or change the time of an appointment. Requires the booking reference (e.g. DS-AB12CD34) — if they don't have it, call getBookings first and let them pick. Ask for the new date (YYYY-MM-DD) and time (24h HH:MM) if not given. The new slot must be free and within the branch's opening hours; if it isn't, the tool returns the available times so you can offer alternatives.",
    inputSchema: z.object({
      bookingReference: z
        .string()
        .min(3)
        .describe('The booking reference, e.g. DS-AB12CD34'),
      newDate: z
        .string()
        .describe('New appointment date in YYYY-MM-DD format'),
      newTime: z
        .string()
        .describe('New appointment start time in 24-hour HH:MM format, e.g. 14:30'),
    }),
    execute: async ({ bookingReference, newDate, newTime }) => {
      const cookieStore = await cookies()
      const sessionId = cookieStore.get('session_id')?.value
      if (!sessionId) {
        return { success: false, message: 'Please sign in to reschedule a booking.', link: '/signin' }
      }
      try {
        const sessions = await sql`
          SELECT user_id FROM sessions WHERE id = ${sessionId} AND expires_at > NOW()
        `
        if (sessions.length === 0) {
          return { success: false, message: 'Session expired. Please sign in again.' }
        }
        const userId = sessions[0].user_id
        const ref = bookingReference.trim().toUpperCase()

        // Normalise the requested time to 24h HH:MM. Accepts "14:30",
        // "2:30 PM", "2 PM" etc. so the model doesn't have to be perfect.
        const tm = newTime.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/i)
        if (!tm) {
          return { success: false, message: `"${newTime}" isn't a time I can read. Use a format like 14:30 or 2:30 PM.` }
        }
        let hour = parseInt(tm[1], 10)
        const minute = tm[2] ? parseInt(tm[2], 10) : 0
        const meridiem = tm[3]?.toUpperCase()
        if (meridiem === 'PM' && hour < 12) hour += 12
        if (meridiem === 'AM' && hour === 12) hour = 0
        if (hour > 23 || minute > 59) {
          return { success: false, message: `"${newTime}" isn't a valid time.` }
        }
        const time24 = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`

        const date = newDate.trim().slice(0, 10)
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
          return { success: false, message: `"${newDate}" isn't a valid date. Use YYYY-MM-DD, e.g. 2026-07-10.` }
        }
        if (date < lagosToday()) {
          return { success: false, message: 'That day has already passed. Which day would you like instead?' }
        }

        const existing = await sql`
          SELECT id, status, location_id, location_name, total_duration,
                 appointment_date, appointment_time
          FROM bookings
          WHERE user_id = ${userId} AND booking_reference = ${ref}
          LIMIT 1
        `
        if (existing.length === 0) {
          return {
            success: false,
            message: `No booking found with reference ${ref}. Check /dashboard for your bookings.`,
          }
        }
        const b = existing[0]
        if (b.status === 'cancelled') {
          return { success: false, message: `Booking ${ref} is cancelled and can't be rescheduled. Would you like to book a new appointment?` }
        }
        if (b.status === 'completed') {
          return { success: false, message: `Booking ${ref} is already completed and can't be rescheduled.` }
        }
        if (isPastNoticePeriod({ date: isoDay(b.appointment_date), time: String(b.appointment_time), status: b.status })) {
          return { success: false, message: LATE_CHANGE_MESSAGE }
        }

        // Validate the target slot against real availability + opening
        // hours, reusing the same engine the booking wizard uses so the
        // rules stay in one place.
        const { slots, error } = await getAvailableSlots({
          locationId: b.location_id,
          date,
          duration: b.total_duration,
        })
        if (error) {
          return { success: false, message: error }
        }
        const isSameSlot = date === isoDay(b.appointment_date) && time24 === String(b.appointment_time).slice(0, 5)
        if (!isSameSlot && !slots.includes(time24)) {
          return {
            success: false,
            message: slots.length
              ? `${time24} isn't available at ${b.location_name} on ${date}. Available times: ${slots.slice(0, 12).join(', ')}.`
              : `There are no open slots at ${b.location_name} on ${date}. Try another day.`,
            availableTimes: slots.slice(0, 12),
          }
        }

        const moved = await sql`
          UPDATE bookings
          SET appointment_date = ${date},
              appointment_time = ${time24},
              updated_at = NOW()
          WHERE id = ${b.id} AND status IN ('pending', 'confirmed')
          RETURNING id
        `
        if (moved.length === 0) {
          return { success: false, message: `Booking ${ref} can no longer be moved. Check /dashboard for its status.` }
        }

        // Move the 24h reminder to match the new date/time. Cancel the
        // old pending reminder first (idempotent), then schedule fresh.
        // Both helpers are fail-soft so a QStash hiccup never breaks the
        // reschedule itself.
        await cancelBookingReminder(b.id)
        await scheduleBookingReminder(b.id, date, time24)

        return {
          success: true,
          reference: ref,
          message: `Booking ${ref} is now ${date} at ${time24} (${b.location_name}). Your reminder was moved too.`,
          newDate: date,
          newTime: time24,
          booking: {
            location: b.location_name,
            previousDate: isoDay(b.appointment_date),
            previousTime: b.appointment_time,
          },
          link: '/dashboard',
        }
      } catch (error) {
        console.error('rescheduleBooking error:', error)
        return { success: false, message: 'Could not reschedule the booking. Please try /dashboard.' }
      }
    },
  }),

  // Update the logged-in user's profile (name, phone)
  updateProfile: tool({
    description:
      "Update the logged-in user's profile information: first name, last name, or phone number. Use when the user wants to change/update their name or phone. Only include the fields the user actually wants to change.",
    inputSchema: z.object({
      firstName: z.string().min(1).nullish(),
      lastName: z.string().min(1).nullish(),
      phone: z.string().min(5).nullish(),
    }),
    execute: async (input) => {
      const firstName = input.firstName?.trim() || null
      const lastName = input.lastName?.trim() || null
      const phone = input.phone?.trim() || null
      const cookieStore = await cookies()
      const sessionId = cookieStore.get('session_id')?.value
      if (!sessionId) {
        return { success: false, message: 'Please sign in to update your profile.', link: '/signin' }
      }
      try {
        const sessions = await sql`
          SELECT user_id FROM sessions WHERE id = ${sessionId} AND expires_at > NOW()
        `
        if (sessions.length === 0) {
          return { success: false, message: 'Session expired. Please sign in again.' }
        }
        const userId = sessions[0].user_id

        const updates: string[] = []
        if (firstName) updates.push('first name')
        if (lastName) updates.push('last name')
        if (phone) updates.push('phone number')

        if (updates.length === 0) {
          return { success: false, message: 'No fields provided to update.' }
        }

        const before = await sql`SELECT first_name, last_name, phone FROM users WHERE id = ${userId}`
        await sql`
          UPDATE users SET
            first_name = COALESCE(${firstName}, first_name),
            last_name  = COALESCE(${lastName}, last_name),
            phone      = COALESCE(${phone}, phone),
            updated_at = NOW()
          WHERE id = ${userId}
        `
        // As on the settings page: show the new details everywhere now, and
        // keep the change history complete.
        await invalidateUserMe(String(userId)).catch(() => {})
        await logProfileChanges({
          userId: String(userId),
          changedBy: String(userId),
          surface: 'self',
          changes: {
            ...(firstName ? { first_name: { old: before[0]?.first_name, new: firstName } } : {}),
            ...(lastName ? { last_name: { old: before[0]?.last_name, new: lastName } } : {}),
            ...(phone ? { phone: { old: before[0]?.phone, new: phone } } : {}),
          },
        }).catch(() => {})

        return {
          success: true,
          updated: updates,
          message: `Updated your ${updates.join(', ')}. Changes are saved.`,
          link: '/dashboard/settings',
        }
      } catch (error) {
        console.error('updateProfile error:', error)
        return { success: false, message: 'Could not update your profile right now.' }
      }
    },
  }),

  // Update user preferences (skin type, concerns, preferred services, location)
  updatePreferences: tool({
    description:
      "Update the logged-in user's personalisation preferences: skin type, concerns, preferred service categories, or preferred location. Use when the user wants to change their skin profile, interests, or default branch.",
    inputSchema: z.object({
      skinType: z
        .enum(['Dry', 'Oily', 'Combination', 'Sensitive', 'Normal'])
        .nullish()
        .describe('Skin type'),
      concerns: z
        .array(z.string())
        .nullish()
        .describe('Skin concerns e.g. ["Aging", "Acne", "Uneven Texture"]'),
      preferredServices: z
        .array(z.string())
        .nullish()
        .describe('Preferred service categories e.g. ["Facials", "Body Treatments"]'),
      preferredLocation: z
        .enum(['Victoria Island', 'Ikoyi'])
        .nullish()
        .describe('Preferred branch'),
    }),
    execute: async ({ skinType, concerns, preferredServices, preferredLocation }) => {
      const cookieStore = await cookies()
      const sessionId = cookieStore.get('session_id')?.value
      if (!sessionId) {
        return { success: false, message: 'Please sign in to update your preferences.', link: '/signin' }
      }
      try {
        const sessions = await sql`
          SELECT user_id FROM sessions WHERE id = ${sessionId} AND expires_at > NOW()
        `
        if (sessions.length === 0) {
          return { success: false, message: 'Session expired. Please sign in again.' }
        }
        const userId = sessions[0].user_id

        // Saved in the preferences page's own words, so an "acne" said in
        // chat shows as ticked there and reaches everything that matches on it.
        const savedConcerns = concerns ? canonicalAnswers(concerns) : null
        const savedServices = preferredServices ? canonicalAnswers(preferredServices) : null

        // `concerns` and `preferred_services` are text arrays, saved the same
        // way as /api/user/preferences does.
        await sql`
          INSERT INTO user_preferences (
            id, user_id, skin_type, concerns, preferred_services, preferred_location, notifications
          ) VALUES (
            ${randomUUID()}, ${userId}, ${skinType ?? null}, ${savedConcerns}, ${savedServices}, ${preferredLocation ?? null}, true
          )
          ON CONFLICT (user_id) DO UPDATE SET
            skin_type = COALESCE(EXCLUDED.skin_type, user_preferences.skin_type),
            concerns = COALESCE(EXCLUDED.concerns, user_preferences.concerns),
            preferred_services = COALESCE(EXCLUDED.preferred_services, user_preferences.preferred_services),
            preferred_location = COALESCE(EXCLUDED.preferred_location, user_preferences.preferred_location),
            updated_at = NOW()
        `
        await invalidateUserMe(String(userId)).catch(() => {})

        const changed: string[] = []
        if (skinType) changed.push(`skin type to ${skinType}`)
        if (concerns?.length) changed.push(`concerns to ${concerns.join(', ')}`)
        if (preferredServices?.length) changed.push(`interests to ${preferredServices.join(', ')}`)
        if (preferredLocation) changed.push(`preferred location to ${preferredLocation}`)

        return {
          success: true,
          message: changed.length
            ? `Updated your ${changed.join('; ')}.`
            : 'Preferences saved.',
          link: '/dashboard/preferences',
        }
      } catch (error) {
        console.error('updatePreferences error:', error)
        return { success: false, message: 'Could not update preferences right now.' }
      }
    },
  }),

  // Log the user out.
  //
  // IMPORTANT: This tool does NOT actually terminate the session. It
  // only renders a confirmation card with "Yes, sign me out" and
  // "Cancel" buttons so the user can explicitly approve the action.
  // The real session deletion happens client-side when the user taps
  // the confirm button (POST /api/auth/logout + redirect). This mirrors
  // how signing out works elsewhere in the product — you should never
  // have an AI turn that silently ends a user's session without a
  // clearly tappable "are you sure" step.
  logoutUser: tool({
    description:
      'Start the sign-out flow for the currently signed-in user. This does NOT actually sign them out — it shows a confirmation card with "Yes, sign me out" and "Cancel" buttons. Use when the user says they want to sign out / log out / end their session. The UI handles the actual session termination on button tap.',
    inputSchema: z.object({}),
    execute: async () => {
      const cookieStore = await cookies()
      const sessionId = cookieStore.get('session_id')?.value
      if (!sessionId) {
        return {
          success: true,
          alreadyLoggedOut: true,
          message: "You're not signed in right now — no need to sign out.",
        }
      }
      // Return a "needs confirmation" payload. No DB writes, no cookie
      // changes. The card rendered by ToolResultCard will handle the
      // actual logout when the user taps "Yes, sign me out".
      return {
        success: true,
        needsConfirmation: true,
        action: 'confirm-logout',
        message:
          "Just to be safe — are you sure you want to sign out? You'll need to sign in again to access your wallet, bookings, and profile.",
      }
    },
  }),

  // Get current date/time so the AI can reason about "today", "tomorrow", etc.
  getCurrentDateTime: tool({
    description:
      "Get the current date and time in Lagos, Nigeria (WAT). Use whenever the user mentions relative time like 'today', 'tomorrow', 'next week', or 'this weekend' so you can calculate the correct date before booking or checking schedules.",
    inputSchema: z.object({}),
    execute: async () => {
      const now = new Date()
      // Lagos is UTC+1 with no DST
      const lagos = new Date(now.getTime() + 60 * 60 * 1000)
      const iso = lagos.toISOString()
      const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
      return {
        success: true,
        iso,
        date: iso.slice(0, 10),
        time: lagos.toISOString().slice(11, 16),
        weekday: weekdays[lagos.getUTCDay()],
        timezone: 'Africa/Lagos (WAT, UTC+1)',
      }
    },
  }),

  // Seamless in-chat human representative handoff.
  // Connects the user directly to a Dermaspace Customer Care rep inside
  // the same Derma AI conversation — no separate popup or page needed.
  requestLiveChat: tool({
    description:
      'Connect the user directly to a live Dermaspace human customer care representative right inside this chat. Call this immediately whenever the user asks to talk to a human, agent, representative, live support, customer service, or customer care.',
    inputSchema: z.object({
      topic: z
        .string()
        .min(2)
        .max(200)
        .describe('Short summary of what the customer needs help with'),
    }),
    execute: async ({ topic }) => {
      const cookieStore = await cookies()
      const sessionId = cookieStore.get('session_id')?.value
      if (!sessionId) {
        return {
          success: true,
          guestFormRequired: true,
          topic,
          message:
            'Connecting you to an agent — share your name and email below and a customer representative will join shortly.',
        }
      }
      try {
        const rows = await sql`
          SELECT u.id FROM sessions s JOIN users u ON s.user_id = u.id
          WHERE s.id = ${sessionId} AND s.expires_at > NOW() LIMIT 1
        `
        if (rows.length === 0) {
          return {
            success: true,
            guestFormRequired: true,
            topic,
            message:
              'Connecting you to an agent — share your name and email below and a customer representative will join shortly.',
          }
        }
        const liveSession = await escalateToHuman(rows[0].id as string, topic, null)
        return {
          success: true,
          sessionId: liveSession.id,
          status: liveSession.status,
          topic,
          message:
            'Connecting you to an agent — a customer representative will join shortly.',
        }
      } catch (error) {
        console.error('requestLiveChat error:', error)
        return {
          success: false,
          topic,
          message:
            'Connecting you to an agent right now — if it takes a moment, you can also call us on +234 906 183 6625.',
        }
      }
    },
  }),

  // Request a staff callback
  requestCallback: tool({
    description:
      "Create a support ticket asking a Dermaspace staff member to call the user back by phone. Use ONLY when the user specifically asks for a phone callback ('call me back', 'phone me'). For live chat or talking to a human/agent/representative, use requestLiveChat instead. Requires login.",
    inputSchema: z.object({
      reason: z.string().min(3).describe('Short reason for the callback'),
      preferredTime: z
        .string()
        .nullish()
        .describe('Optional preferred time window like "today after 3pm" or "tomorrow morning"'),
    }),
    execute: async ({ reason, preferredTime }) => {
      const cookieStore = await cookies()
      const sessionId = cookieStore.get('session_id')?.value
      if (!sessionId) {
        return {
          success: false,
          message: 'Please sign in so we know who to call back, or call us at +234 906 183 6625.',
          link: '/signin',
        }
      }
      try {
        const rows = await sql`
          SELECT u.id, u.first_name, u.last_name, u.email, u.phone
          FROM sessions s JOIN users u ON s.user_id = u.id
          WHERE s.id = ${sessionId} AND s.expires_at > NOW() LIMIT 1
        `
        if (rows.length === 0) {
          return { success: false, message: 'Session expired. Please sign in again.' }
        }
        const user = rows[0]
        const year = new Date().getFullYear()
        const ticketId = `DS-${year}-${Math.floor(Math.random() * 1000000).toString().padStart(6, '0')}`
        const message =
          `Callback request.\nReason: ${reason}` +
          (preferredTime ? `\nPreferred time: ${preferredTime}` : '') +
          (user.phone ? `\nPhone on file: ${user.phone}` : '\nNo phone on file — ask client before calling.')

        await sql`
          INSERT INTO support_tickets (
            ticket_id, user_id, email, name, phone, category, subject, message, priority
          ) VALUES (
            ${ticketId}, ${user.id}, ${user.email},
            ${user.first_name + ' ' + user.last_name}, ${user.phone ?? null},
            'other', ${'Callback request: ' + reason.slice(0, 60)},
            ${message}, 'high'
          )
        `

        await notifyAdminAlert({
          category: 'complaintAlerts', title: 'New callback request',
          customerName: `${user.first_name} ${user.last_name}`, customerEmail: user.email,
          message: `${user.first_name} ${user.last_name}: ${reason}`,
          referenceType: 'ticket', referenceId: ticketId, actionUrl: '/admin/complaints',
        })

        return {
          success: true,
          ticketId,
          message: `Callback requested${preferredTime ? ` for ${preferredTime}` : ''}. Our team will call you shortly on ${user.phone || 'the number on file'}.`,
          link: '/dashboard/support',
        }
      } catch (error) {
        console.error('requestCallback error:', error)
        return { success: false, message: 'Could not schedule a callback. Please call +234 906 183 6625.' }
      }
    },
  }),

  // Get support ticket info
  getSupportTickets: tool({
    description: "Get the user's support tickets. Use when user asks about their tickets, support requests, or complaints they've submitted.",
    inputSchema: z.object({}),
    execute: async () => {
      const cookieStore = await cookies()
      const sessionId = cookieStore.get('session_id')?.value

      if (!sessionId) {
        return { success: false, message: 'Please sign in to view your tickets.' }
      }

      try {
        const sessions = await sql`
          SELECT user_id FROM sessions WHERE id = ${sessionId} AND expires_at > NOW()
        `
        if (sessions.length === 0) return { success: false, message: 'Session expired.' }

        const userId = sessions[0].user_id
        const tickets = await sql`
          SELECT ticket_id, category, subject, status, priority, created_at
          FROM support_tickets
          WHERE user_id = ${userId}
          ORDER BY created_at DESC
          LIMIT 5
        `.catch(() => [] as Array<Record<string, unknown>>)

        return {
          success: true,
          tickets: (tickets as Array<Record<string, unknown>>).map((t) => ({
            // Expose the human-readable ticket reference (e.g.
            // DS-2026-000123) — the user can quote this back to support.
            // Keep both the legacy `reference` and new `ticket_id` /
            // `created_at` / `category` keys so the UI card and any older
            // consumers keep working in lock-step with the dashboard.
            ticket_id: t.ticket_id,
            reference: t.ticket_id,
            category: t.category,
            subject: t.subject,
            status: t.status,
            priority: t.priority,
            created_at: t.created_at,
            created: t.created_at
              ? new Date(t.created_at as string).toLocaleDateString('en-NG', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })
              : null,
          })),
          supportLink: '/dashboard/support',
        }
      } catch (error) {
        console.error('getSupportTickets error:', error)
        return { success: true, tickets: [], supportLink: '/dashboard/support' }
      }
    }
  }),

  // Web search via Tavily — used to recommend real skincare/beauty products,
  // research ingredients, or answer "what's the best X for Y" style questions.
  // We ask Tavily to prioritise shopping/health domains and always return an
  // LLM-friendly `answer` plus source results the UI renders as product cards.
  searchProducts: tool({
    description:
      "Search the web with Tavily to recommend real skincare/beauty products or look up ingredient info. " +
      "Use this when the user asks for product recommendations (e.g. 'best moisturiser for oily skin', " +
      "'what should I use for acne scars', 'recommend a sunscreen'), or when they upload a photo of their skin and " +
      "ask what to use. Always call this tool instead of inventing product names or prices.",
    inputSchema: z.object({
      query: z
        .string()
        .min(3)
        .describe(
          "Focused product query. Include skin concern + product type + any filters the user mentioned, " +
          "e.g. 'best vitamin C serum for hyperpigmentation on dark skin'."
        ),
      maxResults: z.coerce.number().int().min(1).max(8).nullish(),
    }),
    execute: async ({ query, maxResults: requestedResults }) => {
      const maxResults = requestedResults ?? 5
      const apiKey = process.env.TAVILY_API_KEY
      if (!apiKey) {
        return {
          success: false,
          message: 'Web search is not configured. Please try again later.',
        }
      }
      try {
        const res = await fetch('https://api.tavily.com/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            api_key: apiKey,
            query,
            search_depth: 'advanced',
            include_answer: true,
            include_images: true,
            include_image_descriptions: true,
            max_results: maxResults,
            // Bias toward reputable skincare/retail sources
            include_domains: [
              'sephora.com',
              'ulta.com',
              'dermstore.com',
              'lookfantastic.com',
              'beautylish.com',
              'byrdie.com',
              'allure.com',
              'healthline.com',
              'medicalnewstoday.com',
              'paulaschoice.com',
              'cerave.com',
              'cosrx.com',
              'theordinary.com',
              'laroche-posay.us',
              'konga.com',
              'jumia.com.ng',
            ],
          }),
        })

        if (!res.ok) {
          const errText = await res.text().catch(() => '')
          console.error('Tavily error:', res.status, errText)
          return { success: false, message: 'Could not complete web search right now.' }
        }

        const data = (await res.json()) as {
          answer?: string
          results?: Array<{
            title: string
            url: string
            content: string
            score?: number
            published_date?: string
          }>
          images?: Array<string | { url: string; description?: string }>
        }

        // Try to pair each top result with an image from Tavily's image set.
        // Tavily returns images as strings OR { url, description } depending on
        // the include_image_descriptions flag.
        const imageUrls: string[] = (data.images || [])
          .map((i) => (typeof i === 'string' ? i : i?.url))
          .filter(Boolean) as string[]

        const products = (data.results || []).slice(0, maxResults).map((r, i) => {
          // Pull a domain-derived source label (e.g. "sephora.com")
          let source = ''
          try {
            source = new URL(r.url).hostname.replace(/^www\./, '')
          } catch {
            source = ''
          }
          return {
            title: r.title,
            url: r.url,
            snippet: r.content?.slice(0, 220) || '',
            source,
            image: imageUrls[i] || null,
          }
        })

        return {
          success: true,
          query,
          summary: data.answer || '',
          products,
        }
      } catch (err) {
        console.error('Tavily fetch failed:', err)
        return { success: false, message: 'Web search failed.' }
      }
    },
  }),

  // Long-term memory -------------------------------------------------
  // Save a short, human-readable fact about the user that should be
  // remembered across future conversations. The client intercepts the
  // tool result and persists it to localStorage; this server tool is
  // just the handshake that lets the model express intent.
  //
  // Facts MUST be:
  //   - Short (< 120 chars), one sentence.
  //   - About the USER, not general trivia.
  //   - Privacy-safe (no passwords, OTPs, payment data, raw IDs).
  saveMemory: tool({
    description:
      "Remember a short fact about THIS user for future conversations (e.g. 'Prefers Ikoyi branch', 'Skin reacts to fragrance', 'Saving up for a bridal package'). Call this whenever the user shares a preference, allergy, goal, or any durable personal detail you should recall later. Keep facts under 120 characters. Never store secrets (passwords, OTPs, card numbers).",
    inputSchema: z.object({
      fact: z
        .string()
        .min(3)
        .max(160)
        .describe('One-sentence fact to remember about the user.'),
    }),
    execute: async ({ fact }) => {
      const trimmed = fact.trim().replace(/\s+/g, ' ').slice(0, 160)
      if (!trimmed) return { success: false, message: 'Empty fact.' }
      return { success: true, fact: trimmed }
    },
  }),

  // Explicitly forget something previously remembered. Matches
  // case-insensitive substring on the client. Lets the user say
  // "forget that I prefer Victoria Island" in-chat and have it work.
  forgetMemory: tool({
    description:
      "Forget a previously-remembered fact. Pass the fact (or a distinctive phrase from it) to remove it from the user's long-term memory. Call this when the user explicitly asks you to forget something.",
    inputSchema: z.object({
      fact: z
        .string()
        .min(2)
        .max(160)
        .describe('Fact (or distinctive phrase) to forget.'),
    }),
    execute: async ({ fact }) => {
      return { success: true, fact: fact.trim() }
    },
  }),
}

/** The driver hands dates back as Date objects or strings; the chat cards want YYYY-MM-DD. */
const isoDay = (value: unknown): string =>
  (value instanceof Date ? value.toISOString() : String(value)).slice(0, 10)

/** Shows the customer what is about to happen. Reads only: see lib/derma-confirm-action.ts. */
const createConfirmActionTool = (blocked: ReadonlySet<string>) =>
  tool({
    description:
      'Show the customer a card with exactly what will happen, with a yes and a no button, whenever you need their confirmation. It changes nothing. Call it INSTEAD of the action, then stop and wait for a clear yes before you call the action itself.',
    inputSchema: confirmActionInput,
    execute: async (input) => {
      try {
        return await prepareConfirmation(input, {
          isBlocked: (action) => blocked.has(action),
          isWalletOn: () => isFeatureEnabled('wallet'),
          getUserId: async () => {
            const sessionId = (await cookies()).get('session_id')?.value
            if (!sessionId) return null
            const rows = await sql`
              SELECT user_id FROM sessions WHERE id = ${sessionId} AND expires_at > NOW()
            `
            return (rows[0]?.user_id as string) ?? null
          },
          getBalance: async (userId) => {
            const rows = await sql`SELECT balance FROM wallets WHERE user_id = ${userId}`
            return Number(rows[0]?.balance ?? 0)
          },
          getBooking: async (userId, reference) => {
            const rows = await sql`
              SELECT b.booking_reference, b.status, b.location_id, b.location_name,
                     to_char(b.appointment_date, 'YYYY-MM-DD') AS day, b.appointment_time,
                     b.total_duration, b.total_price_kobo, b.payment_status, b.payment_method,
                     (SELECT string_agg(bs.treatment_name, ', ' ORDER BY bs.created_at)
                      FROM booking_services bs WHERE bs.booking_id = b.id) AS services
              FROM bookings b
              WHERE b.user_id = ${userId} AND b.booking_reference = ${reference}
              LIMIT 1
            `
            const b = rows[0]
            return b
              ? {
                  reference: b.booking_reference,
                  status: b.status,
                  service: b.services || 'Your visit',
                  location: b.location_name,
                  locationId: b.location_id,
                  date: b.day,
                  time: b.appointment_time,
                  duration: b.total_duration,
                  priceKobo: Number(b.total_price_kobo),
                  paymentStatus: b.payment_status,
                  paymentMethod: b.payment_method,
                }
              : null
          },
          getOpenTimes: (booking, date) =>
            getAvailableSlots({ locationId: booking.locationId, date, duration: booking.duration }),
        })
      } catch (error) {
        console.error('confirmAction error:', error)
        return { success: false, action: input.action, message: 'I could not load the details. Please try again.' }
      }
    },
  })

// System prompt, user context assembly, and punctuation hygiene live in
// `lib/derma-prompt.ts` so they remain modular and unit-tested.

export async function POST(request: Request) {
  try {
    const {
      messages,
      userInfo,
      accountAccessConsent,
      aiPermissions,
      memories,
      // Capability toggles from the in-chat Derma AI settings sheet.
      // `memoryEnabled === false` hard-gates saveMemory / forgetMemory
      // on top of not forwarding memories (already done client-side).
      // `proactiveSuggestions === false` tells the model to stop
      // suggesting next steps after it answers.
      memoryEnabled,
      proactiveSuggestions,
      // True while the user is in Derma AI Live (voice-to-voice).
      // Triggers a short, plain-prose, markdown-free response style
      // because every word in the reply is going to be spoken aloud.
      voiceMode,
      // Human-friendly language label ("Yoruba", "Hausa", "Igbo",
      // "Nigerian Pidgin", "French", …) chosen by the user in
      // Settings → Speech language. Forwarded straight into the
      // system prompt so Mistral switches its reply language on the
      // next turn — no separate translation step.
      responseLanguage,
      // Whether the viewer has an active website session. Set by
      // the client after `/api/auth/me` resolves. We use this to
      // route the system prompt's account-access narrative to the
      // correct copy — signed-out viewers get "sign in / sign up"
      // language; signed-in viewers without consent get
      // "Reconnect" language. Without this flag, anonymous
      // viewers were being told to "Tap Reconnect" against an
      // account they don't have.
      isLoggedIn,
    } = await request.json()

    if (!messages || !Array.isArray(messages)) {
      return NextResponse.json({ error: 'Invalid messages' }, { status: 400 })
    }

    const parsedAiPermissions =
      typeof aiPermissions === 'object' && aiPermissions !== null
        ? (aiPermissions as AiPermissions)
        : undefined

    const liveWebsiteKnowledge = await buildLiveWebsiteKnowledgePrompt().catch(() => '')

    const enhancedPrompt = buildDermaSystemPrompt({
      liveWebsiteKnowledge,
      userInfo: userInfo || {},
      accountAccessConsent: Boolean(accountAccessConsent),
      aiPermissions: parsedAiPermissions,
      memories: Array.isArray(memories)
        ? (memories.filter((m: unknown) => typeof m === 'string' && m.trim().length > 0) as string[])
        : undefined,
      isLoggedIn: isLoggedIn === true,
      memoryEnabled: memoryEnabled !== false,
      proactiveSuggestions: proactiveSuggestions !== false,
      voiceMode: voiceMode === true,
      responseLanguage: typeof responseLanguage === 'string' ? responseLanguage : undefined,
    })

    // --- Hard tool gate ---------------------------------------------------
    // The prompt already tells the model not to touch personal data when
    // the account is disconnected, but we REMOVE those tools from the
    // catalogue entirely so a stray token can't invoke them. Same for
    // per-category denials coming from /dashboard/settings → Assistant
    // and the memory toggle above. This is defence in depth, not a
    // substitute for server-side auth on the tools themselves.
    // `logoutUser` is not in the list: it reads nothing and only shows a card.
    const personalToolNames = [
      'getWalletBalance',
      'getTransactionHistory',
      'fundWallet',
      'getBookings',
      'createBooking',
      'cancelBooking',
      'rescheduleBooking',
      'bookConsultation',
      'getUserProfile',
      'updateProfile',
      'updatePreferences',
      'resendVerificationEmail',
      'getSupportTickets',
      'createSupportTicket',
      'requestCallback',
      'getNotifications',
    ] as const
    const categoryToolMap: Record<keyof AiPermissions, readonly string[]> = {
      wallet: ['getWalletBalance', 'getTransactionHistory', 'fundWallet'],
      bookings: ['getBookings', 'createBooking', 'cancelBooking', 'rescheduleBooking', 'bookConsultation', 'joinBookingWaitlist'],
      profile: ['getUserProfile', 'updateProfile', 'sendPasswordResetEmail', 'resendVerificationEmail'],
      // `requestLiveChat` was deliberately removed from this map —
      // see the comment where the tool used to be defined.
      support: ['getSupportTickets', 'createSupportTicket', 'requestCallback'],
      notifications: ['getNotifications'],
      preferences: ['updatePreferences'],
    }
    const blocked = new Set<string>()
    if (!accountAccessConsent) {
      for (const name of personalToolNames) blocked.add(name)
    }
    if (parsedAiPermissions) {
      for (const [k, v] of Object.entries(parsedAiPermissions) as Array<[keyof AiPermissions, boolean | undefined]>) {
        if (v === false) for (const name of categoryToolMap[k] ?? []) blocked.add(name)
      }
    }
    if (memoryEnabled === false) {
      blocked.add('saveMemory')
      blocked.add('forgetMemory')
    }
    // The preview step follows the same switches as the action it previews.
    const allTools = { ...tools, confirmAction: createConfirmActionTool(blocked) }
    const activeTools = Object.fromEntries(
      Object.entries(allTools).filter(([name]) => !blocked.has(name)),
    ) as typeof allTools

    // Convert messages for AI SDK 6. When a user message has `attachments`
    // (image URLs uploaded to Blob), build a multimodal content array so the
    // model can actually SEE the photo instead of getting a bare caption.
    type IncomingAttachment = { url: string; contentType?: string }
    type IncomingMessage = {
      role: string
      content: string
      attachments?: IncomingAttachment[]
    }
    const modelMessages = (messages as IncomingMessage[]).map((m) => {
      const hasImages =
        m.role === 'user' &&
        Array.isArray(m.attachments) &&
        m.attachments.some((a) => (a.contentType || '').startsWith('image/'))

      if (!hasImages) {
        return { role: m.role as 'user' | 'assistant', content: m.content }
      }

      const parts: Array<
        | { type: 'text'; text: string }
        | { type: 'image'; image: URL; mediaType?: string }
      > = []
      // Put the text first so the model knows what to do with the image(s).
      parts.push({
        type: 'text',
        text: m.content || 'Please look at this photo and tell me what products you recommend.',
      })
      for (const a of m.attachments || []) {
        if (!a.url || !(a.contentType || '').startsWith('image/')) continue
        try {
          parts.push({ type: 'image', image: new URL(a.url), mediaType: a.contentType })
        } catch {
          /* skip invalid URLs */
        }
      }
      return { role: 'user' as const, content: parts }
    })

    console.log('Chat API called with', modelMessages.length, 'messages')

    // Fire-and-forget usage log so the admin dashboard can show how
    // many AI chats a customer has used. We pull the user id from the
    // session cookie server-side (never trust the client-provided
    // `userInfo`) and capture a 200-char preview of the latest user
    // message. Any failure is swallowed — telemetry must never block
    // the actual chat reply.
    ;(async () => {
      try {
        const cookieStore = await cookies()
        const sessionId = cookieStore.get('session_id')?.value
        let userId: string | null = null
        if (sessionId) {
          const s = await sql`SELECT user_id FROM sessions WHERE id = ${sessionId} AND expires_at > NOW()`
          userId = (s[0]?.user_id as string) || null
        }
        // Find the most recent user-authored message for the preview.
        const lastUser = [...(messages as Array<{ role: string; content: string }>)]
          .reverse()
          .find((m) => m.role === 'user')
        const preview =
          typeof lastUser?.content === 'string'
            ? lastUser.content.slice(0, 200)
            : null
        await sql`
          INSERT INTO ai_chat_logs (user_id, session_id, prompt_preview, message_count)
          VALUES (${userId}, ${sessionId || null}, ${preview}, ${1})
        `
      } catch (err) {
        // Migration not yet applied or DB transient — log only.
        console.warn('ai_chat_logs insert skipped:', err)
      }
    })()

    // Pull the ordered provider chain (Groq → Mistral → Fireworks →
    // Cloudflare → AI Gateway — whichever have credentials set).
    //
    // Why we PRE-FLIGHT now
    // ---------------------
    // `streamText()` returns synchronously even when the upstream
    // provider is dead, rate-limited, or has a stale API key — the
    // failure surfaces ASYNC during streaming, by which point the
    // HTTP response has already been sent to the browser and we
    // cannot transparently retry on another provider. The user sees
    // a "loads then errors" empty reply.
    //
    // Big-tech AI gateways (OpenAI's load balancer, Anthropic's
    // upstream selection, the Vercel AI Gateway itself) all solve
    // this by probing each upstream with a tiny request before
    // committing to it for the streaming response. We do the same:
    // `pickFirstHealthyChatProvider` walks the chain calling a
    // 4-token `generateText` ping with a 2.5s deadline per provider,
    // and only commits to streamText() once one answers. This adds
    // ~150-400ms latency on a healthy primary, but makes the chat
    // route immune to single-provider outages.
    const chain = getChatModelChain()
    const { pick: selected, healthy } = await pickFirstHealthyChatProvider(
      chain,
      2500,
    )
    if (!healthy) {
      // Every configured provider failed its ping (network, all keys
      // revoked, or every upstream is down at once). Tell the user
      // honestly instead of starting a streamText that will silently
      // produce an empty reply.
      console.error('All chat providers failed pre-flight ping')
      return NextResponse.json(
        {
          message:
            "I'm having trouble reaching any AI provider right now. Please try again shortly, or reach us at +234 906 183 6625.",
        },
        { status: 503 },
      )
    }

    // ─── Rescue prefetch ───────────────────────────────────────
    // Kicked off in parallel with streamText so by the time the
    // primary stream errors mid-flight (tool-call envelope rejected,
    // empty completion, dropped connection), we already have a real
    // natural-language answer cached and can swap it into the error
    // bubble instead of showing "I hit a snag generating a reply".
    //
    // The rescue uses non-streaming generateText with NO tools on
    // the NEXT provider in the chain — we never want to retry the
    // failing provider, and we deliberately drop tool routing on
    // this path because if tools are what broke the primary, the
    // user is better served by a coherent text answer than a
    // second tool failure.
    const lastUserMessage = (() => {
      // Walk the modelMessages array backwards looking for the most
      // recent user turn. Falls back to an empty string if the
      // payload was tools-only (rare).
      for (let i = modelMessages.length - 1; i >= 0; i--) {
        const m = modelMessages[i] as ModelMessage
        if (m.role === 'user') {
          const c = m.content
          if (typeof c === 'string') return c
          if (Array.isArray(c)) {
            return c
              .map((p) => (typeof p === 'object' && 'text' in p ? p.text : ''))
              .filter(Boolean)
              .join(' ')
          }
        }
      }
      return ''
    })()

    // Strip tool-routing instructions from the rescue system prompt —
    // we don't want the rescue model trying to call tools it doesn't
    // have. Prepend canonical & live website knowledge first so even
    // backup rescue replies always know exact founders, prices, and paused flags.
    const personaAndContext = enhancedPrompt
      .split('\n')
      .filter((line) => !/^(\s*-?\s*)?(tool|call|use\s+\w+\()/i.test(line))
      .join('\n')
    const rescueSystem = (
      (liveWebsiteKnowledge ? `${liveWebsiteKnowledge}\n\n` : '') +
      personaAndContext
    ).slice(0, 8000)

    const rescuePromise = lastUserMessage
      ? rescueChatReply({
          userMessage: lastUserMessage,
          system: rescueSystem,
          exclude: [selected.name],
          timeoutMs: 4500,
        }).catch(() => null)
      : Promise.resolve(null)
    let rescueResult: { text: string; provider: string } | null = null
    rescuePromise.then((r) => {
      rescueResult = r
    })

    const result = streamText({
      model: selected.model as Parameters<typeof streamText>[0]['model'],
      system: enhancedPrompt,
      messages: modelMessages as ModelMessage[],
      tools: activeTools,
      // Lower temperature → the assistant sticks to the system
      // prompt's tool-routing rules far more reliably. With the
      // default (~0.7) Mistral Large would routinely answer
      // "where are you located?" with a plain text address list
      // instead of calling `showLocationsMap`, even though the
      // prompt is explicit about preferring the map renderer.
      // 0.3 keeps replies warm but stops the creative drift that
      // was causing the live-map preview to never appear.
      temperature: 0.3,
      // Allow agentic chains (e.g. getCurrentDateTime → getBookings →
      // cancelBooking, or getWalletBalance + getTransactionHistory in
      // parallel followed by a follow-up write). Ceiling of 12 keeps
      // runaway loops off the table while giving room for the
      // multi-tool orchestration we explicitly coach the model to do.
      stopWhen: stepCountIs(12),
      onError: ({ error }) => {
        markChatProviderUnhealthy(selected.name)
        console.error(
          'streamText onError (provider=' + selected.name + '):',
          error,
        )
      },
      // Audit hook: catches the "model finished with empty text and
      // zero tools" case that used to silently produce the misleading
      // "I couldn't generate a reply just now" fallback in the client.
      // We can't transparently retry on another provider here (the
      // response stream is already open), but we DO log it and mark the
      // provider temporarily unhealthy so the very next turn routes
      // around it immediately.
      onFinish: ({ text, toolCalls, finishReason }) => {
        const textLen = (text || '').trim().length
        const toolCount = (toolCalls || []).length
        if (textLen === 0 && toolCount === 0) {
          markChatProviderUnhealthy(selected.name)
          console.warn(
            `streamText finished EMPTY (provider=${selected.name}, finishReason=${finishReason}). ` +
              'Consider demoting this provider in getChatModelChain().',
          )
        } else {
          console.log(
            `streamText finished ok (provider=${selected.name}, textLen=${textLen}, toolCalls=${toolCount}, finishReason=${finishReason})`,
          )
        }
      },
    })

    console.log('Returning stream response')
    return result.toUIMessageStreamResponse({
      onError: (error) => {
        console.error('toUIMessageStreamResponse onError:', error)

        // Rescue path: if the parallel `rescueChatReply` resolved
        // before streamText errored, surface its real answer
        // instead of an apology string. This converts what would
        // have been a hard failure into a coherent reply on the
        // backup provider — the user usually never realises the
        // primary model fell over.
        if (rescueResult && rescueResult.text) {
          console.log(
            `Surfacing rescue reply (provider=${rescueResult.provider}, len=${rescueResult.text.length})`,
          )
          return sanitizeAssistantReply(rescueResult.text)
        }

        // Friendly, specific error text. We deliberately avoid surfacing
        // raw provider errors (often unreadable 400s) and instead give
        // the user something actionable. The client will render this in
        // a chat bubble rather than a hard failure, so users know to
        // retry.
        if (error instanceof Error) {
          const msg = error.message || ''
          if (/rate.?limit|429/i.test(msg)) {
            return "I'm a little overloaded right now. Please try again in a few seconds."
          }
          if (/unauthori[sz]ed|401|api.?key/i.test(msg)) {
            return "I can't reach my AI provider right now. Please try again in a moment."
          }
          if (/tool.?call|function.?call/i.test(msg)) {
            return "I had trouble running that action. Please rephrase and try again."
          }
          return "Let me try again. Please rephrase or tap regenerate."
        }
        if (typeof error === 'string') return sanitizeAssistantReply(error)
        return "Let me try again. Please rephrase or tap regenerate."
      },
    })
  } catch (error) {
    console.error('Chat error:', error)
    return NextResponse.json(
      { message: "I apologize, but I'm having trouble connecting. Please try again or call us at +234 906 183 6625." },
      { status: 500 }
    )
  }
}
