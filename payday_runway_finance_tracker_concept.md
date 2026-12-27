# Payday Runway — Personal Finance & Bucket Tracker

## 1. Overview
**Payday Runway** is a personal, mobile-first finance tracker designed around a **forward-looking budgeting philosophy**. Unlike traditional expense trackers that only record what you have *already* spent, this app focuses on answering one simple question every day:

> *"How much am I safely allowed to spend today and this week until my next payday, without touching my savings or lump-sum funds?"*

The app is built specifically for managing **net disposable income** (after fixed monthly commitments are already paid) across a custom payday-to-payday cycle.

---

## 2. The Problem It Solves
Most people struggle with standard budgeting apps because:
* **Uneven Payday Cycles:** Months don't always align neatly into 4 weeks (e.g., a cycle might be 34 days—4 full weeks plus a short 6-day week).
* **Lump-Sum Distortion:** Paying for fuel, tolls, or a haircut in a single transaction makes a weekly daily-spending budget look "blown," even when food and lifestyle spending are on track.
* **Accidental Savings Dipping:** When savings (e.g., ASB) are temporarily sitting in the main bank account (such as during maintenance periods), it is too easy to lose track of the "real" spendable balance.
* **High Friction:** Logging expenses with too many forms and categories leads to abandoning the app after a few days.

---

## 3. Core Mental Model: The Two-Account System
The app mirrors a real-world Malaysian personal finance workflow by separating money into two distinct roles:

1. **The Vault (Main Bank Account — e.g., CIMB)**
   * Acts as the safe storage for **locked savings** (e.g., ASB), **emergency buffer**, and **separate sinking buckets** (fuel/transport, vape, haircut).
   * Users do not spend daily food/lifestyle money directly from here.
   * The app tracks a **Floor Balance**—the minimum amount that must remain in the bank so locked funds are never accidentally spent.

2. **The Daily Wallet (E-Wallet — e.g., Touch 'n Go eWallet)**
   * Acts purely as the active spending wallet for **Food & Drinks** and **Lifestyle / Leisure**.
   * Funded on a strict **weekly top-up schedule** (e.g., every Sunday) from the Vault.

---

## 4. Key Features & User Experience

### A. Custom Payday Cycle Engine
* At the start of a cycle, the user inputs three things: **Net Starting Balance**, **Start Date**, and **Next Payday Date**.
* The app automatically calculates the exact number of remaining days (the "runway") and divides the active spending budget into weekly allowances (handling partial final weeks automatically).

### B. Safe-to-Spend Dashboard (Daily Wallet View)
* Displays a clear, glanceable **Weekly Remaining Balance** and a **Dynamic Daily Limit**.
* **Rollover Logic:** If the user spends less than the daily limit today, the leftover amount automatically rolls over to give more breathing room for tomorrow or the weekend.

### C. Virtual Locks & Floor Balance (Vault View)
* Visually locks away funds that are off-limits (e.g., *ASB Savings* and *Emergency Buffer*).
* Includes a dedicated **"Savings Transferred" toggle** (e.g., *"ASB Transferred"*)—once the user moves their savings out of the main bank, toggling this immediately recalculates and updates the Vault's expected Floor Balance.

### D. Sinking Buckets (Non-Daily Quotas)
* Dedicated progress bars for predictable, lump-sum, or non-daily expenses funded directly from the Vault (e.g., *Transport/Fuel*, *Vape Flavour*, *Haircut*).
* Logging a fuel fill-up deducts from the *Transport* bucket without disrupting the weekly *Food & Lifestyle* allowance in the Daily Wallet.

### E. Weekly Top-Up Ritual
* A simple weekly prompt/checklist (e.g., every Sunday) reminding the user of the exact amount to transfer from the Vault to the Daily Wallet, alongside the expected remaining Floor Balance in the Vault after the transfer.

### F. Frictionless Quick Logging
* Designed for speed on mobile: enter an amount, tap a category pill (*Food*, *Lifestyle*, *Transport*, *Vape*, *Haircut*), and save.
* Automatically routes the deduction to either the **Daily Wallet** or the appropriate **Vault Bucket** based on the selected category.

---

## 5. Target Experience & Platform Direction
* **iPhone-First Experience:** Built as a lightweight, installable **Progressive Web App (PWA)** so it can be added directly to the iPhone Home Screen via Safari with a native-like, full-screen feel—no Mac or App Store required.
* **Design Vibe:** Clean, minimal, high-contrast, and glanceable. Focused on clarity and calm financial control rather than cluttered charts.