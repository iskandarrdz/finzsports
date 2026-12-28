# FINZ Sports: System Reference for UML, ERD and Flowcharts

This describes the system as built in the source code. Use it as the only source of truth: do not add features, classes, fields or steps that are not listed here.

## 1. Overview

FINZ Sports is a web system for a sports centre in Malaysia. Members book badminton, futsal and pickleball courts, pay online, host or join social matches, earn reward points and redeem vouchers. Staff manage courts, prices, bookings and members.

| Item | Detail |
|---|---|
| Frontend | React + TypeScript single-page app (React Router), Tailwind CSS, English / Bahasa Melayu |
| Backend | Laravel (PHP), REST API under /api, Laravel Sanctum bearer tokens |
| Database | MongoDB (self-hosted), integer IDs from a `counters` collection, transactions |
| Payment | Stripe Checkout: card and online banking (FPX) |
| External services | Google OAuth sign-in, Google Gemini (AI assistant), SMTP email |
| Background work | Queue worker (emails), scheduler (reminders and unfinished payment checks, every 5 minutes) |
| Hosting | Docker: app, queue, scheduler, MongoDB |

Business rules: courts open 08:00 to 02:00; bookings are 1 to 6 whole hours; 1 reward point per RM 1 paid; verified email is required to book or host.

### Actors
- **Guest**: registers or signs in.
- **Member** (userRole = User): books, pays, hosts and joins matches, redeems rewards, uses the assistant.
- **Admin / Staff** (userRole = Admin): counter and management functions.
- **External**: Stripe, Google, Gemini, SMTP server.
- **System**: Scheduler, Queue Worker.

## 2. Modules

| No | Module | Actor |
|---|---|---|
| M1 | Registration, Login, Google Sign-In, Logout | Guest |
| M2 | Email Verification | Member |
| M3 | Profile and Language Settings | Member |
| M4 | Court Booking | Member |
| M5 | Payment (card and FPX through Stripe) | Member |
| M6 | PDF Receipts | Member |
| M7 | Social Match | Member |
| M8 | Rewards and Vouchers | Member, Staff |
| M9 | AI Assistant (chat and voice) | Member |
| M10 | Dashboard and Notifications | Member |
| M11 | Booking Reminders | System |
| M12 | Admin Overview and User Management | Admin |
| M13 | Facility Management | Admin |
| M14 | Pricing Management | Admin |
| M15 | Booking Management (schedule, walk-in, cancel, check-in) | Admin |

**Forgot Password.** POST /api/forgot-password emails a link (one use, 60 minutes, at most one email a minute) and gives the same answer whether or not the account exists. The link opens /reset-password; POST /api/reset-password saves the new password and signs out every device.

## 3. Module flows

Each module gives the **Sequence** (participants and messages) and the **Activity** (steps and decisions). Use the Activity steps for the flowchart too.

### M1 Registration and Login

**Sequence: Register.** Member, React App, AuthController, User, MongoDB, Queue, SMTP.
1. Member submits username, full name, email, phone (optional), password.
2. App sends POST /api/register.
3. AuthController validates (unique username and email, password at least 6 characters).
4. User is created (role User, 0 points, password hashed).
5. Registered event queues the verification email.
6. Sanctum token is created and returned with the user.

**Sequence: Login.** Member, React App, AuthController, User, MongoDB.
1. POST /api/login with email or username, and password (limit 10 per minute).
2. findByLogin() searches ignoring letter case.
3. Password hash is checked.
4. [valid] token returned; [invalid] 401 error.

**Sequence: Google Sign-In.** Member, React App, GoogleAuthController, Google, GoogleAccountService, Cache, MongoDB.
1. GET /auth/google/redirect, then Google consent screen.
2. Google calls GET /auth/google/callback.
3. GoogleAccountService.resolve(): match by googleId; else by email (link only if Google says verified); else register.
4. A one-time code (valid 2 minutes) is cached and the browser is redirected with it.
5. App sends POST /api/auth/google/exchange; the token is returned.

**Activity:** Start → open login page → choose Register, Login or Google → [Register] enter details → valid? no: show errors; yes: create account, send verification email → [Login] enter credentials → correct? no: show error → [Google] consent → accepted? no: return to login → issue token → role is Admin? yes: Admin Dashboard; no: Member Dashboard → End. Logout: POST /api/logout deletes the current token.

**Automatic logout (members and staff).** After 9 minutes without activity a "Still there?" warning counts down 60 seconds; with no answer the app calls POST /api/logout, clears the session and returns to the login page with a message (10 minutes in total). Activity in any open tab counts. Time spent paying on Stripe does not count (up to 35 minutes). The server also refuses a token unused for 45 minutes (401), which covers a closed browser.

