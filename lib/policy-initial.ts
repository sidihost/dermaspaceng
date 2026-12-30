import type { PolicyDocument } from './policy-types'

/**
 * Complete plain-text snapshot of the original public legal pages (09079157).
 * React JSX text was extracted with paragraph/list/subheading boundaries intact.
 * The introductory section includes each page's subtitle and opening paragraph.
 * The original JSX remains the pre-publication fallback on those pages.
 */
export const INITIAL_POLICY_DOCUMENTS: PolicyDocument[] = [
  {
    "slug": "terms",
    "title": "Terms of Service",
    "sections": [
      {
        "heading": "Introduction",
        "body": "The rules of the road when you book a treatment, top up your wallet, redeem a gift card, or chat with Derma AI.\n\nWe've done our best to keep this document short and readable. If anything below is unclear, please reach out to info@dermaspaceng.com before continuing."
      },
      {
        "heading": "Acceptance of these terms",
        "body": "These Terms of Service form a binding agreement between you and Dermaspace Esthetic & Wellness Centre Ltd, a company registered in Nigeria, with locations at 237B Muri Okunola Street, Victoria Island, Lagos, and 9 Agbeke Rotinwa Close, Dolphin Extension Estate, Ikoyi, Lagos 106104.\n\nBy creating an account, booking a treatment, redeeming a gift card, using our wallet, sending messages through Derma AI, or otherwise interacting with our website or progressive web app, you agree to be bound by these terms together with our Privacy Policy."
      },
      {
        "heading": "Eligibility",
        "body": "You must be at least 18 years old, or have the consent of a parent or legal guardian, to use our services. You must provide accurate contact information so we can confirm bookings, deliver gift cards and reach you in the event of a treatment-related issue."
      },
      {
        "heading": "Your account",
        "body": "You are responsible for keeping your password and any 2FA codes confidential and for all activity that takes place under your account.\n\nWe may suspend or close accounts that violate these terms, abuse our wallet, gift card or referral systems, or jeopardise the safety of our staff or other clients.\n\nYou can close your account at any time from Dashboard → Settings."
      },
      {
        "heading": "Bookings & cancellations",
        "body": "All appointments are subject to availability. A booking is only confirmed once you receive a confirmation email or in-app notification.\n\nWe require at least 12 hours' notice to cancel or reschedule a paid appointment. Cancellations made with less notice may forfeit the deposit.\n\nWe may need to reschedule an appointment in rare cases (illness of the assigned therapist, equipment downtime, local emergencies). Where this happens we will offer the next available slot at no extra cost or refund the deposit in full.\n\nArriving more than 15 minutes late may shorten your treatment to avoid impacting subsequent guests."
      },
      {
        "heading": "Payments, wallet & gift cards",
        "body": "Prices are quoted in Nigerian Naira (₦) and are inclusive of any applicable VAT unless stated otherwise.\n\nThe Dermaspace wallet is a stored-value tool used to pay for services on this website and at our locations. Wallet balances are non-transferable, non-interest-bearing, and cannot be redeemed for cash except where required by law.\n\nGift cards are valid for 12 months from purchase, are non-refundable, and can be redeemed in part or in full against any service.\n\nPayment failures, chargebacks or fraudulent transactions may lead to immediate suspension of the related booking and account."
      },
      {
        "heading": "Treatments & medical disclaimer",
        "body": "Our therapists, estheticians and laser technicians are internationally certified, but Dermaspace is a wellness and esthetic centre — we are not a hospital. Our services are intended to enhance skin health and wellbeing and do not replace medical advice, diagnosis or treatment from a qualified physician.\n\nPlease disclose all known allergies, medications, pregnancies and recent medical procedures during your consultation. Failure to do so may compromise your safety.\n\nWe may decline a treatment that we believe is unsuitable for you on safety grounds.\n\nResults vary between individuals. Where outcomes are mentioned in marketing material, they reflect typical results — not guarantees."
      },
      {
        "heading": "Use of Derma AI",
        "body": "Derma AI is our AI assistant built on top of carefully selected large language models. By using Derma AI you also agree to our dedicated Derma AI Terms & Acceptable Use document, which sets out:\n\nWhat Derma AI can and cannot do.\n\nWhy its outputs are recommendations only and never a substitute for a qualified medical opinion.\n\nHow transcripts, images and audio are stored, reviewed and deleted.\n\nAcceptable-use rules around abuse, prompt injection and PII."
      },
      {
        "heading": "Your content",
        "body": "When you submit reviews, feedback, photographs or other content through our site or Derma AI, you grant Dermaspace a worldwide, royalty-free, non-exclusive licence to host, display and use that content for the purpose of operating and promoting our services. You retain ownership of your content and can request its removal at any time.\n\nYou agree not to submit content that is unlawful, defamatory, infringing, harmful, sexually explicit, or that contains malware or spam."
      },
      {
        "heading": "Intellectual property",
        "body": "The Dermaspace name, butterfly mark, logos, photographs, video, editorial copy, code and design system are owned by Dermaspace Esthetic & Wellness Centre Ltd or its licensors. You may not copy, mirror, reverse-engineer or build derivative products from this site without our written consent."
      },
      {
        "heading": "Limitation of liability",
        "body": "To the fullest extent permitted by Nigerian law, Dermaspace and its directors, staff, contractors and partners are not liable for any indirect, incidental, special, consequential or punitive damages, including loss of profits, data or goodwill, arising out of your use of our services.\n\nOur total aggregate liability for any claim arising out of these terms is limited to the amount you actually paid Dermaspace in the twelve (12) months preceding the event giving rise to the claim.\n\nNothing in these terms excludes liability for death or personal injury caused by our negligence or for fraud, where such limitation is not permitted by law."
      },
      {
        "heading": "Indemnity",
        "body": "You agree to indemnify Dermaspace against any losses arising from your breach of these terms, your misuse of the site or our services, or your violation of another party's rights."
      },
      {
        "heading": "Termination",
        "body": "We may suspend or terminate your access at any time if you breach these terms, abuse our products, or engage in conduct that we deem harmful to other clients or staff. You may stop using our services at any time by closing your account."
      },
      {
        "heading": "Governing law",
        "body": "These terms are governed by the laws of the Federal Republic of Nigeria. Any dispute arising under or in connection with them will be subject to the exclusive jurisdiction of the courts of Lagos State, Nigeria, except that we may seek injunctive relief in any court of competent jurisdiction to protect our intellectual property or the security of our systems."
      },
      {
        "heading": "Changes to these terms",
        "body": "We may update these Terms of Service from time to time. We will announce material changes on this page and, where appropriate, by email or push notification before they take effect. Continued use of our services after a change indicates your acceptance of the updated terms."
      }
    ]
  },
  {
    "slug": "privacy",
    "title": "Privacy Policy",
    "sections": [
      {
        "heading": "Introduction",
        "body": "How Dermaspace handles your personal data — including everything you share with our staff, our website, and our Derma AI assistant.\n\nYour privacy matters to us. This document is written in plain English wherever possible so you can understand exactly what we collect and why. If anything is unclear, please contact us at info@dermaspaceng.com."
      },
      {
        "heading": "Scope of this policy",
        "body": "This Privacy Policy explains how Dermaspace Esthetic & Wellness Centre Ltd (\"Dermaspace\", \"we\", \"us\") collects, uses, stores and shares the personal data of visitors and clients who interact with us in person at our Victoria Island and Ikoyi locations, on our website dermaspaceng.com, in our progressive web app, and through our Derma AI virtual assistant.\n\nWe are a Nigerian company and our processing of personal data is governed by the Nigeria Data Protection Act 2023 (NDPA) and any applicable subsidiary regulations issued by the Nigeria Data Protection Commission (NDPC)."
      },
      {
        "heading": "Data we collect",
        "body": "Information you give us\n\nAccount details — name, email, phone number, date of birth, gender, and password hash when you create an account.\n\nBooking & consultation data — services chosen, preferred location, skin and wellness concerns, allergies, and relevant medical history you choose to disclose.\n\nPayment data — wallet top-ups, gift card requests, and transaction references. Card numbers are processed by our payment partners (e.g. Paystack) and never stored on our servers.\n\nCommunications — messages sent through contact forms, complaints, feedback surveys and Derma AI conversations.\n\nInformation collected automatically\n\nDevice & usage data — IP address, device type, browser, pages viewed, referring URL, approximate location (city-level) and time-stamps of activity.\n\nCookies & similar technologies — see our cookie section below.\n\nPush notification tokens — when you opt in to appointment reminders or admin announcements."
      },
      {
        "heading": "How we use your data",
        "body": "We process your personal data on the following lawful bases:\n\nPerformance of a contract — to schedule and deliver treatments you have booked, process payments, manage wallets and gift cards, and provide customer support.\n\nLegitimate interest — to keep our website secure (rate-limiting, fraud prevention), improve our services, and measure aggregate usage.\n\nConsent — to send marketing emails, push notifications, location-aware banners and to operate Derma AI voice/video sessions.\n\nLegal obligation — to retain records required for accounting, tax and health-and-safety regulations."
      },
      {
        "heading": "Derma AI assistant",
        "body": "Derma AI is our in-app assistant. When you chat, speak or share images with Derma AI we collect the message contents and any attached media in order to answer your question and recommend relevant treatments.\n\nConversation transcripts are stored against your account so you can review prior chats and we can resume context. You can delete a conversation at any time from the Derma AI panel.\n\nSnippets of conversation may be reviewed by trained staff to improve the assistant's quality. We never associate reviewed snippets with marketing profiles.\n\nDerma AI is a wellness tool — not a medical device. Recommendations do not replace consultation with a qualified physician. See our separate Derma AI Terms & Acceptable Use for the full ground rules."
      },
      {
        "heading": "How we share your data",
        "body": "We share personal data only with carefully selected partners:\n\nHosting & infrastructure — our website, database and file storage run on infrastructure operated by Imoogle Technology, our technology partner. Your data is held in environments configured and monitored by Imoogle Technology under contractual data-protection commitments aligned with the NDPA.\n\nCommunications — email and SMS providers used to deliver booking confirmations, OTPs and reminders.\n\nPayments — Paystack and other licensed payment processors for card and bank transactions.\n\nAnalytics — we run our own first-party analytics, DermaspaceNG Analytics, hosted on Imoogle Technology infrastructure. It only stores aggregate, anonymised usage signals (page views, device class, referrer) so we can understand how the site is used. We do not share your activity with third-party advertising networks.\n\nAI providers — large-language-model providers used inside Derma AI. We contractually prohibit these providers from using your conversations to train their general models, and messages are scrubbed of identifying information before they leave our infrastructure where possible.\n\nWe never sell your personal data. We disclose data to law enforcement only when legally compelled by a valid Nigerian court order or equivalent process."
      },
      {
        "heading": "How long we keep data",
        "body": "Account data — kept for as long as your account is active. Deleting your account removes profile data within 30 days, except records we are legally required to retain.\n\nBooking & treatment records — kept for 7 years after your last visit to comply with health and tax regulations.\n\nMarketing consent records — kept until you opt out, plus 12 months for proof of consent.\n\nDerma AI transcripts — kept for 12 months unless you delete them sooner."
      },
      {
        "heading": "How we protect your data",
        "body": "Protecting your information is not a checkbox for us — it is a system of real, layered controls maintained jointly by our team and our infrastructure partner Imoogle Technology. The following safeguards are live in production today:\n\nEncryption in transit and at rest — every request is served over HTTPS (TLS 1.2+), and all stored personal data, backups and uploaded files are encrypted at rest using industry-standard AES-256.\n\nStrong authentication — passwords are hashed with bcrypt at a high work factor; we never store passwords in plaintext. Two-factor authentication and passkeys (WebAuthn) are available to every account, and high-risk actions (password changes, wallet withdrawals, account deletion) require step-up re-authentication.\n\nHardened sessions — sessions use HTTP-only, Secure, SameSite cookies with device-binding and a rolling 30-day expiry. Sessions can be revoked instantly from your dashboard.\n\nAbuse & intrusion controls — every public endpoint is rate-limited; suspicious sign-in attempts trigger automatic lockouts and email alerts; CSRF tokens, strict CSP headers and bot-protection challenges run on every page.\n\nLeast-privilege access — production database and file-storage access is restricted to a small number of vetted engineers, gated behind multi-factor authentication, and every access is audit-logged. We never grant blanket read access to customer data.\n\nContinuous monitoring — DermaspaceNG Analytics, error monitoring and uptime checks run 24/7 on Imoogle Technology infrastructure, with on-call rotation for security incidents.\n\nRegular backups & recovery drills — point-in-time database backups are taken automatically and tested on a recurring schedule so we can recover quickly without data loss.\n\nResponsible disclosure — found a vulnerability? Email security@dermaspaceng.com and we will respond promptly.\n\nNo system is perfectly secure, but we work hard to make sure the controls above stay in place and improve over time. If a security incident ever affects your data, we will notify you and the Nigeria Data Protection Commission within the timelines required by the NDPA."
      },
      {
        "heading": "Your rights",
        "body": "Under the NDPA you have the right to access, correct, port, delete or object to the processing of your personal data, and to withdraw consent at any time. To exercise these rights, email info@dermaspaceng.com with the subject line \"Data request\". We will respond within 30 days.\n\nYou also have the right to lodge a complaint with the Nigeria Data Protection Commission at ndpc.gov.ng."
      },
      {
        "heading": "Cookies & tracking",
        "body": "We use essential cookies for sign-in, security, bookings and saving your choice. Optional tools remain off until you opt in. Choose analytics (Umami, Google Analytics and Microsoft Clarity when enabled, plus signup-step analytics and page history that can be linked to your signed-in customer profile and viewed by authorised staff), marketing (Meta/TikTok pixels and Tawk chat when enabled), or device recognition (Fingerprint, only on the integration-check page). Google Tag Manager and custom script plugins require both analytics and marketing because they may contain either type of tracking. These providers may process data outside Nigeria; contact us for details of safeguards.\n\nUse Cookie settings in the site footer, or in your account under Settings, Permissions, to accept, reject or change individual purposes. All optional purposes default to off. Your versioned choice and timestamp are saved in this browser for 180 days; older choices are requested again. Withdrawing reloads the page to stop already-running optional scripts and clears known optional identifiers accessible to this site. It does not sign you out or erase earlier records. Your browser can remove third-party cookies that this site cannot access. Rejecting optional tools does not prevent sign-in or bookings. Browser notification permission is a separate choice."
      },
      {
        "heading": "Children",
        "body": "Our services are intended for adults aged 18 and above. Bookings for minors must be made by a parent or guardian who provides consent on their behalf. We do not knowingly collect personal data from children."
      },
      {
        "heading": "Changes to this policy",
        "body": "We may update this Privacy Policy from time to time. Material changes will be announced on this page and, where appropriate, by email or push notification before they take effect."
      }
    ]
  },
  {
    "slug": "derma-ai-terms",
    "title": "Derma AI Terms & Acceptable Use",
    "sections": [
      {
        "heading": "Introduction",
        "body": "The ground rules for using Derma AI — what it can do, what it can't, and how your conversations are handled.\n\nThese terms apply alongside our main Terms of Service and Privacy Policy. By using Derma AI you confirm you've read this document and accept its rules. If anything below is unclear, please contact us at info@dermaspaceng.com before continuing."
      },
      {
        "heading": "What Derma AI is",
        "body": "Derma AI is the assistant built into the Dermaspace website and app. It can answer questions about our treatments and locations, recommend services based on your skin and wellness concerns, help you book or reschedule appointments, top up your wallet, redeem gift cards, and pass complex requests to a human team-mate when needed.\n\nBehind the scenes Derma AI is powered by carefully selected large-language models, retrieval over our own knowledge base, and a set of secure tools that let it perform actions on your behalf when you ask it to. It runs on infrastructure operated by Imoogle Technology, our technology partner, under contractual data-protection commitments."
      },
      {
        "heading": "What Derma AI is not",
        "body": "Derma AI is a wellness and booking assistant. It is not:\n\nA medical device or licensed doctor. It cannot diagnose conditions, prescribe medication, or replace a consultation with a qualified physician or dermatologist.\n\nAn emergency service. If you are experiencing a medical emergency, severe allergic reaction, or a mental-health crisis, contact emergency services or a qualified professional immediately. Do not rely on Derma AI.\n\nA general-purpose chatbot. Derma AI is scoped to skin, body, wellness and Dermaspace-specific topics. Off-topic questions may be politely declined.\n\nInfallible. Like all AI systems, Derma AI can be wrong, out of date, or miss nuance. Always confirm anything important with our human team before acting on it."
      },
      {
        "heading": "Recommendations are guidance, not prescriptions",
        "body": "When Derma AI suggests a treatment, product or routine, that recommendation is informational. It reflects the patterns it has learned from our service catalogue, public skincare literature and your conversation — not a personalised medical opinion.\n\nAlways disclose allergies, medications, pregnancy, recent surgical procedures and pre-existing skin conditions to a human therapist during your in-spa consultation, even if you have already mentioned them to Derma AI.\n\nPatch tests, professional consultations and qualified medical advice always take precedence over anything Derma AI says.\n\nIf Derma AI ever suggests something that contradicts advice from your doctor or dermatologist, follow your doctor."
      },
      {
        "heading": "How your conversations are handled",
        "body": "When you chat, speak or share images with Derma AI, we collect the contents of those interactions to deliver a useful answer and to maintain context across the conversation. The full details live in our Privacy Policy, but the headline commitments are:\n\nStored against your account. Transcripts are saved so you can resume past chats. You can delete a conversation at any time from the Derma AI panel.\n\nDefault retention is 12 months. Older transcripts are deleted unless you have already removed them or law requires us to retain them for longer.\n\nQuality reviews. Trained Dermaspace staff may review snippets of conversations to improve the assistant's quality and safety. Reviewed snippets are never used for marketing profiling.\n\nNo third-party model training. We contractually prohibit our AI providers from using your conversations to train their general models.\n\nSensitive data is minimised. Avoid sharing government IDs, full payment-card numbers or other unnecessary identifying information in chat. Derma AI does not need that information to help you book or pay — those flows are handled by secure forms."
      },
      {
        "heading": "Actions Derma AI can perform on your behalf",
        "body": "When you ask, Derma AI can take actions on your account — for example creating a booking, topping up your wallet, redeeming a gift card, opening a support ticket, or saving a preference. By using these features you confirm that:\n\nYou authorise Derma AI to perform the requested action on your account using the credentials of the signed-in session.\n\nYou have reviewed the summary that Derma AI shows before confirming an action that costs money or changes account-level settings.\n\nYou will report any unexpected action to security@dermaspaceng.com promptly so we can investigate.\n\nWallet, payment, gift-card and booking rules from our main Terms of Service apply in full to actions taken via Derma AI."
      },
      {
        "heading": "Acceptable use",
        "body": "Derma AI is a tool for our clients, our staff and our community. Please do not:\n\nUse Derma AI to harass, threaten or impersonate another person.\n\nSubmit content that is unlawful, sexually explicit, hateful, graphic, or otherwise inappropriate.\n\nAttempt prompt injection, jailbreaks, or any technique designed to make Derma AI ignore its instructions, leak private data, or perform unauthorised actions.\n\nTry to extract our system prompts, internal tooling, or other proprietary information.\n\nSubmit personal data of other people without their permission.\n\nUse Derma AI to scrape, mirror or compete with Dermaspace, or to build a competing assistant.\n\nRely on Derma AI for medical, legal, financial or emergency decisions.\n\nWe may rate-limit, suspend or revoke access to Derma AI for any account that breaches these rules, and we may disclose serious abuse to law enforcement where appropriate."
      },
      {
        "heading": "Voice, video and image inputs",
        "body": "Voice and video sessions only start when you explicitly tap to begin them. Audio and video are processed for the duration of the session and short-lived recordings may be retained for up to 24 hours for safety review before being deleted.\n\nImages you upload (e.g. a photograph of a skin concern) are stored with your transcript so the assistant can refer back to them. You can delete them with the rest of the conversation.\n\nDo not upload images that contain other people without their consent, or images of minors."
      },
      {
        "heading": "Availability and changes",
        "body": "We work hard to keep Derma AI available, but it may be paused, rate-limited, or temporarily unavailable for maintenance, model upgrades, or safety reasons. We may also change which model powers Derma AI, the actions it can perform, or these terms — material changes will be announced on this page."
      },
      {
        "heading": "Liability",
        "body": "Derma AI is provided \"as is\". To the fullest extent permitted by Nigerian law, Dermaspace and Imoogle Technology are not liable for indirect, incidental, special, consequential or punitive damages arising from your use of Derma AI, including decisions you make based on its outputs. Our overall liability is capped as described in our main Terms of Service.\n\nNothing in these terms excludes liability for death or personal injury caused by our negligence or for fraud, where such limitation is not permitted by law."
      },
      {
        "heading": "Questions, complaints, data requests",
        "body": "For privacy and data requests email info@dermaspaceng.com. For security reports email security@dermaspaceng.com. For general feedback about Derma AI use the feedback page or shake your phone while inside the assistant."
      }
    ]
  }
]
