# PRE-MEETING CHECKLIST — Power and Might School
## Run this 24 hours before your pitch

---

## TECHNICAL SETUP (Do the day before)

### Laptop & Environment
- [ ] Laptop fully charged
- [ ] WiFi connection tested and stable
- [ ] Backup: USB tether to phone as fallback
- [ ] Screen brightness set to 75%+ (presenter brightness)
- [ ] Font size tested (readable from 10 feet away)
- [ ] Nothing else running (Slack, email, etc. closed)
- [ ] Do not disturb mode ON (disable notifications)

### Application Login
- [ ] Backend Django server running locally or accessible
- [ ] Frontend React app built and running
- [ ] You can log in as:
  - [ ] Finance manager account (see ledgers/invoices)
  - [ ] Teacher account (see grade entry form)
  - [ ] Student account (see report card)
  - [ ] Admin account (see audit logs)

---

## DATA PREPARATION (Verify sample data is realistic)

### Finance Module
- [ ] StudentLedgerAccount table has sample data (min 20 students)
- [ ] TransactionHistory shows recent payments/invoices
- [ ] Collection rate visible on dashboard (should show ~70%)
- [ ] Class breakdown shows varied collection rates (not all identical)
- [ ] Year/term selector works correctly

**Quick test:**
```
Go to: /admin/finance/  (or API endpoint)
Verify: 
  - StudentLedgerAccount count > 0
  - Sample student owes money (outstanding balance > 0)
  - At least 3 payment records exist
```

### Teacher Grade Entry
- [ ] Sample class data exists (JSS 1A, JSS 1B, etc.)
- [ ] Each class has 25-35 students
- [ ] Grade form shows all 5 components (Test 1, Group, Test 2, Project, Exam)
- [ ] Criteria labels match (auto-calculated totals work)
- [ ] You can enter marks and see real-time totals update

**Quick test:**
```
Login as teacher
Go to: Grade Entry > English > JSS 1A
Enter mark for first student: 12, 10, 13, 14, 75
Verify: CA Subtotal and Total auto-calculate
```

### Student Report Card
- [ ] Student has enrollment in active term
- [ ] Grades exist for at least 3 subjects
- [ ] Report card shows all components (Test 1, Group, Test 2, Project, Exam)
- [ ] Grade letter displays correctly (A1, B2, B3, etc.)
- [ ] Print button works (generates PDF)
- [ ] PDF shows school logo + professional formatting

**Quick test:**
```
Login as student
Go to: Report Card > Select Term 1, 2026
Verify: All subjects display
Click: Print
Verify: PDF opens with proper formatting
```

### Audit Log
- [ ] At least 5-10 entries exist
- [ ] Shows timestamp, subject, student name, field changed, old/new values
- [ ] IP address populated
- [ ] Device info (browser/OS) populated

**Quick test:**
```
Login as teacher
Go to: Audit Log
Verify: Entries visible with full details
```

---

## DEMO SEQUENCE — Practice Run (Do 2x)

### Practice Demo #1: Finance (2 min)
1. [ ] Open Finance module
2. [ ] Navigate to StudentLedgerAccount or collection stats
3. [ ] Point out: "These are the 800 students at Power and Might"
4. [ ] Show collection rate (72% collected, 28% outstanding)
5. [ ] Say: "This took the Finance Manager 6 hours to pull together. With us, it updates when you refresh the page."

**Timing check**: 2 minutes exactly? If not, practice again.

### Practice Demo #2: Teacher Grading (2 min)
1. [ ] Login as teacher
2. [ ] Open grade entry form for English, JSS 1A
3. [ ] Show 30 students pre-loaded
4. [ ] Enter marks for 3 students (real numbers, realistic)
5. [ ] Click "Save"
6. [ ] Point to totals: "Calculated automatically. No formula errors."

**Timing check**: 2 minutes exactly? If not, trim the script.

### Practice Demo #3: Student Portal (1.5 min)
1. [ ] Logout or switch browser tab
2. [ ] Login as student
3. [ ] Open Report Card
4. [ ] Show all 5 subjects (the grades you just entered)
5. [ ] Click Print (PDF opens)

**Timing check**: 1.5 minutes exactly?

### Practice Demo #4: Collections Dashboard (1 min)
1. [ ] Navigate to Finance stats
2. [ ] Show class breakdown (JSS 1A, 1B, 2, 3)
3. [ ] Point out: "JSS 1B is at 68%, needs follow-up"

**Timing check**: 1 minute exactly?

### Practice Demo #5: Audit Log (1 min) — *If time permits*
1. [ ] Show audit log entry
2. [ ] Point to: timestamp, field name, old/new value

**Total Demo Time: 7-8 minutes**

---

## SCRIPT MEMORIZATION

You should be able to say these WITHOUT looking at notes:

### Finance Pitch (60 seconds, word-for-word)
> "Today, Finance Manager spends 2-3 hours generating invoices, another 3 hours reconciling payments. With us, invoices generate in 30 seconds. Payments are tracked automatically. The Finance Manager goes from spending 8 hours on admin work to 2 hours on strategy."

**Practice**: Say this 3x until it flows naturally.

### Teacher Pitch (60 seconds, word-for-word)
> "Teachers mark exam papers for 1 hour, then spend 1.5 hours entering marks into gradebooks, then 1.5 hours calculating totals and typing report cards. That's 4 hours per subject per term. With us, they mark papers once, enter marks once, and report cards generate automatically. Teachers save 2+ hours per subject."