### M2 Email Verification
**Sequence:** Member, React App, EmailVerificationController, User, Queue, SMTP.
1. User.sendVerificationEmail() queues VerifyEmailMail (60 second cooldown).
2. Member clicks the signed link: GET /email/verify/{id}/{hash}.
3. Signature and hash are checked.
4. email_verified_at is saved; redirect to /email/verified with a status.
5. Resend: POST /api/email/verification-notification (at most 6 per hour).

**Activity:** Click link → signature valid and not expired? no: "expired" → user and hash match? no: "invalid" → already verified? yes: "already" → mark verified → "success" → End.

### M3 Profile and Settings
**Sequence:** Member, React App, ProfileController, User, MongoDB.
1. PUT /api/profile (full name, username, email, phone, resident unit, optional new password).
2. Validate, save. If the email changed, clear verification and send a new verification email.
3. PUT /api/profile/locale saves "en" or "ms" for emails and receipts. The EN / BM switch and the day / night button are in the header of every page, the login page included (there is no separate Settings page).

**Activity:** Edit details → valid? no: show errors → email changed? yes: mark unverified, send email → save → show success → End.

### M4 Court Booking
**Sequence:** Member, React App, BookingController, CheckoutService, BookingService, PricingService, PaymentService, Stripe, MongoDB.
1. Member selects sport, date, start hour, duration.
2. GET /api/availability returns each court as Available, Booked, Maintenance or Closed, with price.
3. Member selects one or more courts, confirms, chooses card or FPX.
4. POST /api/bookings (verified email required).
5. CheckoutService.bookCourts() opens a transaction.
6. BookingService.reserve(): release expired holds; validate slot; lock courts; check overlap; get hourly rate; create one Booking per court (Pending, same transactionID).
7. A Stripe Checkout session limited to the chosen method is created and a Payment (Pending) is saved.
8. App redirects to Stripe.

**Activity:** Choose sport and slot → slot valid (within 08:00 to 02:00, 1 to 6 hours, not in the past)? no: show error → show courts → select courts → email verified? no: go to verification → confirm → courts same sport, not under maintenance, still free, price set? no: show error, nothing reserved → reserve as Pending → go to payment (M5) → End.

### M5 Payment
**Sequence: Stripe.** Member, React App, Stripe, PaymentController, PaymentService, MongoDB, Queue.
1. Member pays on the Stripe page (card details, or chooses a bank and approves the FPX payment in online banking) and returns to /user/payment/success.
2. POST /api/payments/confirm {sessionId}.
3. PaymentService asks Stripe for the session status.
4. [paid] The payment method (and FPX bank and bank transaction ID) is saved, then markPaid(): Payment = Paid, Bookings = Confirmed and Paid, add reward points, queue receipt email.
5. Backups: the scheduler asks Stripe about pending payments every 5 minutes (syncPending()), and Stripe can call POST /api/stripe/webhook (signature verified).
6. Leaving Stripe: POST /api/payments/cancel releases the courts.

**FPX cases.** If the bank is still processing, the courts stay held until it settles. If the bank refuses, the member can retry on Stripe's page. If a payment arrives after the hold ended and the court was taken, the Payment becomes RefundDue and the court is not double-booked.

**Activity:** Choose method → pay → paid? no: cancelled or expired (checkout closes after 31 minutes, courts are freed 5 minutes later) → Payment Cancelled/Expired, Bookings Cancelled, linked match Cancelled, courts freed. yes: mark Paid, confirm bookings, award points, email receipt → End.

### M6 PDF Receipts
**Sequence:** Member, React App, ReceiptController, ReceiptService, MongoDB, PDF generator (dompdf).
1. GET /api/receipts/{txnID} (one receipt) or GET /api/receipts (statement).
2. Paid or Refunded bookings of this member are loaded.
3. PDF is generated and viewed or downloaded.
4. After payment, SendPaymentReceipt emails the same PDF once.

**Activity:** Request receipt → any paid booking? no: "not found" → generate PDF → view or download → End.

### M7 Social Match
**Sequence: Host.** Host, React App, MatchController, CheckoutService, BookingService, GameMatch, MatchParticipant, Payment service.
1. POST /api/matches (one or more courts, slot, title, skill level, players needed 2 to 100, description, payment method).
2. In one transaction: reserve all the courts, create match (Open, cost per player = total of all courts / players), mark each booking with the matchID, add host as participant (Paid), start one payment for the full court fee.
3. The match appears in the lobby only after the courts are paid.

