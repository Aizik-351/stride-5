# Stride: setup guide

Stride is a study app where students sign in with Google, or with an email and password, and pick a nickname, which is what the leaderboard shows. You unlock the Admin page once with a passcode, and from then on Admin is tied to your account. Each account can be signed in on one device at a time.

It runs on three free or pay-as-you-go services:

| Service | What it does | Cost |
|---|---|---|
| **Supabase** | Google sign-in, database, security rules | Free tier is enough to start |
| **Vercel** | Hosts the app and its small server functions | Free "Hobby" plan (non-commercial use only; if you charge students, Vercel requires the Pro plan) |
| **Claude API** | Reads syllabuses and writes lessons | Pay per use, billed by Anthropic |

Allow about an hour for the first setup. You need a Google account, and a GitHub account for deploying.

---

## 1. Create the Supabase project

1. Go to **supabase.com**, sign up and click **New project**. Pick the region closest to your students and save the database password somewhere safe.
2. When it's ready, open **SQL Editor → New query**, paste everything from `supabase/schema.sql`, and click **Run**. It should finish with "Success".
3. Open **Project Settings → API** (in newer dashboards: **API Keys**) and note three values:
   - **Project URL** → this is `SUPABASE_URL`
   - **anon / publishable** key → this is `SUPABASE_ANON_KEY` (safe to be public)
   - **service_role / secret** key → this is `SUPABASE_SERVICE_ROLE_KEY` (**never share this or put it in the app's code**)

## 2. Turn on Google sign-in

1. Go to **console.cloud.google.com**, create a project, then open **APIs & Services → OAuth consent screen**. Choose **External**, fill in the app name (Stride) and your email, and save.
2. Open **Credentials → Create credentials → OAuth client ID**, type **Web application**.
3. Under **Authorized redirect URIs** add:
   `https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback`
   (Your project ref is the part of your Supabase Project URL before `.supabase.co`. Supabase also shows this exact URL on its Google provider page.)
4. Copy the **Client ID** and **Client secret**.
5. In Supabase, open **Authentication → Sign In / Providers → Google**, switch it on, paste the Client ID and secret, and save.
6. Publish the consent screen (**OAuth consent screen → Publish app**) so anyone with a Google account can sign in, not just test users.
7. So that Google shows your site's address instead of the Supabase one: in the same OAuth client, add your Vercel address (for example `https://stride-study-app.vercel.app`) under **Authorized JavaScript origins**, and add a Vercel environment variable `GOOGLE_CLIENT_ID` set to the same Client ID (see step 3 below). Without it, sign-in still works through Supabase.

## 2b. Turn on email and password sign-in

Students can also create an account with an email and a password (typed twice), and sign in with those from then on. No confirmation email is needed.

1. In Supabase, open **Authentication → Sign In / Providers → Email**. Turn **Enable Email provider** on and **Confirm email** off, and save. New accounts are then signed in straight away.
2. **Forgot password?** still works by email, so it needs email sending set up: Supabase's built-in service only sends to members of your Supabase team. To set it up, use an email service such as Resend (needs a domain you own) or Brevo, and enter its SMTP details under **Authentication → Emails → SMTP Settings**. Until then, students who forget their password should ask you.

If you later want confirmation links, turn **Confirm email** back on (after setting up email sending); the app handles both.

**If students say they can't create an account:** check **Confirm email** first. If it is on but email sending isn't set up, sign-up stops with "Emails can't be sent to this address yet" or "Too many emails sent" (Supabase's built-in service sends only a few emails an hour). Turn it off, or set up SMTP as described above.

**Slow connections:** the app is built to start quickly on weak mobile data. The sign-in library is served from this site (`public/vendor`), not another one. The app's settings are cached by Vercel. Nothing from another site holds up the first screen. A request that gets no answer is given up after 30 seconds and retried. If an account still can't load, the student sees **Couldn't load your account** with a **Try again** button, not the sign-in form.

## 3. Get a Claude API key (optional)

The API key is optional. Without one, the site's AI features switch off and you add content by importing course files instead (see **Without the Claude API** below). You can add a key at any time to switch them back on.


1. Go to **console.anthropic.com**, sign in, add a payment method and some credit under **Billing**.
2. Open **API Keys → Create key** and copy it. This is `ANTHROPIC_API_KEY`.

## 4. Deploy to Vercel

1. Put this folder in a new **GitHub** repository (on github.com: **New repository → uploading an existing file**, and drag in the folder's contents).
2. Go to **vercel.com**, sign in with GitHub, click **Add New → Project** and import the repository. Framework preset: **Other**. Leave the build settings empty.
3. Before clicking Deploy, open **Environment Variables** and add:

| Name | Value |
|---|---|
| `SUPABASE_URL` | from step 1 |
| `SUPABASE_ANON_KEY` | from step 1 |
| `SUPABASE_SERVICE_ROLE_KEY` | from step 1 |
| `ANTHROPIC_API_KEY` | from step 3 |
| `ADMIN_PASSCODE` | a passcode of **at least 8 characters** that only you know |
| `STUDENT_DAILY_AI_LIMIT` | optional, default `30` AI requests per student per day |
| `ANTHROPIC_MODEL` | optional, default `claude-sonnet-5-5` |

You'll add four more settings for reminders in step 8: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` and `CRON_SECRET`.

4. Click **Deploy**. Vercel gives you a web address like `https://stride-xyz.vercel.app`.
5. Back in Supabase, open **Authentication → URL Configuration**. Set **Site URL** to your Vercel address and add it under **Redirect URLs** too. Without this, Google sign-in sends people to the wrong place.

## 5. Make yourself admin

1. Open your Vercel address with `?admin` at the end (for example `https://your-app.vercel.app/?admin`), sign in (with Google or email and password), and pick a nickname.
2. The passcode box opens by itself (or tap **Admin access** at the bottom of the home screen). Enter your `ADMIN_PASSCODE`. Students using the normal address don't see **Admin access** at all.
3. The **Admin: add and manage subjects** button appears. Your Google account stays admin from now on, on any device.

After 5 wrong passcode attempts, that account is locked out of trying again for an hour.

**Other teachers:** give them the `?admin` address and the passcode, or skip that and make them admin yourself: Supabase **Table Editor → profiles**, find their row, set `is_admin` to `true`.
**Removing an admin:** set `is_admin` back to `false` in the same place.
**Changing the passcode:** change `ADMIN_PASSCODE` in Vercel (**Settings → Environment Variables**), then redeploy. Existing admins stay admin.

## 6. Add your first course

1. In Admin, add the course, its **category** and the syllabus, plus any materials. Students pick one category and only see its courses, so pick the category from the list to keep the spelling the same every time:
   - **SS 1**, **SS 2**, **SS 3**: a class's courses for its three terms (see *Courses for SS 1 to SS 3* below).
   - **UTME**, **O' Level**, **UTME & O' Level**: exam preparation. Daily targets finish these courses before the exam date you set in Admin (a UTME & O' Level course: whichever comes first). SS students can take them as well as their class's courses.
   - **100 Level** to **600 Level**, or anything else you type, for university and other programmes.

   **UTME & O' Level courses** are built from both syllabuses (JAMB and WAEC/NECO): give the AI both. The AI prompt (rule 9c) merges shared topics into one, covers each objective to the depth of whichever exam goes deeper, keeps topics only one exam tests (marked "(UTME only)" or "(O' Level only)" in their objectives), gives quick UTME-style multiple-choice practice plus worked answers for O' Level theory, and labels each past question with its exam, for example "UTME 2019" or "WAEC 2021". Lessons the app writes one level at a time for these courses are told the same.

   For example, Mathematics, Further Mathematics, Chemistry, Physics and Biology each in SS 1, SS 2, SS 3, UTME, O' Level and UTME & O' Level. Every course has one set of lessons; each student's level (Beginner, Intermediate or Expert) decides how it's taught. Claude splits the syllabus into units and estimates how many study sessions each unit needs.
2. Under the course, set the **finish-by date**: the deadline to finish the syllabus, such as the exam date. Students never see this date; they see how long the course will take them, e.g. "Meeting your targets every day, you'll finish this course in about 6 weeks". Open **Units and sessions** to adjust how many sessions each unit has (Claude estimates them from the syllabus), then tap **Save exam date and units**. Students' daily targets are worked out from these. The **typical session length** (15 minutes by default) is only used for the time estimates students see.
   **Courses for SS 1 to SS 3.** Open **Units, terms and sessions** and choose each unit's term: **1st term**, **2nd term** or **3rd term**. Above it, the course shows how many units each term has, and how many have no term yet. A student in that class studying for school gets their term's units ticked for them: daily targets cover only those, and the course page lists the units by term with theirs first. A unit with no term is left out of every term's targets (students can still open it). Until a course has any terms set, its targets cover the whole course. Terms can also come from the course file (`"term": 1`, `2` or `3` on each topic; "Download for AI" asks for them in SS courses).
3. Tap **Prepare level 1** so lessons are ready for students. Preparing is done once with your account, so it doesn't count toward students' daily limits.

### Without the Claude API: importing course files

If `ANTHROPIC_API_KEY` isn't set in Vercel, the site never calls Claude, so it needs no API credits. Lessons and past questions are prepared outside the site, by Claude in chat or by any other AI, and imported:

1. In Admin, add the course with its category. You can type its topics, one per line, or leave them for the course file. Upload its materials as PDF or Word files: their pictures are cropped out and saved, and their text is kept. Students don't see a course until it has topics.
2. Tap **Download for AI** on the course. This gives you a text file with the instructions for the AI (from `public/ai-prompt.txt`), the course's topics, its pictures and the text of its materials. For a course that isn't in the app yet, use **Download the general AI prompt** instead.
3. Give that file and the syllabus to the AI (or send everything to Claude in chat). It replies with a course file: every syllabus topic with 3 lesson levels, plus any past questions. Topics in the materials but not in the syllabus are left out. Topics the materials don't cover are still written, and marked as written by AI.
4. In Admin → **Import course content**, upload the file or paste the reply, then tap **Import**. Several batches can be imported together. Importing again updates the course: topics are matched by name, levels in the file replace the old ones, and past questions already there are skipped. Any problems in the file are listed, so you can send them back to the AI to fix just those parts.
5. Open **Review lessons → Written by AI** and check those items. Tap **Looks right** or **Edit** to clear each one.

While AI is off, students who reach a level that isn't prepared see "not ready yet". Photos of question papers and past papers in PDF form need AI to be read, so have them turned into a course file instead.

### Students and activity (Admin → Students and activity)

Only admins can open this page; the database refuses anyone else. It shows nicknames, never email addresses.
- **Overview:** total students and new sign-ups this week; how many studied today, this week and this month.
- **Engagement:** how many students with a target today have met it, average target days in the last 7 days, average current streak (and how many are on 7+ days), and how many have reminders on.
- **By category** and **by course:** students per category; for each course, registrations, how many were active this week, average topics mastered, and each topic's quiz results.
- **Topics students struggle with:** topics where at least 3 students took the quiz and fewer than 60% passed.
- **All students:** search by nickname, filter by category or activity ("Quiet for 7+ days" finds students who've gone quiet), and sort by last active, XP, streak or newest. Each shows category, join date, last studied, streak, topics mastered, lessons, reminders and registered courses.

"Today" uses the admin's date, so for students in other time zones the daily figures can be off by a few hours.

### Editing and deleting (Admin → each subject)

- **Units and sessions:** rename, add or remove units, and set each unit's sessions. **0 sessions** keeps a unit for practice but leaves it out of students' daily targets. Removing a unit also deletes its prepared lessons (you're asked to tap twice). Tap **Save exam date and units** to apply changes.
- **Study materials:** **Remove** deletes a file and any of its images that aren't used in a lesson. Lessons already written from it stay until you rewrite them in Review lessons.
- **Past-question imports:** in **Past questions → Imports**, **Delete all** removes everything from one import (one file, or one page range of a PDF) along with its images. Useful if an import went wrong or was done twice.
- **Whole subject:** **Remove subject** deletes everything in it.

### Checking content (Admin → each subject)

- **Review lessons:** every prepared level, unit by unit, with facts, explanations, worked examples, questions and their figures. **Edit** any item to fix the fact, explanation, example, worked steps, answer, common mistakes, or any question's text, options, correct answer, difficulty, explanation and steps, with a live preview of how students will see it (including maths and chemistry formatting). You can also tap an option to make it the correct one, **Remove** an item (students' progress is kept), or **Rewrite this level**.
- **Students are told about changes.** When a level a student has already studied gets new facts, or a fact, worked example or question in it is corrected or edited (by editing here, rewriting the level or importing it again), the topic card shows **Updated: Level N: 1 fact changed, 1 new fact**, with **Study the changes**, **Redo level N** and **Dismiss**. The home screen lists such levels under **Updated lessons**; tapping one studies the changes. **Study the changes** teaches only the changed and new facts, with their worked examples and questions; new facts, and questions not answered correctly before, earn XP, as in a redo. Redoing the level goes through all of it again, including the changes. Either one clears the notice. Removing an item, or clearing its "written by AI" mark, doesn't count as a change. New facts in the level a student is still on are just taught in their next lesson.
- **Images:** every image cut out of your materials and past questions, showing which file and page it came from and how often it's used. Edit captions, **Replace with JPG** (other image types are converted to JPG automatically) or **Remove**. A replaced image updates everywhere it's used.
- **Past questions:** import and check past papers (below).
- **Flagged by students:** facts, worked examples and questions students have flagged, most-flagged first, with each student's reason, any details they added, their nickname and what they saw at the time. Fix the item here (tap the right option, **Edit** or **Remove**), then tap **Mark as fixed**. Fixed flags move to the **Fixed** tab; if a student flags the item again, it comes back. The button shows how many items are waiting.

### Flagging (students)

In a lesson, the flag button at the top right flags whatever is on screen: a fact, a worked example or a question (including past, practice and theory questions). The student picks a reason from a list, for example "The marked answer is wrong", "More than one answer is correct", "It is hard to understand" or "Picture is missing, wrong or unclear", and can add details ("Something else" needs details). The flag turns red once sent; tapping it again changes the reason or removes the flag. In the end-of-topic quiz, questions are flagged from the results screen, so the quiz timer isn't affected. Lesson timers keep running while the flag box is open. Only shared content can be flagged: prepared lessons and past questions, not levels written just for one student.

### Images in materials

Diagrams, graphs and pictures are kept when you upload materials:
- **PDF:** each page is scanned for pictures and drawn diagrams, which are cut out as JPGs. A caption is taken from a nearby "Fig…" or "Diagram…" line.
- **Word (.docx):** embedded pictures are saved.
- **Photos of pages:** Claude transcribes the text and marks where diagrams are, and they're cut out of the photo.

When Claude writes a lesson, it is shown the diagrams near the matching passages and can attach one to a fact, worked example or question ("Study the diagram above…").

Students see a picture's caption as **Fig. N: title**, numbered in the order pictures appear in that lesson, quiz or study-pack PDF (a picture shown again keeps its number). The title is the picture's caption without the source document's own figure number, labels such as "Sample Problem 2.2:", references in [brackets] or a cut-off ending; edit captions in **Admin → Images** to give pictures short titles such as "A car pulled by two ropes". Admin shows captions as saved, and each picture's source file and page.

Detection is automatic, so check the **Images** screen after uploading. Tables or page decorations are sometimes picked up as figures (remove them), and a figure can be cropped badly (replace it with a clean JPG).

### Past questions

Admin → subject → **Past questions** → choose files (PDF, photos or JSON) → **Import**. Questions are stored exactly as written; Claude never rewrites them. Students see a **Past questions** panel on the subject page with "Practise 10 questions" and a button per year, timed like other questions.

- **PDF past papers:** two-column layouts are read in the right order, subscripts and superscripts are kept (H₂SO₄, 10²³, Cu²⁺), and diagrams are cut out and attached to their questions. Claude is shown the diagrams, so questions whose options are drawn as pictures (e.g. structural formulas) and diagram questions can be read and solved. Pictures that don't belong to any question, like adverts, are discarded. For a book with several subjects, enter the **page range** for one subject at a time; 50–100 pages per import works well, and the browser must stay open until it finishes. Importing the same pages twice creates duplicates; delete the extra import under **Imports**. If the paper has an answer section (headed "Answers", "Answer key" or "Marking scheme"), it's used. Questions without an answer are solved by Claude and marked **Answer by Claude**.
- **Photos of a paper (JPG or PNG):** select all the pages of one paper together, including the answer page if there is one, and import. Claude reads each photo, keeps the questions exactly as written, cuts out diagrams and uses the answer key if it finds one; questions without an answer are solved by Claude and marked **Answer by Claude**. Pages are read in file-name order (IMG_1, IMG_2, …), so photograph them in order. Import one paper at a time. For best results, take each photo straight on, in good light, with the whole page in view. Each photo is one Claude request.
- **JSON files:** select the JSON together with its image files. Many layouts work, for example:

```json
{ "questions": [
  { "question": "Which apparatus is shown?", "options": {"A": "Funnel", "B": "Burette", "C": "Pipette", "D": "Beaker"},
    "answer": "A", "image": "fig12.jpg", "year": 2019, "explanation": "It is a filter funnel." },
  { "q": "\\(\\dfrac{36}{18}\\) = ?", "choices": ["1", "2", "3", "4"], "correct": 2 }
] }
```

  Options can be a list, an A–D object, or separate `optionA`… fields. The answer can be a letter, the option text, or a number (1 = first option). Images can be file names of images you select with the JSON, or `data:` images inside the file.
- **Checking:** with the checkbox on, Claude writes explanations where a question has none, sorts each question into a syllabus unit, and solves every question. If its answer differs from the file's, the question is marked **Check**. Open **Needs checking**, then tap the right option or press **Answer is right**.


**Theory questions.** A course file's `past_questions` can also hold written-answer questions (`"k": "th"`) with a `ctx` (shared intro), `p`, `marks`, `points` (each with `t`, `kw` key words, `m` marks) and a `model` answer. Add `"final"`, a list of accepted final answers (e.g. `["2.5 A", "2.5 amps"]`), so students can be marked on the final answer alone; without it, the last key point counts as the final answer. Re-importing a theory question that's already there adds or updates its `final` list. Students type in one answer box, whose faint hint says "Type workings in full or part to earn more XP". The correct final answer on its own earns 5 XP and counts the question as correct; each other key point covered in the workings earns 1 XP more. They see a tick or cross for the final answer and each key point, plus the model answer. Without a Claude API key the app checks for the key words (it ignores them after "not"/"non", allows small spelling slips, and `a * b` means b within a few words after a). With a key set, Claude marks each point by meaning instead. Students find them under the course's **Theory questions** button; admins see them, with their key words, under **Past questions**.

**Choosing past questions.** The course page has a **Past questions** and a **Practice questions** button, each with how many questions there are. Each opens its own page where students choose the **Type** (multiple choice or theory), **Topics** (a list, with **All topics** and the total at the top), **Level** (easy, medium, hard), **Years** (past questions only) and **How many questions**: 5, 10, 20, all of them, or any number typed in. Every option shows how many questions it has, given the other choices; nothing chosen in a row means all. New and previously missed questions come first. Past questions without a topic are under **Other**, choices are kept while the app is open, and a session left part-way continues when the same questions are chosen again. Leaving or finishing a session returns to its page.

**Practice questions.** A course file can also have a `practice_questions` list, in the same formats as `past_questions` (multiple choice or `"k": "th"`), for original exam-style problems that are not from past papers. They are imported with no year and marked as practice. Students see them in their own **Practice questions** box on the course page (choosing topics, level and how many, as for past questions); admins see them under **Past questions** labelled **Practice**. Import them with **Import into this course**.

**Time limits.** Any question in a course file (lesson, worked-example practice, topic quiz, past or practice question; not theory) can have `"t"`, its time limit in whole seconds: `"t": 90` gives 90 seconds, `"t": 0` means no time limit (no countdown, and it never times out), and without `"t"` the usual limit for its difficulty is used (30 s easy, 45 s medium, 60 s hard). Anything else, such as `-5` or `1.5`, is reported and ignored. `"t"` only sets the timer; `"d"` still sets the difficulty. Students see the limit next to each question (e.g. "Limit 90s" or "No time limit"). Questions with their own limit are left out of the pace averages on the home screen. Importing the file again updates the limits of questions already there without touching students' progress, and doesn't mark the level as updated. Admins can also change a question's limit with **Edit** in Review lessons or Past questions. **In a topic quiz every question is timed**, including the past and practice questions mixed into it: a question uses its `"qt"` (its time limit in a topic quiz, whole seconds above 0, given to past and practice questions so they can stay untimed with `"t": 0` everywhere else), else its own `"t"` if above 0, else the usual limit for its difficulty. So `"t": 0` never makes a quiz question untimed. Re-importing updates `"qt"` like `"t"`.

**Worked examples.** In a course file, each worked example can have `"after": n`, the fact (counted from 1 in its level) whose method it practises, and up to 5 practice questions. A worked example is taught straight after its fact, once that fact and the ones before it are learned or in the same lesson; without `"after"`, it waits until every fact in its level is learned. Each lesson asks one of its practice questions, a different one each time, and a wrong answer brings back another one like it before the lesson ends.

**Topic quiz questions.** Each topic in a course file can have a `"quiz_questions"` list of 20 to 25 new questions, in the lesson question format (`"mc"`, `"tf"`, and `"in"` typed answers for hard ones), used only in that topic's quiz. A topic with quiz questions is quizzed on 15 questions: up to 5 of the topic's past multiple-choice questions (chosen at random; theory past questions stay in the past-questions section), the rest from its quiz questions, and more past questions if the quiz questions run out; a pool of 15 or fewer is used whole. Retakes prefer questions the student didn't get in their last attempt, and the order is shuffled. Past questions show a **Past question · year** badge and their picture, and the results show their explanation and steps, with "Answer worked out, not from the paper's key." when the answer wasn't on the paper. Questions are tracked by a stable id (topic, year and question text), so this survives a re-import. Without quiz questions, the quiz mixes lesson questions and past questions as before. Quiz questions never appear in past- or practice-question practice. Importing leaves out any quiz question that repeats one of the topic's lesson questions, examples or worked problems, and says so. Admins see them under **Past questions**, labelled **Topic quiz**. (An older `"quiz"` list is read the same way.)

**Formulas.** Each level in a course file can have an optional `"formulas"` list: `[{ "name": "Number of moles", "formula": "n = \\dfrac{m}{M}", "where": "\\(m\\) mass in g, \\(M\\) molar mass in g/mol" }]` (LaTeX without `\( \)` around the formula; double the backslashes in JSON). Students download a topic's formulas from **Formulas (PDF)** on its card, or a whole subject's from **Download formulas (PDF)** on the course page (one section per topic). The PDF opens first in a **preview** that shows every page exactly as it will be saved, with **Download PDF** and **Back**. It has the Stride logo and name watermarked on every page. For a topic without a formulas list, Claude writes one from its lessons when AI is on (saved per student, and rewritten if the lessons change); otherwise the equations are picked out of its facts, worked examples and extra notes (worked-out numbers and chemical reactions are left out). Importing a level with only `"formulas"` (no facts) updates the formulas of a level already there. Formula lists need the `formulas` column, so run the latest `supabase/schema.sql` once.

**Extra notes.** Each level in a course file can have an optional `"extra_notes"` string: longer Markdown notes (derivations, why methods work, background maths) with `##`/`###` headings, paragraphs, bullet and numbered lists, tables, **bold** and *italic*, and maths in LaTeX (`\( \)` inline, `\[ \]` displayed, `\ce{}` for chemistry; double the backslashes in JSON). When a student finishes a level that has notes, the results screen says so, and Continue (or Keep going) opens an **Extra notes (optional) — Level N: topic** screen with **Continue** and **Skip**. Each level's notes are offered this way once, and reading them is never needed to unlock anything. Students can also open them any time from **Notes and extras → Extra notes** on the topic card. **Download as PDF** on the notes screen saves that level's notes as an A4 PDF with the Stride logo and name watermarked on every page, maths and tables included. Admins see them under **Review lessons**, below each level's heading. Re-importing a course updates the notes of matching levels without touching progress; a level with only `"level"` and `"extra_notes"` updates just its notes, and a file without `extra_notes` leaves existing notes as they are. Opening, finishing and skipping are recorded in each student's saved progress (`xn`) for stats only. Notes are stored in the `notes` column of the `lessons` table, so run the latest `supabase/schema.sql` before importing them.

**Notes and extras.** To keep topic cards short, a card shows only the title, "N of M sessions · Level L" and its progress bar, plus one **Notes and extras** button with a count. That button opens a list of whatever the topic has: **Past lessons**, **What you need first**, **Extra notes** (Level 1 to 3) and **Formulas (PDF)**. Topics with none of these show no button. The **Updated: Level N** notice stays on the card itself.

**Admin layout.** Admin has three tabs. **Secondary** has SS 1 to SS 3, UTME, O' Level and UTME & O' Level courses, plus the exam dates. **University** has 100 to 600 Level and any other category. **Tools** has course import, the general AI prompt and reminder setup. Subjects are grouped under their category, and each is folded to one line (units, levels prepared, flags) until you tap it. An opened subject has three sections: Lessons and questions, Course settings, and Study materials. **Faculties** on a university course folds to one line showing what's ticked; tap it to change, then **Done**. **Import into this course** opens the Tools tab with the course already picked.

**Going back inside a lesson.** Back steps through the lesson one screen at a time. For a difficult idea taught in parts (Situation, Guess, Demo, Reveal, Name it, Try it), going back from the next question opens its last part first, then each earlier part in turn, with answers shown. Next goes forward the same way, and after the last part it returns to where the student was.

**Formula match uses only what's been learned.** A Formula match in a lesson, in the Question mix and in Match up only uses formulas from facts the student has learned. In a lesson that includes the facts taught earlier in the same lesson. A formula counts as learned once a learned fact shows it or names it. When every fact in the level is learned, all its formulas count. Match up in Play draws from every registered course.

**Urgency when the target isn't done.** From 6 pm, if today's target isn't met, the home page shows a red banner: "N sessions left today (about M min)", what skipping costs ("Skip it and tomorrow's target goes up from 4 to 5 sessions"; the app works this out from the exam date and timetable), and "Your 12-day streak ends at midnight if you don't study" when the student hasn't studied yet today. It looks like an alarm: a ringing alarm clock, a glow that pulses out from the box, and a live "Today ends in 4:12:09" countdown to midnight. From 11 pm it turns darker red, rings faster, gets a moving yellow-and-black hazard stripe and a flashing border, and reads "Last chance today". Students who turn on reduced motion on their phone see it without the animation. The evening reminder notifications say the same: the app sends the skip cost and the streak at risk with today's schedule (`sk`, `sr`), and `api/remind.js` adds them to the 6 pm, 9 pm and 11 pm reminders.

**Reminders when sharing a device.** A phone or browser only gets reminders for the account that most recently opened Stride on it. Signing out also stops that account's reminders on that device.

**Past lessons.** Once a student has finished a lesson in a topic, its card's **Notes and extras** list shows **Past lessons**. This opens a list of each lesson they've done, newest first, with its date, level and items. Below that, **Everything learned in level N** covers all the items learned so far in a level. Students can go over any of them at any time, even before the topic is finished. Going back doesn't change where they are in the topic, and only questions they haven't answered correctly before earn XP. Lessons are remembered from this version on (in the student's saved progress, `ls`, the last 60 per topic). Lessons from before it are covered by the "by level" option. Going over a lesson again is saved separately from the topic's normal lessons. Leaving one partway doesn't affect an unfinished lesson in the topic. Tapping the topic continues the normal lesson, and **Past lessons** offers to continue the one being gone over.

**Teaching difficult ideas (new lesson parts).** All of these keys are optional. A course file without them looks exactly as before, and the app ignores keys it doesn't know.

- **Difficult facts.** A fact with `"situation"` or `"guess"` is taught one screen at a time, each screen labelled with its part, its number (for example *Guess · 2 of 6*) and the level:
  1. **Situation**: `"situation"`, an everyday situation the idea explains.
  2. **Guess**: `"guess"`, an `"mc"` or `"tf"` question asked before any explanation. It isn't marked and gives no XP. After the pick the app shows the right option, `"sol"`, and why each wrong option is wrong (from the guess's `"why"` list). Next stays locked until the student picks.
  3. **Demo**: `"demo"`, if the fact has one (see below).
  4. **Reveal**: `"img"` first, then `"reveal"`, the working as lines or bullets.
  5. **Name it**: `"t"` (the term or formula), `"why"` and `"ex"`, then **What each symbol means** (`"symbols"`), **Where the comparison stops** (`"limit"`) and **Common mistakes** (`"mistakes"`, a list).
  6. **Try it**: `"tryit": {"p", "ans"}`. The answer stays hidden until **Show answer**.

  Then come the fact's normal check questions. A part the fact doesn't have is skipped. The whole fact still counts as one item in a session. Looking back at the fact (the back arrow, or admin **Review lessons**) shows every part on one page. Facts without `"situation"` or `"guess"` keep the usual layout; `"symbols"`, `"limit"`, `"mistakes"` and `"demo"` are shown under them if present.
- **Worked examples** with `"recognise"`, `"check"` or steps written as `{"work", "note"}` use this order:
  1. **How to recognise this method** (`"recognise"`)
  2. the problem
  3. numbered steps: the working in bold and the note in plain text under it
  4. the picture
  5. **Answer**
  6. **Quick check** (`"check"`, or `"why"` if there is no check)
  7. **Common mistakes**
- **Worked answers** (topics without calculations, `"calc": false`): the same keys hold a worked answer to a common exam question type (define, explain, compare, discuss, apply to a case). The lesson shows **How to recognise this kind of question**, the question, the answer plan as steps (the point in bold, why it earns marks under it), a green **Model answer** box (Markdown allowed) and **What the examiner looks for** (`"check"` or `"why"`), then Common mistakes. The AI prompt asks for at least one in each such level, and never one that just answers a past question.
- **Why each wrong option is wrong.** Both AI prompts now require a `"why"` list on every multiple-choice question (one entry per option, `null` for the correct one), with the exact mistake or confusion behind each wrong option. The lesson writer in the app keeps these lists too; one with the wrong number of entries is left out.
- **Nigerian examples.** The AI prompt asks for everyday situations from Nigerian students' lives (generators and NEPA light, phone data, danfo buses, markets, Naira prices) where they genuinely fit, never forced.

  Each worked example is still one item. Its practice questions are asked one at a time. After a wrong answer the student sees the explanation for the option they picked, and then a spare question from the same list comes straight away. The questions not used stay for reviews. Older worked examples keep their current layout. In the admin editor, a step's note is written after ` || ` on the same line.
- **Option explanations.** Any multiple-choice question (lesson, practice, quiz, past or practice paper) can have `"why"`: a list the same length as `"o"`, with `null` for the correct option. When a student picks a wrong option, the explanation for that option is shown above the solution: in lessons, in the topic quiz review and in games. It stays attached to its option however the options are shuffled. If the list has the wrong length, the import summary says so and leaves it out.
- **Demos.** `"demo": {"ask", "frames": [{"label", "n": [...], "v": [...], "caption"}], "after", "text": [...]}` on a fact or worked example. The app shows **Ask first**, then **Play the demo**. This plays each frame as a stem plot (heights `v` at positions `n`), with its label above and caption below, over about 17 seconds in all (between 1.2 and 4 seconds per frame). While it plays, the button reads **Pause**: tap it to stop on the current frame, then **Resume** to carry on from there. The **‹** and **›** buttons step back and forward one frame at a time (pausing it). After the last frame it shows **Ask after**, and the button reads **Replay**. A demo with no `"frames"` shows `"text"` as numbered steps. A frame whose `n` and `v` aren't number lists of the same length is reported and left out.
- **Demo videos.** A demo can also have `"video"`: the name of an entry in the course file's top-level `"videos"` map, which sits next to `"images"`:
  ```json
  "videos": {
    "demo_impulse_response": {"data": "data:video/mp4;base64,…", "caption": "One clap into the echo room gives h[n] = {1, 0.5}", "from": "Stride demo, EEG 213 Topic 6", "seconds": 18}
  }
  ```
  - **Attached files.** You can also attach `.mp4` files with the course file when importing. Each is matched to `"demo.video"` by its file name without `.mp4`.
  - **Storage.** On import each video is uploaded to the **videos** Storage bucket, with a row in the `videos` table (name, storage path, caption, from, seconds, size, course). Run `supabase/schema.sql` again to add the bucket and table; they use the same rules as pictures. The lesson keeps only the name and a reference, never the video data. Importing again reuses a video with the same name and size instead of uploading it again.
  - **Import summary.** It lists videos added and reused. A `"demo.video"` name that isn't in `"videos"` or the attached files is listed as a problem, and that demo uses its frames.
  - **In a lesson.** The student sees **Ask first** and a **Watch** button. Nothing plays until they tap it, which saves data on phones. The video plays muted and inline, with controls, a caption, **Replay** and a **0.5x / 1x** speed button. When it ends, **Ask after** appears. Students can tap **Next** without watching.
  - **Fallback.** If the video can't load (offline, or the file is missing), the frames slideshow is shown instead. If there are no frames, the demo's `"text"` is shown. Demos without `"video"` work as before.
  - **Download for AI** lists the course's videos by name, caption and length, without the video data. An AI writing a course file can't make videos, so it leaves `"video"` out and gives `"frames"`; videos are added later.
  - **Offline.** The app doesn't keep an offline copy of lessons or pictures, so it doesn't keep one of videos either.
- **What you need first.** A topic's `"prereq"` (Markdown) is shown once before the student's next lesson in the topic, with **Start the lesson**. It shows again only if the refresher changes (for example after a re-import with new text), so students who started the topic before it had a refresher still see it once. It's also under **Notes and extras → What you need first** on the topic card.
- **Import summary.** After an import, a line lists the new lesson parts that were kept, for example *New lesson parts kept: 1 "What you need first" refresher, 3 difficult ideas taught step by step, 12 questions with option explanations*. If a part you expected is missing from that line, the file didn't contain it under the expected key name.
- **Shared introductions.** `"ctx"` on a past or practice question of any kind (it was already supported on theory questions) is shown in a box above the question in lessons, quizzes and games.
- **Formatting.** All of these fields may use Markdown (line breaks, `- ` bullets, numbered lists, **bold**, headings, tables) and LaTeX. A `|` inside `\( \)` never splits a table cell. One-line plain text in the older fields (`"why"`, `"ex"`, `"sol"`) is shown exactly as before.
- **Import summary.** Problems with the new keys are listed with the other import problems. Examples: a `"why"` list of the wrong length, a `"guess"` that isn't multiple choice or true/false, a `"tryit"` without `"p"` or `"ans"`, or a bad demo frame. The rest of the item is still imported.
- Facts that gain any of these parts count as **updated** for students who have already studied them. Facts without them keep their old fingerprint, so re-importing an old file doesn't mark anything as changed.

## One device per account

Each account can be signed in on only one device at a time. Signing in on a new phone or computer signs the account out everywhere else: the other device shows "Your account was signed in on another device" within about a minute, or as soon as it's opened. Progress is only saved from the device that's currently signed in, so a student's progress can't be overwritten by an old device. Several tabs in the same browser count as one device.

Clearing the browser's data or using a private window counts as a new device, so it takes over the account the same way.


**Progress is never overwritten.** Every answer is saved on the device straight away, and uploaded about a second later. An upload reads the server's copy, combines it with the device's and writes the result back (`public/sync.js`): facts learned, quiz results and topics are joined, keeping the more advanced version of each, and XP, daily XP, study time, lessons done and pace are added up, counting only what the device added since it last synced, so nothing is counted twice. Work done offline is uploaded when the connection comes back or the app is reopened (failed uploads are retried every 30 seconds), and a device that has been replaced by another one uploads its progress before it is signed out. Opening the app also combines the device's copy with the server's.
## 7. Share it with students

Send students the Vercel link. An **Install Stride** card on the home screen helps them add it: on Android it opens the install prompt in one tap, and on iPhone it shows the steps. It disappears once installed, and "Not now" hides it for a week. To do it by hand:
- **Android (Chrome):** menu (three dots) → **Add to Home screen** or **Install app**.
- **iPhone (Safari):** Share button → **Add to Home Screen**. On iPhone, reminders only work when Stride is opened from the home screen icon (iOS 16.4 or newer).

When students first sign in, they pick a nickname, answer a few questions (section 8b; SS students are put in their class's category), then their **category**, then **register** the courses they're taking (as many as they need). Only registered courses appear in their lessons, timetable, targets and reminders. They can change their category or register and drop courses any time from the home screen. SS students also see the UTME, O' Level and UTME & O' Level courses below their class's (the exam they said they're preparing for first) and can register those too; their leaderboard stays their class's.

Next, in **My study plan**, they either tap **Create my timetable for me** (pick study days and a time, and the app spreads their courses across those days, giving busier courses more days) or set the timetable up themselves. Then they tap **Turn on reminders**.

**Leaderboards are per category:** students only see and compete with others in the same category, weekly and all-time.

## 8. Turn on phone reminders

Students get up to 5 reminders a day while today's target isn't done, each more urgent than the last, in their own time zone:
- **Morning**, 8 am: today's target.
- **Afternoon**, 1 pm: how much is done and what's left.
- **Evening**, 6 pm: the percentage done, more serious.
- **Night**, 9 pm, and a **last call** at 11 pm that stays on screen until tapped.

Each reminder also counts down to the student's nearest exam ("23 days to your Chemistry exam", then "…exam is tomorrow" and "…exam is today. Good luck!"). The same count shows on each course card on the home screen and on the course page, in red in the last two weeks.

If a student set a study time, the reminder for that part of the day comes at their study time instead (morning is before noon, afternoon before 5 pm, evening before 8 pm), and the later ones move back if needed to keep at least 45 minutes apart. Nothing more is sent once the target is met, or on days they don't study.

**Quote of the day in the morning:** the day's first reminder also carries the quote of the day (the same one the home screen shows). On a day with no reminder (not a study day, or the target is already met), the quote comes on its own, once, between 8 am and noon.

1. In the app, open **Admin → Reminder setup → Generate reminder keys**. Copy the three values it shows (they're created on your phone and not saved anywhere).
2. In Vercel, **Settings → Environment Variables**, add:

| Name | Value |
|---|---|
| `VAPID_PUBLIC_KEY` | from the app |
| `VAPID_PRIVATE_KEY` | from the app (keep private) |
| `CRON_SECRET` | from the app (keep private) |
| `VAPID_SUBJECT` | `mailto:` followed by your email, e.g. `mailto:you@example.com` |

3. Redeploy: **Deployments → … next to the latest → Redeploy**.
4. Open `supabase/reminders.sql`, replace `YOUR-APP.vercel.app` with your address and `YOUR_CRON_SECRET` with your `CRON_SECRET`, then run it in Supabase's **SQL Editor**. This checks every 15 minutes who needs a reminder.

**Check it works:**
1. On your phone, signed in as an admin, open **My study plan and reminders**, turn reminders on, then tap **Send a test reminder** (only admins see this button). A test notification, with the quote of the day, arrives within a minute, and the app lists every device with reminders on for your account: sent, or what went wrong on it (for example keys that aren't a pair, `VAPID_SUBJECT` written wrongly, or a device that subscribed with old keys). It also says when today's first reminder is due, or why none will come today.
2. To check that Supabase runs the reminder check every 15 minutes, run this in the SQL Editor (`cron.job_run_details` alone isn't enough: it says "succeeded" as soon as the request is queued, even if Vercel refused it):

```sql
select created, status_code, content::text from net._http_response order by created desc limit 5;
```

`200` with `{"sent":…,"due":…,"devices":…,"failed":{}}` means it's working; `due` is how many students were due a reminder then. `401`: the `YOUR_CRON_SECRET` in `supabase/reminders.sql` doesn't match `CRON_SECRET` in Vercel (run the file again with the right one). `404` or no rows: the address in the file is wrong, or the file wasn't run. `500` with `problems`: a setup problem, described. If `failed` shows `old keys`, those devices subscribed before the keys were last changed; they renew themselves the next time Stride is opened on them.

**Good to know about reminders:**
- Reminders come only on days a student's study plan gives them a target (they need courses registered and an exam date or target set). Without one, only the morning quote is sent.
- **iPhone and iPad** (iOS 16.4 or later) only get them from Stride added to the Home Screen and opened from there.
- **Laptops** get them only while the browser is running (Chrome can keep running in the background), and only if the computer's notification settings allow the browser and Do Not Disturb or Focus is off.
- **Icon badge:** the Stride icon shows how many sessions are left in today's target, updated when the app is open and with each reminder, and cleared once the target is done. It appears on iPhone and iPad (Home Screen app, notifications allowed) and on computers where Stride is installed. Android shows only a dot while a reminder is unread.
- **Shortcuts:** long-pressing the Stride icon (or right-clicking it on a computer) offers **Continue studying**, **Review** and **Today's plan**. They appear on Android and computers once Stride is installed; iPhones don't show web app shortcuts.
- If you generate new reminder keys, every device has to subscribe again. Stride does this by itself the next time it's opened on each device.

---

## 8b. How students study: goals, levels, lesson styles and exam dates

New students answer a few questions after picking a nickname, **one question per page**, with a progress bar and a back button (existing students who haven't answered see them once, the next time they open the app). They can skip them, and change their answers any time in **My study plan → How I study**.

1. **Which educational institution are you in?** **Secondary** or **Tertiary** (university, polytechnic or college of education).
2. **What class are you in?** Secondary: SS 1, SS 2, SS 3 or **None** (finished secondary school). Tertiary (**What level are you in?**): 100, 200 or 300 Level for now.
3. Tertiary: **What faculty are you in?** Engineering, Physical and Earth Sciences, Life Sciences, Health Professions, Medical Sciences, Clinical Sciences, or Computing and Informatics.
4. **What are you studying for?**
   - SS students: **School exams**, **Just for fun** or **None**. None means only UTME or O' Level, and takes them straight to *Are you preparing for UTME or O' Level?*
   - Finished secondary school (None on the class page): this page is skipped; they go straight to *Are you preparing for UTME or O' Level?*
   - Tertiary: **School exams** (this semester's topics) or **Just for fun**. Tertiary students see "semester" wherever secondary students see "term".
5. **Which term are you in?** 1st, 2nd or 3rd term (SS students studying for school). Their courses' topics for that term are picked for them from the terms set in Admin.

   **Home page numbers.** The **Study time** card shows minutes studied today and this week, **Sessions today** (with how many today's plan has) and **Sessions this week**. **Your progress** shows **Sessions done** (all time), best streak, target days and topics mastered. Best day, best week, the XP level and **Your pace** (answer speed for easy, medium and hard questions) are on **My stats**. **Today's target** is in the blue top card: it shows the % done and the sessions left, and **Today's plan ›** under Continue opens each course's sessions for today (tap a course to open it). In the evening (from 6 pm) and late (from 11 pm), a short nudge appears above the link while the target isn't done. The **My study plan and reminders** button sits under Your courses, next to **Register or drop courses**. A session counts when a student finishes a session's worth of a course's content; the first count includes the sessions they had already done.

   **Compact home sections.** The **Play** games are one row of small tiles that scrolls sideways (all five fit in one row on a laptop). **Your progress** is one row of 4. The review card is one line ("24 items due for review" and Review). **Updated lessons** is one line ("Updated lessons · 4 levels changed"); tapping it shows the levels to study.

   **Back to where you started.** Finishing or quitting a lesson, review, Question mix round or game takes the student back to the page they started it from: the home page, the course page or the Play page (for example the Question mix page, so they can pick another round). A next lesson started from a results page keeps the original page.

   **Daily quests and the on-fire meter (Extra game features).** Students with **Extra game features** on (My study plan → How I study; on by default unless they study only for an exam) get:
   - **Daily quests**, a card on the home page with 3 small goals a day picked from: finish 1 to 3 study sessions, get 10 to 20 answers right in lessons, get 3 to 7 right in a row, play a game in the Play section, earn 40 to 80 XP. Each quest done gives +15 XP, and all 3 give +20 XP more. They're the same all day and change every day.
   - **The on-fire meter**, a flame bar in the lesson header that fills with right answers in a row. At 3, 5 and 10 in a row it pops up "On fire!", "Blazing!" and "Unstoppable!". A wrong answer puts it out. With the setting off, the header shows the plain "3× combo" count as before.

   **Just for fun: questions as games.** In a course studied just for fun, a lesson's questions (and its reviews) come in game modes, in turn so the same one doesn't come twice in a row: **True or false** (is this the right answer?), **Tap the missing word**, **Put the steps in order** (worked examples), **Flashcards** (reviews), **Formula match** (when the level has formulas) and some ordinary questions. Every lesson ends with **Match the pairs**: 4 of its questions to match with their answers. True or false uses multiple-choice questions whose answer is an ordinary option: options like "All of the above", "None of the above", "Both" or "Neither" are never shown as the statement, but a question that has one as a wrong option can still be used. Match the pairs needs short questions (under 90 characters, with answers under 60); the AI prompt asks for at least 4 in each level. Exam and school courses keep ordinary questions, with an occasional game mode as before. Right answers earn XP and move facts on in reviews the same way.

   **Exam time, 1 to 2 weeks early.** In My study plan → Your daily targets, each course has **Exam time**: the admin's or school date, or **Set my own exam time**. Students are advised to set it 1 to 2 weeks before the real exam so they finish with time to practise, and **1 week before** / **2 weeks before** buttons set it for them. The school-date and exam-date onboarding pages point them there.

   **Topics are always ticked for them.** When a student registers a course for school, its topics are already ticked: this term's topics for SS courses split by term, otherwise all of them (tertiary students always get all of them). They can untick any they're not doing, but must keep at least 1. Changing to a new term puts each course back to that term's topics.
6. **When is your school exam?** (school) The student picks the date, or types how many weeks they have left (for example 11), since term dates differ from school to school.
7. SS students studying for school or fun: **Are you also preparing for UTME or O' Level?** No, UTME, O' Level, or UTME and O' Level. Those who picked None: **Are you preparing for UTME or O' Level?** (UTME, O' Level, or UTME and O' Level).

   SS students who picked None go into their exam's category (for example `UTME & O' Level`), not their class's.

   On the courses page, only one registered course shows its options at a time: the last one ticked. The others fold to one line ("For School · 2nd term: 2 of 5 topics · Edit"); tapping it opens that course's options and folds the rest. On the courses page, secondary students only see the exam courses for what they picked. Students preparing for both see only the `UTME & O' Level` courses (one set that covers both, so they don't study a subject twice), as long as that category has courses. Tertiary students don't see the SS, UTME or O' Level categories, and secondary students don't see the tertiary ones (such as 100 Level).
8. **Your UTME / O' Level date:** the dates set in Admin are shown. Stride uses them, and the student doesn't type anything.

Students only see the pages that apply to them (an SS 2 student studying for school and also for UTME sees 7; a tertiary student studying for fun sees 4).

What the answers set:
- **School:** daily targets cover the topics of the student's term (from the terms set in Admin) and finish them before their school exam. A course with no terms set covers all its topics. Students outside SS tick the topics they're doing this term for each course. Those topics are listed first on the course page (every topic still opens). Once the date passes, home asks them to set the next date. When a new term starts, they change their term in **My courses** (or How I study) and set the new exam date.
- **UTME / O' Level:** courses in the UTME, O' Level and UTME & O' Level categories always finish before that exam's date (with both, whichever comes first). With **Only UTME or O' Level**, the student's other courses follow it too.
- **Just for fun:** no deadline and no daily targets (they can still set their own date).
- **Game extras:** off for students studying only for an exam and on for everyone else (it can be changed in How I study).

**Category picked for them.** After the questions, tertiary students are put in their level's category (`100 Level`; also `100L`), and see that level's courses for their faculty (see *Faculties* below). SS students are put in their class's category (`SS 1`, `SS1`, `SSS 1` …) if you have one. If not, a student studying only for UTME or O' Level goes into that exam's category (`UTME`, `O' Level` / `WAEC` / `NECO`, `UTME & O' Level`), otherwise a general `Senior Secondary` one if you have it. Capital letters, spaces and "&" versus "and" don't matter.

A tertiary or SS student is put in their level or class even before it has any courses, so they're ready when you add them. As soon as a tertiary student has picked both their level and faculty (whichever they pick second), onboarding tells them right there if there are no courses for that pair yet, and they can pick again or carry on. The courses page also tells them: "There are no courses for 300 Level Life Sciences yet. New courses are being added, so check back soon." Students who finished secondary school go into the category of the exam they chose. If no category matches, they pick one themselves on the next screen.

**Faculties (admin).** University courses (any category that isn't SS or an exam) have **Faculties** boxes in Admin. Tick the faculties a course is for; tick none for a course every faculty takes (such as Use of English). A 100 Level Engineering student sees the 100 Level courses ticked for Engineering and those with no faculty ticked. Leaderboards stay per level. Faculties need the `facs` column, so run `supabase/schema.sql` again (it's safe to re-run); until then, saving a course with faculties ticked asks you to. Admin → Students shows each student's faculty (and SS term) once the file has been run.

**Then courses, then level.** The student registers their courses. For each course, a page then asks **"How do you feel about [course]?"**:
- **New to it** → Beginner
- **Getting there** → Intermediate
- **Confident** → Expert

They can change it any time in **My courses**, along with **Studying it for** (so one course can be for UTME and another for fun) and, for SS students, their term.

**What the level changes.**
- **Skipping what they know:**
  - **Intermediate:** before their first lesson in a topic, they're asked **Do you already understand [topic]?**
    - **Teach me this topic** starts the lessons.
    - **I know it, skip it** gives a short quick check: 2 questions from each level, one per fact (6 for a 3-level topic). At least 80% right (5 of 6) skips the whole topic. Its facts count as learned and still come up in reviews, and the student can still go over it with Past lessons or the topic quiz.
    - Fewer right shows **Learn this topic** (starts the lessons) and **Not now**.
    - Either way they're asked only once per topic.
  - **Expert:** offered a quick check when starting a topic they haven't studied (3 questions per level). Every question in a level right skips that level, up to levels 1 and 2.
  - **Beginner:** no check; every topic starts from the basics.
- **Lesson style** (secondary students; others choose **Lessons that match my level** in How I study, and otherwise keep full lessons):
  - **Beginner and Intermediate:** the full, simplified lessons. Every part of a difficult idea is on its own screen (Situation, Guess, Demo, Reveal, Name it, Try it). Demos are open, and worked examples are revealed one step at a time, with **How to recognise this method** and **Quick check**.
  - **Expert:** the original lesson format, from before the simplified lessons.
    - Each fact is one screen with the fact, its picture, **Why** and **Example**, then its questions.
    - Worked examples are numbered steps revealed one at a time, then the answer, **Why this is correct** and common mistakes. A step written as working + note shows as one line ("working — note").
    - The parts added for beginners (situation, guess, demo, reveal, symbols, where the comparison stops, a fact's common mistakes, try it, recognise, check) aren't shown.
  - All three styles use the same course file and count the same items per session. The check questions, practice questions, XP and reviews are the same.

A date the student picks under **Exam time** in their study plan still overrides all of this.

**UTME and O' Level dates (admin):** set them in **Admin → UTME and O' Level dates** (the O' Level date is the WAEC or NECO date). They need the `exams` table, so run `supabase/schema.sql` again first (it's safe to re-run). Until a date is set, UTME and O' Level courses follow each course's own finish-by date.

---

## 9. Games, leagues and badges

**XP** (set at the top of the state section of `public/index.html`: `XP_OK`, `XP_COMBO`, `XP_RETRY`, `XP_DONE`, `XP_PERFECT`, `XP_QUIZ_PASS`, `XP_GOAL`):
- **Right answers:** 4 XP each; 6 XP on a roll (from the 3rd right answer in a row); 2 XP for getting it right on a second try.
- **Lessons:** +10 XP for finishing a lesson (one with new facts), and +10 XP more for a perfect one (nothing wrong, nothing over time). Redoing a finished lesson earns neither.
- **Topic quiz:** +30 XP the first time it's passed.
- **Daily goal:** 60 XP (shown on home for students without a timetable).
- Right answers in the daily challenge and friend challenges earn the same 4 XP. The speed round has its own small daily allowance.

Run `supabase/fun.sql` once in Supabase's **SQL Editor** (after `schema.sql`; it is safe to run again). It adds weekly leagues, friend challenges and daily-challenge rankings. Until it's run, the rest of the app works as before: the leaderboard shows everyone in the category, challenge a friend and the daily rankings say "…aren't set up yet. Ask your admin to run supabase/fun.sql." The daily challenge itself and the speed round still work.

- **Celebrations:** confetti after a lesson or a passed quiz, sounds, and a short vibration on each answer (a double buzz when wrong) on phones that support it. Students switch sounds and vibration on or off at the bottom of **My stats**. Confetti is skipped when the phone asks for reduced motion.
- **Streak freezes:** finishing a lesson earns a freeze once a week, up to 2 held. If a student misses a day (or two), freezes cover it automatically the next time they open the app and the streak continues. If there aren't enough freezes to cover every missed day, the streak resets and the freezes are kept.
- **Badges:** 30 to collect (streaks of 3, 7 and 30 days, 100/500/1,000 correct answers, mastered topics, a perfect lesson, 50 past questions, a night-owl and an early-bird lesson, a full week of study, a 20-answer speed round, 5 daily challenges, a defeated boss, a won friend challenge, a match-up with no mistakes and a league promotion). Ten harder ones are for students who keep going: 100 study sessions, the daily target met on 30 days, 20 mastered topics, 5,000 correct answers, 500 past questions right, a 100-day streak, 100 hours of study, 4 hours in one day, 35 in a speed round, and the mistake boss beaten in 10 different weeks. Students who already qualify get them the next time they finish a lesson. New ones are announced on the results screen; all are shown in **My stats**.
- **Weekly leagues:** Bronze, Silver, Gold, Sapphire and Diamond. Each Monday at 00:10 UTC, students are put into groups of up to 20 in their category and league. In each group the top fifth (1 to 5 students) who earned XP move up, and the bottom fifth (up to 5) and anyone who earned nothing move down. The **This week** leaderboard shows the student's group with the promotion and demotion zones, and the home screen tells them when they've moved.
- **Play (home screen):**
  - **Daily challenge:** the same 5 questions for everyone in a course today, from its lessons and past questions. One try a day, ranked by score then time, +4 XP per right answer.
  - **Speed round:** as many questions as possible in 60 seconds from topics the student has studied. +1 XP per right answer, up to 10 XP a day; the best score is kept.
  - **Mistake boss:** once a student has got 5 or more questions wrong this week, they can fight a "boss" made of those questions (up to 12). While fighting, a purple health bar above each question shows the boss's hit points (for example "6/7"); each right answer takes one off and the bar shakes. Beating it clears the week's mistakes and earns the Boss slayer badge.
  - **Question mix:** pick one of four:
    - **Put the steps in order**, **Tap the missing word** or **Flashcards** (see "Other ways to answer" below): a round of up to 8 questions on facts the student has learned, scored like a review.
    - **Match up:** boards of 5 pairs to connect: formulas and their names (from the formula lists of levels the student has studied) mixed with short questions and their answers from learned facts (such as "Unit of force" → "Newton (N)"; answers like "All of the above" are skipped). Formulas show as proper maths. Tap one side, then the other: a right pair stays connected with its own colour and number, and a wrong pair shakes and counts as a mistake. A full game is 3 boards (15 pairs) against the clock, and the fastest full game is kept as the best time. +1 XP per pair, up to 10 XP a day; a game with no mistakes earns the Perfect match badge. A student who has learned fewer facts gets a shorter game, with no best time.

    A type with nothing to play yet is greyed out.
  - **Challenge a friend**, two ways:
    - **⚡ Live together** (the default), for up to 5 players: pick a studied topic to host a game and get a 6-character code. Up to 4 friends type the code under **Got a code from a friend?** or open the link you send. A sixth player is told the game is full. Everyone in the room, host and guests, sees who has joined (host first, then each friend with "Joining…" or "Ready") and a count such as "3 of 5 players". When someone new arrives, the others get a "Cy joined!" pop-up and the new row lights up briefly; when someone leaves, the others are told. In the room, the host chooses **How to play**: **⚡ Together** (the default; everyone answers each question at the same time, as described below) or **🏁 Race**. In a race, everyone gets the same questions but goes at their own speed. A progress board under each question shows how far each player has got and how many they have right. When someone finishes, the others get a pop-up such as "🏁 Bob finished first!". The first to finish sees "🏁 You finished first!" with their score, and later finishers see "You finished 2nd". Players who finish then watch the others still racing. Once everyone has finished, or left, everyone gets the results: most right answers wins (ties go to the faster total time), and each player's finishing place is shown. The host also chooses how many questions: 5, 10 (the default), 15, 20, 30 or 40. A topic with fewer questions offers only what it has, shown as "All N", and changing the number asks everyone to get ready again. When everyone shows "Ready", the host taps **Start**. After a 5-second countdown (5, 4, 3, 2, 1) on every phone, the host's included, everyone gets the same questions at the same time and sees as others answer ("⚡ Bob has answered!", "Waiting for Eve…"). A question ends when everyone has answered or its time runs out. Everyone then sees who got it right and the running scores, best first. At the end there's a full ranking ("You came 2nd of 4"): most right answers wins, and on a tie the faster total time wins. The host can start a **Rematch** with whoever is still there. If a player leaves, the game goes on for the others and the leaver keeps +2 XP per right answer so far. If the host leaves, the game ends for everyone. Each right answer gives +2 XP, and the winner gets the Challenge champion badge. Live games use Supabase Realtime, which is on by default in every Supabase project, and save nothing in the database, so they need no SQL.
    - **Send a link:** answer 10 questions, then send the link. The friend plays later, and both see who won (score, then time). This needs `supabase/fun.sql`.
- **Other ways to answer:** besides choosing an answer, questions can come in four other types. Each is built from what courses already contain, so nothing new needs uploading:
  - **Put the steps in order:** a worked example's steps, shuffled. The student taps them into numbered slots (tapping a placed step sends it back), then Check. Used for worked examples with 3 to 7 steps.
  - **Tap the missing word:** a fact with a word blanked out, plus the options of one of its multiple-choice questions. Used when that question's answer (up to 3 words) appears word for word in the fact text, outside any maths.
  - **Flashcard:** a question on a card. The student taps it to see the answer, then swipes right or taps **I knew it**, or swipes left or taps **Still learning** (which counts as wrong). There's no time limit.
  - **Formula match** (in lessons; in Play it's part of Match up): up to 4 of a level's formulas (from its "formulas" list) and their names. Tap one, then its partner. It counts as right with at most one wrong try.

  In lessons, about 2 in 5 of the mixed-in questions (reviews and second questions on a fact, never the first check right after a new fact, and never in a boss fight) use a type the question suits. A lesson whose levels have 3 or more named formulas may also add one formula match. Each one counts as a normal answer: 4 XP (6 from the third right in a row), within the time limit, and it updates review timing. A wrong one comes back before the lesson ends as an ordinary question, except a formula match, which comes back as a new formula match. Going back shows a "Looking back" summary, and Continue keeps the type and the progress so far.
- **Quote of the day:** a motivational quote and the person who said it, on the home screen under the streak card. Everyone sees the same quote on a given day, and all 147 are shown before any repeats. Tap the card to share the quote as a picture (like the weekly recap). Admins can also share it as text or copy it. The list (`public/quotes.js`, also used by the morning reminder) only has quotes whose wording and speaker are well documented, because many popular study quotes are credited to the wrong person. Check the source of any you add.
- **Course map:** on a course page, **Map** shows the topics as a path of stepping stones (done, in progress, next, locked); tap a stone to open that topic. The path zig-zags less on narrow phones so no stone or topic name is cut off at the edge. **List** (the default) shows the usual topic cards. The choice is remembered on the device.
- **My stats:** level ring, league, streak, freezes and badges at the top, then this week's numbers, the **last 7 days** chart, an 18-week activity map, totals, personal bests and Your pace. The last 7 days chart shows the total for the 7 days (with the change on the 7 days before), a Minutes / XP switch, and a dashed line for the daily average (the total divided by 7, today included). Days above the average are brighter, and today's bar is highlighted. On the **activity map** each box is one day (a column per week, Monday at the top), coloured by minutes studied: under 10, 10 to 25, 25 to 45, and 45 or more; in dark mode more study is brighter. **Share my week** makes an image of the week's study (time, questions right, XP, streak, league) to post or send; on a laptop it downloads.

## Good to know

- **Who can change what:** the database rules in `schema.sql` only let admins change subjects, materials and lessons. Students can only change their own nickname and progress. No student can make themselves admin.
- **XP isn't tamper-proof:** progress is calculated in the student's browser, so a technical student could edit their own XP. To prevent that, scoring would need to move to the server; ask if you want it.
- **AI costs:** each prepared lesson level is one Claude request. Students only trigger requests for levels you haven't prepared and for "Learn anything" topics, capped by `STUDENT_DAILY_AI_LIMIT`.
- **Scanned PDFs** have no text to read. Upload photos of the pages instead.
- **Maths and chemistry display:** lessons show real fractions, powers, roots and chemical equations. Text written in LaTeX is rendered: inline maths between `\(` and `\)` or `$` and `$`, display maths between `$$` and `$$`, and chemistry with `\ce{}`. For example `\(\dfrac{22}{44} = 0.5\)`, `\(6.02 \times 10^{23}\)`, `\(\ce{2H2 + O2 -> 2H2O}\)`. Claude writes new lessons this way automatically.
- **JSON uploads:** JSON files are accepted for syllabuses and materials. The app reads every text value in the file, using the keys as headings, so any layout works. Maths written in LaTeX inside the file is kept and displays properly in lessons. Remember that in JSON each backslash is written twice: `"\\dfrac{1}{2}"`.
- **Streaks and targets:** a day counts toward the streak when the student finishes at least one lesson. Days when the full target is met are counted separately as **target days**, and the flame gets a gold outline.
- **Sessions are measured in content, not time.** Each unit's content (every fact and worked example across its 3 levels) is split evenly across its sessions. A session is complete when its share has been answered correctly, however long that takes; a fast student finishes sooner, a slower one takes longer. Levels not yet written are counted at the average size of the unit's written levels, so a session's size can shift slightly as later levels are written.
- **End-of-topic quiz:** when a student has completed every session of a topic, they're offered a 15-question quiz from all 3 levels of the topic, plus up to 5 past questions matched to it. Each question gets 30 seconds if easy, 45 if medium and 1 minute if hard, and unused time carries over to the next question. There's no going back: once a student moves on, answered or skipped, the question is locked, and when the time runs out it moves on by itself. 70% or more marks the topic **Mastered** (+30 XP the first time). Below that, the student sees what they missed with explanations, the missed facts go into their review, and they can retake it. Answers are only shown at the end. Pressing × asks for a second tap and then ends the quiz, with unanswered questions counted as wrong. The pass mark and question count are `QUIZ_PASS` and `QUIZ_N` near the quiz code in `public/index.html`.
- **How targets work:** sessions left in each subject ÷ study days left in the student's timetable before the exam date. Getting ahead lowers future targets; missing a day raises them.
- **Question time limits:** in lessons and quizzes, easy questions get 30 seconds, medium 45 seconds and hard 1 minute (`TLIM` in `public/index.html`). In lessons, a correct answer after the limit still counts but earns no XP; 30 seconds after the limit the student is offered the solution. Theory questions aren't timed.
- **Study time** is still measured while a student is in a lesson, for pace feedback. Time on one screen counts for at most 3 minutes, so leaving the app open doesn't inflate it.
- **Large files and whole books:** there's no page or size limit beyond 2,000 pages per PDF. Files are stored in searchable parts of about a page each, and when a lesson is written the database finds the passages that best match the topic. Words match by their stem ("distil" finds "distillation"), rarer words count for more, and the topic name counts double. Only those passages are sent to Claude, labelled with their file and page. Up to 500 figures are kept per file. Files uploaded before this update still work and are searched the old way.
- **Long syllabuses** are read in sections of about 30,000 characters, then merged into one ordered list of topics, so nothing at the end is lost.
- **Updating from an earlier version:** run `supabase/schema.sql` again. It's safe to re-run and adds the new columns and tables. This version needs it (for the one-device rule), so run it **before** deploying the new files or sign-in will fail with "Could not load your account". Flagging also needs it (it adds the `flags` table); until it's run, students who try to flag see "Flagging isn't set up yet".
- **Screen sizes:** the app adapts to phones, tablets and laptops. On a laptop the home screen splits into two columns and course and topic cards sit side by side; lessons stay a comfortable reading width in the middle of the screen.

## Files

```
public/index.html     the app
public/quiz-pool.js   which questions go into a topic quiz attempt (tested on its own)
public/sync.js        combines two copies of a student's progress (tested on its own)
public/quotes.js      the quote of the day list, and which quote each day shows (app and reminders; tested)
public/manifest.json  lets phones install it to the home screen
api/ai.js             server: calls Claude with your key, enforces student limits
api/admin.js          server: checks the admin passcode
api/config.js         server: gives the app the public Supabase settings
api/remind.js         server: sends the escalating daily reminders (the first one with the quote of the day)
public/sw.js          shows reminders on the phone
public/pdfjs/         PDF reader (bundled, Mozilla pdf.js)
public/katex/         maths display (bundled, KaTeX)
supabase/fun.sql      weekly leagues, friend challenges and daily rankings
supabase/reminders.sql  schedules the reminder check every 15 minutes
supabase/schema.sql   database tables and security rules
tests/                checks run with `npm test`
```

## Tests

There is no build step: Vercel serves `public/` as it is. `npm test` (Node 18 or later, no install needed) checks that the app's script parses and tests the topic quiz's question picking in `public/quiz-pool.js`.