**Practice**: Say this 3x until it flows naturally.

### Student Pitch (45 seconds, word-for-word)
> "Instead of waiting for printed report cards, students log in anytime and see their grades instantly. Parents get an email notification. Students don't need to come to the office asking 'where's my report card?'"

**Practice**: Say this 2x until it flows naturally.

---

## NUMBERS TO HAVE READY

Memorize these (they'll ask):

| Metric | Answer |
|--------|--------|
| Time saved per week | 12.5 hours |
| Annual time value | 650 hours (1 FTE) |
| Annual cost savings | GHS 58,500+ |
| Platform cost | GHS 3,500/month |
| Break-even | Month 1 |
| Setup time | 2 weeks |
| Training time | 6 hours total |
| Go-live | Week 3-4 |
| Trial period | 30 days, free |

**Practice**: Someone asks "How much time do teachers save?" You answer: "2+ hours per subject per term" without hesitation.

---

## OBJECTION PREP

They might ask these. Have answers ready (not scripted, but know the direction):

1. **"This looks complex"**
   - How you'll answer: "It's 1 system instead of 5. After training, staff prefer it."

2. **"Staff will resist"**
   - How you'll answer: "Week 1 is hard. Week 2 they see the benefit. We provide hands-on training."

3. **"What about security?"**
   - How you'll answer: "Encrypted, daily backups, every change logged with timestamp + IP."

4. **"What if we switch later?"**
   - How you'll answer: "Your data is yours. We export to Excel. Zero lock-in."

5. **"We're managing fine now"**
   - How you'll answer: "True. But scale to 1,200 students without hiring more staff? That's where this helps."

6. **"Cost seems high"**
   - How you'll answer: "GHS 3,500/month replaces what you're spending on tools + staff time. Pays for itself in month 1."

---

## VISUAL AIDS TO BRING

Print and bring (physical backups):

- [ ] 1-page ROI summary (time savings table + annual value)
- [ ] 1-page pricing comparison (current spend vs platform cost)
- [ ] 1-page implementation timeline (week-by-week breakdown)
- [ ] 3-4 business cards (with your phone number)
- [ ] Sample report card (printed PDF showing quality)

---

## BACKUP PLANS

### If the WiFi dies:
- [ ] Have screenshots of the demo pre-taken (iPhone, saved locally)
- [ ] Open them in sequence like a slideshow
- [ ] Say: "Usually this is live, but let me show you the actual interface"

### If the app crashes:
- [ ] Have second laptop with demo pre-loaded and ready
- [ ] Switch immediately, say: "Let me pull that up on another device"

### If you forget a demo step:
- [ ] Keep going. Don't backtrack. They won't notice.
- [ ] Circle back if time: "One more thing I wanted to show..."

### If they ask about VP dashboard or advanced features:
- [ ] Say: "That's in development. For now, Finance + Academics + Audit trails are what you need."
- [ ] Don't promise anything not ready.

---

## MEETING FLOW (20 min total)

| Time | What | Who Talks |
|------|------|-----------|
| 0:00-0:30 | Welcome, agenda | You |
| 0:30-1:30 | Problem (admin overload) | You |
| 1:30-9:30 | LIVE DEMO (8 min) | Mostly you + system |
| 9:30-11:00 | Time/cost benefits | You |
| 11:00-17:00 | Q&A and objections | Them, then you |
| 17:00-20:00 | The ask (30-day trial) | You |

**Critical**: Stay within 20 minutes. If they want more, schedule a follow-up.

---

## FINAL CHECKLIST (Day of meeting)

Morning of the pitch:

- [ ] Slept well (you'll present better)
- [ ] Ate breakfast (no coffee jitters)
- [ ] Charged laptop to 100%
- [ ] Tested WiFi at the venue (or brought USB tether)
- [ ] Reviewed this checklist 1 more time
- [ ] Reviewed the script 2 more times
- [ ] Printed materials packed in bag
- [ ] Business cards in pocket
- [ ] Phone fully charged
- [ ] Arrived 15 min early (test projector, see seating)
- [ ] Took 3 deep breaths (you've got this)

---

## CONFIDENCE SIGNALS

You're ready to present when:

✅ You can do the 8-minute demo in the dark (muscle memory)
✅ You can answer any of the 6 objections without looking at notes
✅ You know the 8 key metrics (time/cost/timeline) by heart
✅ Your laptop runs the demo smoothly 3 times in a row
✅ You can explain the ROI in 1 sentence: "Saves 12.5 hours/week, pays for itself in month 1"

---

## WHAT SUCCESS LOOKS LIKE

**Best case**: "Let's do the free trial. I'll have your team trained by [DATE]."

**Good case**: "I need to discuss with the board, but I'm interested. Let's follow up in a week."

**Acceptable case**: "This is promising. Can you come back in 3 months when we have budget?"

**Not ideal**: "This is good, but we're happy with what we have."
→ Your response: "I understand. If you want to revisit growth planning in 6 months, I'm a phone call away."

---

## POST-MEETING (Day after)

- [ ] Send email recap (see template in adjusted pitch doc)
- [ ] Include ROI spreadsheet
- [ ] Include pricing breakdown
- [ ] Offer to schedule trial setup call
- [ ] Follow up in 1 week if no response

---

**You're ready. Good luck! 💪**
