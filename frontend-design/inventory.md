# WasteVisor Design System & Screen Inventory
> Source: Stitch MCP (`projects/11153559409006716498` - "WasteVisor Mobile Scan Screen")  
> Design System: **Architectural Utilitarianism** (Dieter Rams / Linear inspired)  
> Form Factor: Mobile-first (390px base column, 440px max width, 16px screen margins)  
> Backend Contracts: Strictly aligned with FastAPI schemas (`extra="forbid"`)

---

## 1. Exact Design System Tokens

### 1.1 Color Palettes

| Token Role | Light Mode ("Warm Stone") | Dark Mode ("Matte Obsidian") | Usage / Purpose |
| :--- | :--- | :--- | :--- |
| **Canvas (Background)** | `#F6F6F3` | `#0B0D0E` | Page root background |
| **Surface (Cards/Modals)** | `#FFFFFF` | `#131618` | Content containers (strictly opaque) |
| **Glass (Frosted Bars)** | `rgba(255, 255, 255, 0.72)` | `rgba(20, 24, 27, 0.72)` | Pinned top header, bottom floating dock (`16px` backdrop-blur) |
| **Hairline (Border)** | `rgba(17, 19, 21, 0.08)` | `rgba(255, 255, 255, 0.09)` | Structural framing, card dividers |
| **Ink (Primary Text)** | `#111315` | `#F3F4F6` | Headings, primary labels, values |
| **Muted (Secondary Text)** | `#636A73` | `#8F98A3` | Supporting metadata, timestamps, explanations |
| **Primary (Accent)** | `#1B6B4F` (Forest Green) | `#34D399` (Emerald 400) | Singular primary CTA per screen, verified Rank #1 badge |
| **On Primary (Text)** | `#FFFFFF` | `#0B0D0E` | High-contrast label on primary CTA button |
| **Primary Container** | `#1B6B4F` / tint `#A6F2CF` | `rgba(52, 211, 153, 0.10)` | Highlight chips, active category tag |
| **Danger (Text/Icon)** | `#B91C1C` | `#F87171` | Hazardous item alert text & hazard icon |
| **Danger Surface** | `#FEF2F2` | `rgba(239, 68, 68, 0.12)` | Pinned Safety Banner background |
| **Danger Border** | `#FECACA` | `rgba(248, 113, 113, 0.35)` | Pinned Safety Banner border |

### 1.2 Typography Hierarchy

| Style Token | Font Family | Size / Line Height | Weight | Letter Spacing | Applied Elements |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`display`** | `JetBrains Mono` | `40px` / `44px` | 600 (SemiBold) | `-0.02em` | Large KPI metrics (`38.5 kg`, `₹3,500`), tabular figures (`tnum`) |
| **`headline-lg`** | `Plus Jakarta Sans` | `28px` / `34px` | 700 (Bold) | `-0.02em` | Screen titles ("Know Before You Throw", "Recommended Action") |
| **`headline-md`** | `Plus Jakarta Sans` | `22px` / `28px` | 700 (Bold) | `-0.01em` | Section headers, card titles |
| **`title-md`** | `Plus Jakarta Sans` | `18px` / `24px` | 600 (SemiBold) | Normal | Action title ("Specialized E-Waste Drop-off", "Backyard Composting") |
| **`body-lg`** | `Plus Jakarta Sans` | `16px` / `24px` | 500 (Medium) | Normal | Primary button labels (52px pill) |
| **`body-md`** | `Plus Jakarta Sans` | `15px` / `22px` | 400 (Regular) | Normal | Body text, explanation paragraphs, "Why this action" |
| **`body-sm`** | `Plus Jakarta Sans` | `13px` / `18px` | 400 (Regular) | Normal | Micro-copy, checklist details, history relative timestamp |
| **`label-mono`** | `JetBrains Mono` | `11px` / `16px` | 500 (Medium) | `0.08em` | Uppercase telemetry tags: `ESTIMATE`, `HAZARD`, `COMPLETED HISTORY` |
| **`label-mono-sm`**| `JetBrains Mono` | `10px` / `14px` | 500 (Medium) | `0.06em` | Bottom dock tab labels (`SCAN`, `IMPACT`) |

### 1.3 Shapes, Radii & Spacing Rhythm

- **Base Rhythm:** Strict 8px linear scale (`space-xs`: 4px, `space-sm`: 8px, `space-md`: 16px, `space-lg`: 24px, `space-xl`: 32px).
- **Cards & Primary Modules:** `16px` (`rounded-2xl` in Tailwind / `1rem`).
- **Inputs & Safety Banners:** `12px` (`rounded-xl` in Tailwind / `0.75rem`).
- **Buttons, Badges, Chips, Dock:** Full pill (`9999px` / `rounded-full`).
- **Touch Targets:** Minimum 48px to 52px height for primary buttons and interactive rows.
- **Elevation Philosophy:** Planar tonal contrast. Zero drop shadows or glowing neon borders. Frosted glass (`backdrop-blur-xl` + 72% opacity) is strictly quarantined to the persistent top header and floating bottom dock (`h-14 rounded-full`).

