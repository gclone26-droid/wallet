# Wallet (PWA)

A simple phone app for tracking spending and **fixed monthly commitments**. Plain HTML, CSS and JS with no build step. Install it from the browser like the To Do app.

## Features
- **Fixed commitments:** enter rent, loans, insurance, phone, subscriptions and so on once. They show up every month with a **Pay** button, a paid / due soon / overdue status, and how much is left to pay this month.
  - Monthly or yearly, with an optional end month (shows how many payments are left, e.g. for a car loan)
  - "Amount changes each month" for bills like electricity: you're asked for the amount when you pay
- **Budgets:** give any expense category a monthly limit (e.g. Groceries RM 1,000) and see spent / left, turning orange near the limit and red when over
- **Monthly plan page:** like a budget spreadsheet: expected income, planned total (commitments + budgets), spent so far, balance, plus all commitments and budgets
- **Accounts & transfers:** Main account, Personal account and Working expenses (add more in Settings), each with its own balance; move money between them with Transfer (not counted as spending); filter Spending by account; choose which account a commitment is paid from
- **App lock:** optional lock with the phone's Face ID, fingerprint or passcode (a passkey stored on the phone), locking after a chosen time away
- **Loans:** mark a commitment as a loan with the balance owed (and optionally interest rate and original amount); each payment lowers the balance, and the app shows payments left, the last payment month and progress; the final instalment is only what is left
- **Amounts that change:** when a loan instalment goes up or down (e.g. after an OPR change), set the new amount from a chosen month; earlier months keep the old amount, and each commitment and budget shows its amount history
- **Payday months:** set the month to start on e.g. the 26th so each month runs from payday to payday; optional expected monthly salary
- **Home:** what's left this month (income − spent − commitments still to pay), unpaid commitments, spending by category, and a 6-month chart (fixed vs. other spending)
- **Spending:** every expense and income per month, grouped by day, with search; tap to edit or delete
- **Categories** with emoji: add, rename, delete
- **Currency** picked automatically from your phone's time zone (changeable in Settings)
- **Excel:** import from a CSV saved from Excel (needs Date and Amount columns; Description, Category and Type are used if present; dd/mm/yyyy dates, comma decimals and `;` separators work) and export everything to CSV
- **Backup / restore** to a file, undo for deletes and payments, dark mode, works offline

Data is stored only on the phone (localStorage), nothing is uploaded.

## Updating
After changing any file, bump `CACHE` in `sw.js` (e.g. `wallet-v2`) so installed copies pick up the new version.

## Run locally
    python3 -m http.server 8000
then open http://localhost:8000
