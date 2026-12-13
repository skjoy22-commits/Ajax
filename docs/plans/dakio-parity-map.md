# Dakio Parity Map — 87 Screenshot → Ajax Module

নম্বর = স্ক্রিনশট-নাম (কন্টাক্ট-শিট dak87/sheets/, লাল-লেবেল)।
Bucket: A=আছে · B=বানাতে হবে (Platform) · C=মিত্র-ডিপার্টমেন্ট (AI-নিয়ন্ত্রণ, UI-বাইরে) · X=Scope-excluded.
Ajax-কাঠামো (যাচাইকৃত): merchant/{billing,booking-settings,bookings,contacts,decisions,inbox,nova,qr,services,settings} + public {auth,b,e,login,onboarding,landing}.

> [!IMPORTANT]
> **v3 — ২০২৬-১১-২৩ সম্পূর্ণ ভিজ্যুয়াল যাচাইকৃত (প্রতিটা স্ক্রিনশট individually)।**
> Sheet 5-7 এ বড় cascading ভুল ছিল — ss 65-81 আসলে Dakio সাইডবার ক্রমে Media→Courses→Comments→Accounting→Invoices→Content Studio→Ads Studio→Campaigns→Billing দেখায়।
> Support form, Support tickets, Addons, QR-এর Dakio-রেফারেন্স এই ৮৭-র মধ্যে **শুধু ss 109 (Support banner)** আছে — বাকিগুলো নেই।

## Sheet 1
| # | স্ক্রিন | ফিচার | Bucket | Ajax |
|---|--------|-------|--------|------|
| 1 | 154834 | Home (light) | A | / landing + home-cards |
| 2 | 155223 | Dashboard (dark) | A | / dashboard |
| 3 | 100 | Nova-settings | A | merchant/nova |
| 4 | 101 | Nova-settings expanded | A | merchant/nova |
| 5 | 102 | Dashboard (dark) | A | / home |
| 6 | 103 | Dashboard (dark) | A | / home |
| 7 | 104 | Add-a-new-business | B | business-switcher / মিত্র-নাম |
| 8 | 105 | Add-a-new-business | B | business-switcher |
| 9 | 106 | Add-business form | B | business-switcher form |
| 10 | 107 | Businesses list | B | business-switcher |
| 11 | 108 | Businesses list | B | business-switcher |
| 12 | 109 | Support banner | B | support-পেজ |

## Sheet 2
| # | স্ক্রিন | ফিচার | Bucket | Ajax |
|---|--------|-------|--------|------|
| 13 | 110 | Learn-about-Dakio | X | Content/Media |
| 14 | 111 | Media video-cards | X | Courses/Media |
| 15 | 112 | Media course-cards | X | Courses |
| 16 | 113 | Learn-about menu | X | Content |
| 17 | 117 | Landing + Sign-in | A | / + /login |
| 18 | 30 | About-your-business | A | merchant/settings |
| 19 | 31 | Home green-stats 5/9/0 | A | / home-cards |
| 20 | 32 | About-business form | A | merchant/settings |
| 21 | 33 | About form | A | merchant/settings |
| 22 | 34 | About form | A | merchant/settings |
| 23 | 35 | About form | A | merchant/settings |
| 24 | 36 | I am-in (Nova onboarding) | A | /onboarding |

## Sheet 3
| # | স্ক্রিন | ফিচার | Bucket | Ajax |
|---|--------|-------|--------|------|
| 25 | 37 | Nova-settings | A | merchant/nova |
| 26 | 38 | Nova-is-watching-data | B | insights (nova) |
| 27 | 39 | Business-hours | A | merchant/booking-settings |
| 28 | 40 | CEO-Office About-business | A | merchant/settings |
| 29 | 41 | CEO-Office form | A | merchant/settings |
| 30 | 42 | What-Nova-may-do | A | merchant/decisions |
| 31 | 43 | Decisions list | A | merchant/decisions |
| 32 | 44 | Decisions list | A | merchant/decisions |
| 33 | 45 | Business-hours | A | merchant/booking-settings |
| 34 | 46 | Business-hours dark | A | merchant/booking-settings |
| 35 | 47 | Contacts list | A | merchant/contacts |
| 36 | 48 | Messages thread | A | merchant/inbox |

## Sheet 4
| # | স্ক্রিন | ফিচার | Bucket | Ajax |
|---|--------|-------|--------|------|
| 37 | 49 | Contact-fields | B | contact-fields (nova-asks) |
| 38 | 50 | Enquiry-form builder | B | enquiry-builder |
| 39 | 51 | Enquiry-form + QR | B | enquiry-builder + embed |
| 40 | 52 | Pipeline kanban | X | Pipeline/Deals |
| 41 | 53 | Services Add-new | A | merchant/services |
| 42 | 54 | Services cards | A | merchant/services |
| 43 | 55 | Set-up-with-Nova 15% share | B | checklist / share-setup |
| 44 | 56 | Choose-what-to-automate | B | checklist |
| 45 | 57 | Onboarding checklist | B | checklist |
| 46 | 58 | Checklist columns | B | checklist |
| 47 | 59 | Checklist | B | checklist |
| 48 | 60 | Checklist detail | B | checklist |