---

## 2. Screen Inventory & Flow Breakdown

The Stitch project contains **20 screens and assets**, organized into 4 functional flows plus demo media:

```mermaid
flowchart LR
    A["Scan Flow<br/>(Camera & Samples)"] --> B["Confirm Flow<br/>(Item & Condition)"]
    B --> C["Recommendation Flow<br/>(Hazard & Action)"]
    C --> D["Impact Flow<br/>(KPIs & History)"]
```

### Flow 1: Scan / Capture (SEE & IDENTIFY)

| Screen Name | Stitch ID | Device & Type | Key UI Components |
| :--- | :--- | :--- | :--- |
| **Scan Home (Light)** | `5e68aa6d721e43d89029b8f606d73f6d` | Mobile (Light) | Full-bleed optical viewfinder reticle, top frosted header with theme toggle, 3 sample quick-chips (`smartphone_working`, `food_scraps`, `used_battery`), 52px Shutter capture button, upload gallery button. |
| **Scan Home (Dark)** | `7354a702452a43739fc9a87f3f884946` | Mobile (Dark) | Dark mode version of Scan Home in Matte Obsidian (`#0B0D0E`). |
| **Scan Home - Identifying (Light)** | `1aace72636fd4e00b3ed1de1e5e8c1ad` | Mobile (Light) | Pulsing reticle scanline animation, loading spinner, status indicator ("Analyzing item with Gemini Vision..."). |
| **Scan Home - Identify Failed (Light)** | `7a5fb20fdc524b22ad8a6c92654a35c3` | Mobile (Light) | Optical reticle warning overlay, error card explaining failure (unclear image / rate limit), "Try Again" primary CTA, "Select Manually" secondary CTA. |
| **Scan Home (Interactive Theme)** | `0c82ed714acd4c8ba63cd31016ffb3c4` | Mobile (Variant)| Interactive prototype showing light/dark theme transition. |

### Flow 2: Confirm Item (IDENTIFY & CONFIRM)

| Screen Name | Stitch ID | Device & Type | Key UI Components |
| :--- | :--- | :--- | :--- |
| **Confirm Item (Light)** | `09a8623e00324f7586f3709fb4dec93e` | Mobile (Light) | Detected item preview thumbnail, item title ("Old Smartphone"), category badge (`e_waste`), confidence score (`92%`), condition picker pills (`working`, `damaged`, `dead`, `unknown`), hazard toggle chips (`swollen_battery`, `leaking`), "Confirm & Get Advice" primary CTA. |
| **Confirm Item (Dark)** | `25de01fbee8349389829c2bb942cd8ce` | Mobile (Dark) | Dark mode version of Confirm Item. |
| **Confirm Item - Low Confidence (Light)** | `b4af55e19287467cafe63a10e14299d6` | Mobile (Light) | Amber warning badge (`needs_confirmation`), explanatory banner ("Low Confidence Match — Please verify item category"), searchable item catalog dropdown (`GET /api/items`). |
| **Confirm Item (Interactive Theme)** | `d48b029065294d5aac799711e36b78ca` | Mobile (Variant)| Interactive theme switch variant. |
| **Confirm Item (Light) Prototype V2** | `e711e849fe5c4242bbe338d94f2b7562` | Mobile (Variant)| Prototype V2 layout variant with alternate chip arrangements. |

### Flow 3: Recommendation & Hazard (UNDERSTAND & CHOOSE ACTION)

| Screen Name | Stitch ID | Device & Type | Key UI Components |
| :--- | :--- | :--- | :--- |
| **Recommended Plan (Light)** | `c165b51464cb4cc08c23558d1dcdba27` | Mobile (Light) | **Pinned Safety Banner** (red alert container with hazard triangle icon when `safety_warning` present or `hazard_flags` active), **Rank #1 Recommended Action card** (Forest Green verified badge, action title e.g. "Specialized E-Waste Drop-off", "Why this action" explanation), Step-by-step preparation checklist, Environmental impact metrics card (avoided CO₂e, kg diverted), Alternative ranked actions list, 52px "Mark Action Completed" primary CTA. |
| **Recommended Plan (Dark)** | `dbc697d1114b41518f09ebe6bdb5a99b` | Mobile (Dark) | Dark mode version of Recommended Plan with `#34D399` verified accents and `#131618` card surfaces. |
| **Recommended Plan - Resale (Light)** | `422d281a2d0049a39178013ebb16f256` | Mobile (Light) | Variant of Recommended Plan tailored for working electronics: displays financial recovery estimate (`₹1,000 – ₹8,000`) with monospace `ESTIMATE` badge alongside CO₂e metrics. |
| **Recommended Plan (Interactive Theme)** | `dc7c824eb9dc4eb18ab0b0dc9c2507c9` | Mobile (Variant)| Interactive theme toggle variant. |