**Sequence: Join / Leave / Cancel.** Member, MatchController, GameMatch, MatchParticipant, MongoDB.
1. GET /api/matches?scope=open or mine; GET /api/matches/{id}. Each match in the list has fitsYou: someone else's match in one of the member's favourite sports, at their own level for that sport or All Levels (MatchRecommender). The lobby card then shows a green "Fits your sport and skill".
2. POST /api/matches/{id}/join: lock match, check rules, add participant (Pending), increase count, set Full when full.
3. POST /api/matches/{id}/leave: remove participant, decrease count, reopen if it was Full.
4. POST /api/matches/{id}/cancel (host only): match = Cancelled. The courts stay booked and are not refunded.
5. PUT /api/profile/match-preferences: favourite sports with a level each.
6. Players who joined get reminder emails 24 hours and 2 hours before the match, like the host (SendMatchReminder).

**Activity: Join:** Open lobby → select match → court paid and match exists? → host? cancelled? started? already joined? full? (any yes: show reason) → add participant → full? yes: status Full → End.

Joining members do not pay online. Cost per player is shown for information only.

Match status shown: Open, Full, In Progress, Completed, Cancelled.

### M8 Rewards and Vouchers
**Sequence: Claim.** Member, React App, RewardController, Reward, User, RewardRedemption.
1. GET /api/rewards (points, catalog, history), GET /api/rewards/vouchers.
2. POST /api/rewards/{id}/claim.
3. In one transaction: lock reward, check active and stock, lock user, check points, deduct points, reduce stock, create voucher (code FZ-XXXX-XXXX, Active, expiry date).

**Sequence: Counter.** Staff, VoucherCounter page, CounterController, RewardRedemption.
1. GET /api/counter/vouchers/{code}.
2. POST /api/counter/vouchers/{code}/claim: check status, set Claimed, claimedAt, claimedBy.
3. GET /api/counter/recent lists vouchers collected today.

**Activity:** Choose reward → in stock? enough points? no: error → create voucher → show code at counter → staff enters code → found? already collected? expired? (any problem: error) → mark Claimed → hand over item → End.

Reward categories: Food & Beverage, Equipment, Merchandise, Court.

### M9 AI Assistant
> Switched off for now. Set `AI_ASSISTANT=true` in `.env` to turn it back on.

**Sequence:** Member, Assistant page (speech recognition and speech output), AssistantController, Gemini, FinzActions, Cache, CheckoutService.
1. POST /api/assistant/chat with the conversation.
2. Gemini may call list_courts, check_availability, book_court, host_social_match (up to 5 rounds).
3. For book or host: FinzActions.prepare() validates, a single-use token (5 minutes) is cached, and a summary is returned. Nothing is saved.
4. Member says yes: POST /api/assistant/confirm {token}. FinzActions.execute() re-checks slot and price, reserves, returns a Stripe checkout URL.
5. Member says no: POST /api/assistant/cancel.

**Activity:** Speak or type → assistant needs more details? yes: ask one question → read question or booking request? question: answer. request: valid? no: explain → ask to confirm → confirmed? no: cancel → token still valid and price unchanged? no: ask again → reserve → payment page → End.

The assistant pays by card (Stripe) only.

### M10 Dashboard and Notifications
**Sequence:** Member, React App, DashboardController, MongoDB.
1. GET /api/dashboard: tier, points, statistics, upcoming bookings, matches, free courts now, monthly hours, sport mix, recent activity.
2. GET /api/notifications: list built at request time from bookings, payments, matches and redemptions (not stored).

**Activity:** Open dashboard → release expired holds → collect data → calculate tier (Rookie 0, Pro 300, Elite 1000, Legend 3000 lifetime points) → display → select notification → open related page → End.

### M11 Booking Reminders
**Sequence:** Scheduler, SendBookingReminders command, MongoDB, Queue, SendBookingReminder job, SMTP, Member.
1. Every 5 minutes, find paid, confirmed bookings starting within 24 hours.
2. Choose the 2-hour or 24-hour reminder, skip if already sent or paid after the reminder time, mark as sent.
3. Queue job; job re-checks booking and sends email.

**Activity:** Run → sessions found? no: end → starts within 2 hours? yes: 2h, no: 24h → already sent? → paid before reminder time? → claim → queue → still confirmed and not started? → send → End.

### M12 Admin Overview and User Management
**Sequence:** Admin, React App, EnsureAdmin, AdminController, MongoDB.
1. GET /api/admin/overview: members, bookings, revenue, pending payments, active matches, vouchers, courts, 6-month chart, today's schedule.
2. GET /api/admin/users (search and filter by role).
3. PUT /api/admin/users/{id}/role (User or Admin; cannot change own role).

