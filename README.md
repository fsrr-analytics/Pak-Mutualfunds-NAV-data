# Pak-Mutualfunds-NAV-data

This repository provides the API handler and collection schedule for MUFAP's reference.

## Data sources

- [NAV and returns](https://www.mufap.com.pk/Industry/IndustryStatDaily?tab=1)
- [Offer prices and sales loads](https://www.mufap.com.pk/Industry/IndustryStatDaily?tab=3)
- [Expense ratios](https://www.mufap.com.pk/Industry/IndustryStatDaily?tab=5)

## Daily collection

Collection is scheduled for 9:10 p.m. Pakistan time. The server accepts
one collection attempt per Pakistan calendar day between 9:00 and 10:00 p.m.
Each report is requested once. If a report fails, its last successful figures
and original publication date are retained.

Websites and apps read the stored figures. Their requests do not contact MUFAP.