### Flow 4: Impact & History (MANAGE & TRACK)

| Screen Name | Stitch ID | Device & Type | Key UI Components |
| :--- | :--- | :--- | :--- |
| **Impact (Dark)** | `6414ba522bc045938b2d22e555b6fa59` | Mobile (Dark) | **Hero Metric Card:** 44px display `38.5 kg CO2e Saved` with `ESTIMATE` badge.<br/>**2-Column Grid:** Left `0.73 kg Waste Diverted` (`ESTIMATE`), Right `₹3,500 Value Recovered` (`RESALE`).<br/>**Completed History List:** Chronological log rows ("Old Smartphone", "Food Scraps", "AA Battery") with action type, relative time, metric value, and interactive **Undo/Delete button** (`DELETE /api/history/{id}`). |
| **Impact - Empty History (Dark)** | `c0506e26896b45de999a79dc6d9aadf1` | Mobile (Dark) | Clean zero-state illustration: "0.0 kg CO2e Saved", "No Actions Logged Yet — Start by scanning your first household item", "Scan Waste" CTA button. |

### Flow 5: Static Assets & Documentation

| Asset Title | Stitch ID | Type | Description |
| :--- | :--- | :--- | :--- |
| **`DESIGN.md`** | `11224876576636568113` | Document | Upstream design guidelines and token definitions. |
| **Product Photo: Smartphone** | `0ff1d6b803344a2bb93acecdf6cb483c` | Image (1024x1024) | Realistic used smartphone on neutral background (Demo fixture for `smartphone_working` / item `old_smartphone`). |
| **Product Photo: Food Scraps** | `c316f38574d7409593551d70ee57e1a5` | Image (1024x1024) | Organic vegetable peelings & banana peel (Demo fixture for `food_scraps`). |
| **Product Photo: AA Batteries** | `942bad4e88c94ec0be207dff50138908` | Image (1024x1024) | Two standard AA alkaline batteries (Demo fixture for `used_battery` / item `alkaline_batteries`). |

---

## 3. Strict Backend Endpoint Mapping Matrix (Zero-Guess Contracts)

> **STRICT INVARIANT:** All FastAPI Pydantic request models enforce `model_config = ConfigDict(extra="forbid")`. Passing undeclared fields (e.g. `item_id`, `custom_weight_kg`) triggers an immediate **HTTP 422 Unprocessable Entity**.