**Activity:** Request → is Admin? no: 403 → view overview → search users → change role? → own account? yes: refuse → save → End.

### M13 Facility Management
**Sequence:** Admin, FacilityManagement page, AdminFacilityController, Facility, Booking.
1. GET, POST, PUT /api/admin/facilities (name must be unique).
2. PUT /api/admin/facilities/{id}/status (Available or Maintenance).
3. DELETE /api/admin/facilities/{id}; POST /api/admin/facilities/{id}/restore.

**Activity: Delete:** Choose delete → upcoming bookings? yes: refuse → past bookings? yes: archive (soft delete); no: delete permanently → End. Restored courts return in Maintenance mode. Type cannot change while upcoming bookings exist.

### M14 Pricing Management
**Sequence:** Admin, PricingManagement page, AdminPricingController, PricingRule.
1. GET, POST, PUT, DELETE /api/admin/pricing.

**Activity:** Enter day group, start, end, rate → valid day group? → overlaps another band? yes: error → save. Delete: last rule of that day group? yes: refuse → delete → End. Changes affect new bookings only. Day groups: Badminton and Pickleball_Standard use Mon-Thu, Fri-Sat, Sun, PH; Futsal and Pickleball_Rubber use Mon, Tue-Thu, Fri-Sat, Sun, PH.

### M15 Admin Booking Management
**Sequence:** Admin, React App, AdminController / AdminBookingController, BookingService, PaymentService, MongoDB.
1. GET /api/admin/bookings (search, filter); GET /api/admin/schedule?date=.
2. Walk-in: POST /api/admin/bookings → reserve() → Payment (gateway Counter: Cash, Card terminal or DuitNow QR at counter) → markPaid() → receipt queued.
3. Cancel: POST /api/admin/bookings/{id}/cancel {reason, refund}.
4. Check-in: POST /api/admin/bookings/{id}/check-in.
5. Reports: GET /api/admin/reports?from=&to= (revenue, paid bookings, refunds, cancellations, by day or month, sport, court, payment method, online or walk-in); GET /api/admin/reports/{bookings|matches|vouchers} (25 a page, all=1 for CSV); GET /api/admin/reports/pdf. Dates are the day played; simulated test payments are never counted (AdminReportController, ReportService).

**Activity: Walk-in:** select member, or guest without an account (name; phone and email optional) → select courts, slot, method → available? no: error → reserve → record payment → confirmed → End.
**Activity: Cancel:** enter reason → Confirmed and session not ended? no: error → refund? yes: mark Refunded and take back points → booking Cancelled → match on this court? it goes on if it still has another court, otherwise Cancelled → End. (A refund is recorded only; money is returned outside the system.)
**Activity: Check-in:** confirmed and paid? already checked in? within 1 hour before start until end? (fail: error) → record check-in → End.

## 4. ERD

MongoDB collections. PK = primary key, FK = logical reference (enforced by the application, not the database), UK = unique.

**users**: userID (PK), username (UK), userFullName, userEmail (UK), userPhone, residentUnit, password, userRole, rewardPoints, locale, sportLevels (sport => level), email_verified_at, verificationSentAt, googleId (UK, optional), googleLinkedAt, dateAdded, dateUpdated

**facilities**: facilityID (PK), facilityName, facilityType, location, capacity, status, description, deletedAt, dateAdded, dateUpdated

**pricing_rules**: ruleID (PK), facilityType, dayGroup, startTime, endTime, hourlyRate

**bookings**: bookingID (PK), userID (FK, null for a walk-in guest), guestName, guestPhone, guestEmail, facilityID (FK), transactionID (FK to payments), bookingDate, startTime, endTime, totalAmount, paymentStatus (Pending, Paid, Refunded), bookingStatus (Pending, Confirmed, Cancelled), source, bookedBy (FK users), checkedInAt, checkedInBy (FK users), cancelReason, cancelledAt, cancelledBy (FK users), reminder24hSentAt, reminder2hSentAt, dateAdded, dateUpdated

**payments**: paymentID (PK), userID (FK, null for a walk-in guest), transactionID (UK), purpose (Booking, Match), gateway (Stripe, Counter), amount, currency, status (Pending, Paid, Cancelled, Expired, RefundDue), stripeSessionId, stripePaymentIntentId, paymentMethod (card, fpx), bank, bankReference, providerRef, providerTxnRef, isSimulated (old test payments only), expiresAt, paidAt, receiptEmailedAt, dateAdded, dateUpdated

