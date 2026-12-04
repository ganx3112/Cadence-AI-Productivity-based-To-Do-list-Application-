# AI Providers, Free-Tier Limits & Operating Costs

> **Transparency Promise:** Cadence is free forever with zero paywalls or subscriptions. Because external AI APIs are operated by third-party providers with their own quotas, **we never claim "unlimited free cloud AI."** Instead, Cadence supports self-hosted local AI (Ollama), a user-supplied Gemini API key, and a built-in 100% offline Heuristic Engine fallback.

---

## 1. AI Providers Supported

| Provider | How It Works | Cost to User | Privacy | Rate Limits & Constraints |
|---|---|---|---|---|
| **Offline Heuristic Engine (Built-in)** | Deterministic NLP parser, interval scheduler, diff-based rescheduler, keyword tagger, and analytics summary generator running 100% in your browser. | **₹0 / $0** (Unlimited locally) | **100% Private** — data never leaves your device. | No rate limits; less conversational/creative than an LLM, ideal for instant quick-add and guaranteed offline fallback. |
| **Ollama (Self-Hosted Local LLM)** | Connects directly from your browser to a local Ollama instance (`http://localhost:11434`, e.g., `llama3.2`, `qwen2.5:7b`, `mistral`, `gemma2`). | **₹0 / $0** software cost (uses your own electricity/hardware). | **100% Private** — runs entirely on your PC/Mac. | Limited only by your CPU/GPU RAM & speed. Requires enabling `OLLAMA_ORIGINS="*"` (or app origin) so the browser can talk to localhost. |
| **Google Gemini API (User-Supplied Key)** | Calls Google Gemini REST API (`gemini-2.5-flash` or `gemini-2.0-flash`) directly from your browser using your own API key from Google AI Studio. | **₹0** on Google's Free Tier (if billing is not enabled). | Task context for that request is sent to Google Gemini API per Google's Free Tier terms. | Subject to Google AI Studio Free Tier RPM / TPM / RPD limits (typically ~10–15 RPM, ~250K–1M TPM, daily request caps depending on model & region). **Exceeding limits triggers HTTP 429**, upon which Cadence automatically falls back to the Heuristic Engine. |

### Important Notes on Gemini Free Tier
- API keys are stored **only in your browser's `localStorage`** (`cadence_ai_settings`) and never hard-coded or sent to any Cadence server.
- Google's free-tier quotas can change at Google's discretion; check [Google AI for Developers Pricing & Rate Limits](https://ai.google.dev/gemini-api/docs/rate-limits) for current exact numbers.
- If you enable billing on Google Cloud/AI Studio, usage beyond free tier is billed pay-as-you-go (roughly ₹8–₹25 per million tokens on Flash-class models depending on USD/INR exchange rate).

---

## 2. Hosting & Backend Costs (INR Estimates)

Cadence is designed to run **completely free** for individual users and small deployments:

| Component | Free Option | Free-Tier Limits | Estimated Paid Cost if Scaled (INR/month) |
|---|---|---|---|
| **Frontend Static Hosting** (Vercel / Netlify / Cloudflare Pages) | Free Hobby / Starter Plan | 100 GB/month bandwidth (Vercel/Netlify), unlimited bandwidth on Cloudflare Pages; static SPA build. | ₹0 for personal use; ~₹1,650–₹1,750/mo ($20) only if upgrading to Pro team seats. |
| **Local-First Storage** (IndexedDB + PWA) | Built into browser | Browser origin quota (typically 10%–60% of free disk; Cadence caps attachments at 100 MB advisory). | **₹0 forever**. |
| **Optional Cloud Sync** (Supabase Free Tier) | Supabase Free Plan | 500 MB Postgres database, 50,000 monthly active users (MAU), 1 GB file storage, 5 GB egress. Free projects pause after 7 days of inactivity. | ₹0 within free limits; ~₹2,100/mo ($25) for Supabase Pro if you exceed 500 MB DB or want no auto-pause. |
| **AI Inference** | Built-in Heuristic Engine or Local Ollama | Unlimited local use (hardware-bound for Ollama). | **₹0** (electricity for local PC ~₹5–₹15/hr under heavy GPU load). |

### Prototype & Personal Running Cost Summary
- **100% Local Mode (PWA + IndexedDB + Heuristic/Ollama):** **₹0 / month**.
- **Cloud-Synced Personal Mode (Cloudflare Pages + Supabase Free + Gemini Free Key):** **₹0 / month** within free-tier quotas.