| Frontend Screen / State | FastAPI Endpoint | Method | Headers / Params | Request Body / Payload | Verified Response Contract |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Scan Home** (Sample Buttons) | `/api/demo/samples` | `GET` | — | — | `{ samples: [{ id: "smartphone_working" \| "food_scraps" \| "used_battery", item: string, label: string, image_url: string }] }` |
| **Scan Home** (Shutter / Upload / Demo) | `/api/identify` | `POST` | `multipart/form-data` | `image`: File (JPEG/PNG/WebP, <= 5MB)<br/>`sample_id`?: string (Form field, e.g. `"smartphone_working"`) | `{ identification: { item: string, material: string[], category: string, condition: "working" \| "damaged" \| "dead" \| "unknown", hazard_flags: string[], confidence: number (0..1), needs_confirmation: boolean, safe_guidance: string \| null }, demo: { is_demo: boolean, sample_id: string \| null } }` |
| **Scan Home** (Identifying State) | — | — | — | — | Client-side pending state during `POST /api/identify`. |
| **Scan Home** (Failure State) | — | — | — | — | Client-side error state handling HTTP 400/413/422/503 from backend envelope: `{ error: { code: string, message: string } }`. |
| **Confirm Item** (Catalog Dropdown) | `/api/items` | `GET` | — | — | `{ items: [{ id: string, display_name: string, category: string, conditions: ["working", "damaged", "dead", "unknown"], hazard_flags: string[] }] }` |
| **Confirm Item** (Low Confidence Match) | — | — | — | — | Rendered when `identification.needs_confirmation == true` (e.g., confidence < 0.5 or unlisted item). |
| **Recommended Plan** (Decision Output) | `/api/recommend` | `POST` | `Content-Type: application/json` | `{ item: string, condition: "working" \| "damaged" \| "dead" \| "unknown", hazard_flags?: string[], category?: string \| null, city?: string \| null, context?: Record<string, string \| number \| boolean> \| null }`<br/>*(NOTE: Strictly `item`, NOT `item_id`; NO `custom_weight_kg`)* | `{ item: string, condition: string, needs_confirmation: boolean, safe_guidance: string \| null, recommended_actions: [{ action_type: "reuse" \| "resale" \| "repair" \| "donate_refurbish" \| "compost" \| "recycling" \| "authorized_disposal" \| "hazardous_collection" \| "used_cooking_oil_collection" \| "medicine_takeback", rank: number, why_best: string, reason_codes: string[], effort_minutes: number, estimated_value_inr: { min: number, max: number, is_estimate: true, basis: string } \| null, impact: { kg_diverted: number, co2e_saved_kg: number, is_estimate: true, basis: string } \| null, next_steps: string[], preparation_checklist: string[], safety_warning: string \| null }] }` |
| **Safety Banner** (Hazard Override) | — | — | — | — | Rendered above actions when `recommended_actions[0].safety_warning` is not null or `hazard_flags.length > 0`. |
| **Resale Value Range** | — | — | — | — | Rendered when `recommended_actions[0].estimated_value_inr` is present (`min` – `max` ₹). |
| **Mark Action Completed** (Button) | `/api/actions/complete` | `POST` | `X-Session-Id`: string (1-64 chars: `^[A-Za-z0-9_-]+$`) | `{ item: string, condition: "working" \| "damaged" \| "dead" \| "unknown", action_type: string, hazard_flags?: string[], completed_at?: string \| null, recovered_value_inr?: number \| null }` | `{ history_entry: { id: string, item: string, condition: string, action_type: string, completed_at: string, impact: { kg_diverted: number, co2e_saved_kg: number, is_estimate: true }, recovered_value_inr: { value: number, is_estimate: true } }, totals: { kg_diverted: { value: number, is_estimate: true }, co2e_saved_kg: { value: number, is_estimate: true }, recovered_value_inr: { value: number, is_estimate: true } } }` |
| **Impact Dashboard** (KPI Metric Cards) | `/api/impact` | `GET` | `X-Session-Id`: string | — | `{ kg_diverted: { value: number, is_estimate: true }, co2e_saved_kg: { value: number, is_estimate: true }, recovered_value_inr: { value: number, is_estimate: true }, basis: string }` |
| **Impact Dashboard** (History Rows) | `/api/history` | `GET` | `X-Session-Id`: string | Query: `?limit=50&offset=0` (limit: 1..100, offset: >= 0) | `{ items: [{ id: string, item: string, condition: string, action_type: string, completed_at: string, impact: { kg_diverted: number, co2e_saved_kg: number, is_estimate: true }, recovered_value_inr: { value: number, is_estimate: true } }], total: number, limit: number, offset: number }` |
| **History Row: Undo / Delete** | `/api/history/{action_id}` | `DELETE` | `X-Session-Id`: string | Path: `action_id` (string) | HTTP `204 No Content` |
| **Zero-State History** | — | — | — | — | Rendered on `/impact` when `total == 0`. |

---

## 4. Unbacked / Decorative UI Elements in Stitch Designs

During inspection, the following components in Stitch screens have **no backend backing** and are scoped accordingly:

1. **Schedule Tab ("Municipal Collection Schedule"):**
   - **Where:** Third icon in the floating bottom dock (`insert_chart`, `qr_code_scanner`, `calendar_today`).
   - **Backend Status:** Unbacked. WasteVisor backend does not have municipal schedule or calendar endpoints.
   - **Handling:** Keep the bottom dock focused on the 2 core operational views: **Scan** (`/`) and **Impact** (`/impact`).
2. **User Avatar / Profile Icon:**
   - **Where:** Top right of the sticky header.
   - **Backend Status:** WasteVisor is intentionally **zero-login / zero-auth** using anonymous `X-Session-Id` (UUID stored in `localStorage`).
   - **Handling:** Use header for brand title ("WasteVisor") and a clean Light/Dark theme toggle.
3. **Hardcoded Mock History Items:**
   - **Where:** The Stitch prototype shows hardcoded "Resale · 2 days ago" rows.
   - **Backend Status:** Handled dynamically via `GET /api/history` with session-scoped records.

---

## 5. Next.js 15 PWA Architecture for Milestone 5

1. **Stack:**
   - Next.js 15 (App Router) + TypeScript + Tailwind CSS configured with exact tokens (`#F6F6F3` canvas, `#1B6B4F` forest green, `#34D399` emerald, `#FEF2F2` danger).
   - Fonts: `Plus Jakarta Sans` + `JetBrains Mono` (Google Fonts / `next/font`).
   - Icons: `lucide-react` (matching Stitch Material Symbols cleanly).
2. **Directory Isolation:**
   - Dedicated `frontend/` directory (leaving root `src/`, `server.js`, and `backend/` untouched).
3. **API Client (`lib/api.ts`):**
   - Centralized `fetch` wrapper automatically injecting `X-Session-Id` from `localStorage` (generating a UUID if none exists).
   - Types mirroring FastAPI Pydantic models with zero extra fields.