## Sheet 5
| # | স্ক্রিন | ফিচার | Bucket | Ajax |
|---|--------|-------|--------|------|
| 49 | 61 | Bookings calendar | A | merchant/bookings |
| 50 | 62 | Bookings empty | A | merchant/bookings |
| 51 | 63 | Bookings date-picker | A | merchant/bookings |
| 52 | 64 | Inbox > Insights (stats+charts) | B | inbox/insights |
| 53 | 65 | Media (empty gallery) | X | Media |
| 54 | 66 | Courses (Programs) | X | Courses |
| 55 | 67 | Comments (social) | X | Comments |
| 56 | 68 | Accounting > Overview | X | Accounting |
| 57 | 69 | Accounting > Ledger (Chart of Accounts) | X | Accounting |
| 58 | 70 | Accounting > Accounts | X | Accounting |
| 59 | 71 | Accounting > Profit/Loss Report | X | Accounting |
| 60 | 72 | Quotes & Invoices | X | Invoices |

## Sheet 6
| # | স্ক্রিন | ফিচার | Bucket | Ajax |
|---|--------|-------|--------|------|
| 61 | 73 | Content Studio | X | Content/Ads-Studio |
| 62 | 74 | Ads Studio | X | Content/Ads-Studio |
| 63 | 75 | Ads Studio templates | X | Content/Ads-Studio |
| 64 | 76 | Campaigns overview | X | Campaigns |
| 65 | 77 | Campaigns > Coupons | X | Campaigns |
| 66 | 78 | Campaigns > Research | X | Campaigns |
| 67 | 79 | Campaigns > Growth | X | Campaigns |
| 68 | 80 | Campaigns > Goals | X | Campaigns |
| 69 | 81 | Campaigns > Goals (scroll) | X | Campaigns |
| 70 | 82 | Billing (Free plan, 498 credits) | A | merchant/billing |
| 71 | 83 | Plans (Free/Growth/Business) | A | merchant/billing |
| 72 | 84 | Plans (feature comparison) | A | merchant/billing |

## Sheet 7
| # | স্ক্রিন | ফিচার | Bucket | Ajax |
|---|--------|-------|--------|------|
| 73 | 85 | Plans (pricing details scroll) | A | merchant/billing |
| 74 | 86 | Billing > Top-ups | A | merchant/billing |
| 75 | 87 | Billing > Service Charges | A | merchant/billing |
| 76 | 88 | Billing > Dropship Statement | A | merchant/billing |
| 77 | 89 | Billing + Nova chat widget | B | chat-widget |
| 78 | 90 | Billing + chat widget scroll | B | chat-widget |
| 79 | 91 | Settings menu dropdown | A | merchant/settings |
| 80 | 92 | Settings Business-hours | A | merchant/settings |
| 81 | 93 | Settings Business-hours | A | merchant/settings |
| 82 | 94 | Settings Business-hours | A | merchant/settings |
| 83 | 95 | Settings Business-hours | A | merchant/settings |
| 84 | 96 | Settings Business-hours | A | merchant/settings |

## Sheet 8
| # | স্ক্রিন | ফিচার | Bucket | Ajax |
|---|--------|-------|--------|------|
| 85 | 97 | Settings business | A | merchant/settings |
| 86 | 98 | Settings business | A | merchant/settings |
| 87 | 99 | About-business dark | A | merchant/settings |

## Bucket tally (v3-চূড়ান্ত)
| Bucket | Count |
|--------|-------|
| A আছে | 46 |
| B বানাতে হবে | 13 |
| C মিত্র-ডিপার্টমেন্ট | 0 |
| X Scope-excluded | 28 |
| মোট | 87 |

## বানানোর-কাজ (B = ১৩ স্ক্রিনশট, ৯ ফিচার-গুচ্ছ)

> [!NOTE]
> Support form/tickets, Addons, QR-এর Dakio-রেফারেন্স ৮৭-র মধ্যে নেই (শুধু ss 109 = support banner আছে)।
> এগুলো হ্যান্ডঅফ-ব্রিফ থেকে ফিচার হিসেবে থাকবে, Dakio-স্ক্রিনশট রেফারেন্স ছাড়া।

| # | ফিচার | Dakio ss রেফ | নোট |
|---|-------|-------------|-----|
| 1 | support-পেজ | 109 (banner only) | টিকেট-ফর্ম + লিস্ট — ডাকিও-ডিজাইন থেকে স্বাধীনভাবে |
| 2 | checklist / share-setup | 55–60 | ১৫%-শেয়ার + অটোমেশন-চয়েস + চেকলিস্ট (৬ ss) |
| 3 | contact-fields (nova-asks) | 49 | কাস্টম ফিল্ড CRUD (১ ss) |
| 4 | enquiry-builder + embed | 50, 51 | ফর্ম-বিল্ডার + embed + QR (২ ss) |
| 5 | business-switcher / মিত্র-নাম | 104–108 | মাল্টি-বিসনেস (৫ ss) |
| 6 | chat-widget | 89, 90 | Nova chat overlay (২ ss) |
| 7 | insights | 38, 64 | Inbox stats ড্যাশবোর্ড (২ ss) |
| 8 | addons Pixel/GTM | — (no ss) | হ্যান্ডঅফ-ব্রিফ থেকে |
| 9 | no-show flag | — (no ss) | বুকিং-ভিত্তিক |

## স্কোপ-বহির্ভূত মডিউল (X = ২৮)
Media, Courses, Comments, Accounting (Overview/Ledger/Accounts/Reports/Shortcuts), Invoices, Content Studio, Ads Studio, Campaigns (overview/Coupons/Research/Growth/Goals), Pipeline/Deals, Learn-about/Content