**matches**: matchID (PK), bookingID (FK, UK, the main court; every court's booking has the matchID), hostUserID (FK users), matchTitle, skillLevel, requiredPlayers, currentPlayersCount, costPerPlayer, description, matchStatus (Open, Full, Cancelled), dateAdded, dateUpdated

**match_participants**: participantID (PK), matchID (FK), userID (FK), paymentStatus, joinDate, reminder24hSentAt, reminder2hSentAt

**rewards**: rewardID (PK), rewardName, description, category, pointsCost, validDays, stock, isActive, dateAdded, dateUpdated

**reward_redemptions**: redemptionID (PK), userID (FK), rewardID (FK), pointsSpent, voucherCode (UK), status (Active, Claimed), expiresAt, claimedAt, claimedBy (FK users), dateAdded, dateUpdated

**personal_access_tokens**: _id (PK), tokenable_type, tokenable_id (FK users), name, token (UK), abilities, last_used_at, expires_at

Technical collections (leave out of the ERD unless asked): counters, jobs, failed_jobs.

### Relationships
| From | To | Cardinality |
|---|---|---|
| users | bookings | 1 to 0..* |
| users | payments | 1 to 0..* |
| users | matches (host) | 1 to 0..* |
| users | match_participants | 1 to 0..* |
| users | reward_redemptions | 1 to 0..* |
| users | personal_access_tokens | 1 to 0..* |
| facilities | bookings | 1 to 0..* |
| payments | bookings | 1 to 1..* |
| matches | bookings (courts) | 1 to 1..* |
| matches | match_participants | 1 to 1..* |
| rewards | reward_redemptions | 1 to 0..* |
| pricing_rules | facilities | linked by facilityType (many to many, no key) |

## 5. Class diagram

### Model classes (all inherit MongoModel; User inherits the MongoDB Auth user)
| Class | Main operations | Associations |
|---|---|---|
| MongoModel (abstract) | nextId(), lockForWrite() (from UsesIntegerKeys) | |
| User | findByLogin(), sendVerificationEmail(), verificationCooldownRemaining(), preferredLocale() | 1..* Booking |
| Facility | soft delete, restore | |
| Booking | facility(), user(), match(), scopeRealMoney() | User, Facility, GameMatch |
| Payment | bookings() | Booking |
| GameMatch | displayTitle(), courtNames(), playableCourts(), booking(), courts(), host(), participants() | Booking, User, MatchParticipant |
| MatchParticipant | user(), match() | User, GameMatch |
| PricingRule | (data only) | |
| Reward | (data only) | |
| RewardRedemption | displayStatus(), toVoucher(), reward(), user() | Reward, User |
| PersonalAccessToken | extends Sanctum token | User |

Attributes are the fields listed in the ERD.

### Service classes
| Class | Operations | Depends on |
|---|---|---|
| BookingService | slotError(), busyFacilityIds(), availability(), reserve() | PricingService, Booking, Facility |
| PricingService | dayGroup(), hourlyRate() | PricingRule |
| CheckoutService | bookCourts(), hostMatch() | BookingService, PaymentService |
| PaymentService | createCheckout(), confirm(), cancel(), syncFromStripe(), markPaid(), release(), releaseExpiredHolds(), present() | Stripe, Payment, Booking |
| ReceiptService | paidBookings(), forTransaction(), receipt(), pdf() | Booking, Payment |
| GoogleAccountService | resolve(), link(), register() | User |
| FinzActions | listCourts(), availability(), prepare(), execute() | BookingService, CheckoutService |

### Controllers
AuthController, GoogleAuthController, EmailVerificationController, ProfileController, FacilityController, BookingController, PaymentController, PasswordResetController, ReceiptController, MatchController, RewardController, CounterController, AssistantController, DashboardController, AdminController, AdminFacilityController, AdminPricingController, AdminBookingController, AdminReportController.

### Other classes
- Jobs: SendPaymentReceipt, SendBookingReminder, SendMatchReminder
- Mail: VerifyEmailMail, BookingReceiptMail, BookingReminderMail
- Command: SendBookingReminders
- Middleware: EnsureAdmin, EnsureEmailVerified, SetLocale

## 6. Overall system flowchart

1. Start → open website.
2. Signed in? No → Register / Login / Google → success? No → back to login.
3. Role Admin? 
   - Yes → Admin menu: Overview, Users, Facilities, Pricing, Bookings, Schedule, Reports, Voucher Counter.
   - No → Member menu: Dashboard, Book Court, Matches, My Bookings, Rewards, Assistant, Notifications, Profile.
4. Booking or hosting → email verified? No → verify email. Yes → choose slot → court available? No → choose again. Yes → pay → paid? No → release court. Yes → confirm, award points, email receipt → send reminders → check-in at counter.
5. Logout → End.
