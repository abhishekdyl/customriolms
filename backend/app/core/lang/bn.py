"""Bengali base translation — see app/core/lang/__init__.py's docstring.
Keys match app/core/ui_strings.py's UI_STRINGS exactly; every key here
also exists in en.py. An org's own Language Customisation override
(Org.ui_string_overrides) always wins over this file for any key it
sets, same precedence Moodle itself uses for local customisation over
a language pack."""

STRINGS: dict[str, str] = {
    # Navigation
    "nav.dashboard": "ড্যাশবোর্ড",
    "nav.my_team": "আমার টিম",
    "nav.teams": "টিমস",
    "nav.courses": "কোর্স",
    "nav.question_banks": "প্রশ্ন ব্যাংক",
    "nav.users": "ব্যবহারকারী ও অ্যাক্সেস",
    "nav.recognition": "স্বীকৃতি",
    "nav.reports": "রিপোর্ট",
    "nav.notifications": "বিজ্ঞপ্তি",
    "nav.live_classes": "লাইভ ক্লাস",
    "nav.audit_log": "অডিট লগ",
    "nav.roles": "ভূমিকা",
    "nav.billing": "বিলিং",
    "nav.support": "সহায়তা",
    "nav.landing_page": "ল্যান্ডিং পেজ",
    "nav.org_settings": "প্রতিষ্ঠানের সেটিংস",
    # Learner navigation
    "learner_nav.home": "হোম",
    "learner_nav.my_courses": "আমার কোর্স",
    "learner_nav.calendar": "ক্যালেন্ডার",
    "learner_nav.progress": "অগ্রগতি",
    "learner_nav.payments": "পেমেন্ট",
    "learner_nav.profile": "প্রোফাইল",
    # Page headings
    "page.org_dashboard": "প্রতিষ্ঠান ড্যাশবোর্ড",
    "page.reports_analytics": "রিপোর্ট ও অ্যানালিটিক্স",
    # Page descriptions
    "page.reports_description": (
        "প্রতিষ্ঠান আসলে কেমন করছে — সম্পূর্ণতা, গ্রেড এবং সার্টিফিকেট, কোর্স ও কুইজ ডেটা থেকে লাইভ গণনা করা। একজন টিম লিড "
        "এখানে তার পরিচালিত প্রতিটি টিম দেখতে পান (ডিফল্টভাবে প্রতিষ্ঠানের প্রতিটি টিম)।"
    ),
    "page.audit_log_description": (
        "কে একটি কোর্স পরিবর্তন করেছেন, কোনো প্রচেষ্টার গ্রেড দিয়েছেন, বা কোনো ব্যবহারকারীর ভূমিকা সম্পাদনা করেছেন — এই "
        "প্রতিষ্ঠানে প্রতিটি প্রশাসন-সংক্রান্ত পরিবর্তন, সর্বশেষেরটি প্রথমে। এটি স্বয়ংক্রিয়ভাবে লেখা হয়; এখানে কিছুই সম্পাদনা "
        "বা মুছে ফেলা যায় না।"
    ),
    "page.question_banks_description": (
        "কুইজ প্রশ্নের পুনঃব্যবহারযোগ্য সংগ্রহ — একবার তৈরি করুন, যেকোনো কোর্সের যেকোনো কুইজ মডিউলে আমদানি করুন।"
    ),
    "page.billing_description": (
        "Riosmart-কে আপনার প্রতিষ্ঠানের সাবস্ক্রিপশন পেমেন্ট — প্রতিটি চেকআউট প্রচেষ্টা, সর্বশেষেরটি প্রথমে। পেমেন্ট নিশ্চিত "
        "হওয়ার সাথে সাথে একটি GST ইনভয়েস স্বয়ংক্রিয়ভাবে ইমেইল করা হয়, এবং আপনি এখান থেকে যেকোনো সময় এগুলো আবার ডাউনলোড "
        "করতে পারেন।"
    ),
    "page.roles_description": (
        "ঠিক যে ক্ষমতাগুলো প্রয়োজন তা দিয়ে কাস্টম ভূমিকা তৈরি করুন। সুপার অ্যাডমিন এবং অর্গ অ্যাডমিনের সবসময় প্রতিটি ক্ষমতা "
        "থাকে এবং তা পরিবর্তন করা যায় না; টিম লিড এবং লার্নারের নিজস্ব ক্ষমতা নিচে কাস্টমাইজ করা যেতে পারে।"
    ),
    # Course view (learner)
    "learn.tab_modules": "মডিউল",
    "learn.tab_quiz": "কুইজ",
    "learn.submit_quiz_button": "কুইজ জমা দিন",
    "learn.mark_complete_button": "সম্পূর্ণ হিসেবে চিহ্নিত করুন",
    # Course management (org admin)
    "course.stat_modules": "মডিউল",
    "course.stat_enrolled_learners": "নথিভুক্ত লার্নার",
    "course.stat_avg_progress": "গড় অগ্রগতি",
    "course.settings_section_details": "কোর্সের বিবরণ",
    "course.settings_section_cover_image": "কভার ছবি",
    "course.settings_section_dates": "খোলা / বন্ধের তারিখ",
    "course.completion_rules_heading": "কোর্স সম্পূর্ণকরণ নিয়ম",
    "course.groups_heading": "গ্রুপ / কোহোর্ট",
    "course.enrolment_methods_heading": "ভর্তির পদ্ধতি",
    "course.gradebook_heading": "গ্রেডবুক",
    "course.module_completion_heading": "মডিউল সম্পূর্ণকরণ",
    "course.quiz_grading_heading": "কুইজ ও ভিডিও-প্রশ্ন গ্রেডিং",
    "course.change_log_heading": "পরিবর্তনের লগ",
    "course.completes_when_heading": "কোর্স তখন সম্পূর্ণ হয় যখন…",
    "course.final_step_certificate_heading": "শেষ ধাপ — সার্টিফিকেট (ঐচ্ছিক)",
    "course.copy_move_heading": "এই কোর্সটি কপি / স্থানান্তর করুন",
    "course.add_module_button": "মডিউল যোগ করুন",
    "course.tab_course": "কোর্স",
    "course.tab_settings": "সেটিংস",
    "course.tab_participants": "অংশগ্রহণকারী",
    "course.tab_grades": "গ্রেড",
    "course.tab_announcements": "ঘোষণা",
    "course.tab_reviews": "রিভিউ",
    "course.tab_activity": "কার্যক্রম",
    "course.tab_more": "আরও",
    "course_preview.tab_summary": "AI সারাংশ",
    # Notifications tabs
    "notifications.tab_smtp": "ইমেইল ডেলিভারি",
    "notifications.tab_templates": "টেমপ্লেট",
    "notifications.tab_rules": "রিমাইন্ডার নিয়ম",
    "notifications.tab_log": "প্রেরিত মেইলের লগ",
    "notifications.tab_whatsapp": "WhatsApp",
    "notifications.tab_whatsapp_log": "WhatsApp লগ",
    # Recognition tabs
    "recognition.tab_skills": "দক্ষতা",
    "recognition.tab_badges": "ব্যাজ",
    "recognition.tab_certificates": "সার্টিফিকেট",
    "recognition.tab_leaderboard": "লিডারবোর্ড",
    "recognition.tab_gaps": "ঘাটতি বিশ্লেষণ",
    # Org Settings
    "settings.billing_details": "বিলিং বিবরণ",
    "settings.razorpay_gateway": "পেমেন্ট গেটওয়ে (Razorpay)",
    "settings.language_customisation": "ভাষা কাস্টমাইজেশন",
    "settings.live_classes_heading": "লাইভ ক্লাস (BigBlueButton / Zoom)",
    "settings.bigbluebutton_heading": "BigBlueButton",
    "settings.zoom_heading": "Zoom (সার্ভার-টু-সার্ভার OAuth অ্যাপ)",
    "settings.danger_zone": "বিপজ্জনক অঞ্চল",
    # Users & Access
    "users.create_user_heading": "ব্যবহারকারী তৈরি করুন",
    "users.qr_scan_heading": "যোগ দিতে স্ক্যান করুন",
    "users.all_users_label": "সকল ব্যবহারকারী",
    "users.active_label": "সক্রিয়",

    # Common (learner)
    "common.load_error": "আপনার কোর্সগুলো লোড করা যায়নি। পৃষ্ঠাটি রিফ্রেশ করুন।",
    "common.loading": "লোড হচ্ছে…",
    "common.locked": "লকড",

    # Course status
    "course_status.all": "সব",
    "course_status.in_progress": "চলমান",
    "course_status.completed": "সম্পন্ন",
    "course_status.not_started": "শুরু হয়নি",
    "course_status.modules_suffix": "{count}টি মডিউল",

    # Learner Home
    "learner_home.greeting_morning": "শুভ সকাল",
    "learner_home.greeting_afternoon": "শুভ অপরাহ্ন",
    "learner_home.greeting_evening": "শুভ সন্ধ্যা",
    "learner_home.this_week": "এই সপ্তাহে",
    "learner_home.days_trained": "{of}টির মধ্যে {trained} দিন অনুশীলন করা হয়েছে",
    "learner_home.pick_up": "চালিয়ে যান",
    "learner_home.start": "শুরু করুন",
    "learner_home.resume": "চালিয়ে যান",
    "learner_home.pick_up_where_left_off": "যেখানে রেখেছিলেন সেখান থেকেই চালিয়ে যান",
    "learner_home.start_next_course": "আপনার পরবর্তী কোর্স শুরু করুন",
    "learner_home.assigned_to_you": "আপনাকে বরাদ্দ করা হয়েছে",
    "learner_home.in_progress_suffix": "{count}টি চলমান",
    "learner_home.continue_learning": "শেখা চালিয়ে যান",
    "learner_home.active_suffix": "{count}টি সক্রিয়",
    "learner_home.no_courses_title": "এখনও কোনো কোর্স বরাদ্দ করা হয়নি",
    "learner_home.no_courses_body": "আপনার টিম লিড বা অ্যাডমিন আপনাকে কোনো কোর্স বরাদ্দ করলে, সেটি এখানে দেখা যাবে।",
    "learner_home.ask_ai": "AI-কে জিজ্ঞাসা করুন",

    # Learner My Courses
    "learner_courses.tab_catalog": "সব কোর্স",
    "learner_courses.empty_no_courses": "আপনাকে এখনও কোনো কোর্স বরাদ্দ করা হয়নি",
    "learner_courses.empty_nothing_here": "এখানে এখনও কিছু নেই",

    # Learner Calendar
    "learner_calendar.description": (
        "প্রতিটি বরাদ্দকৃত কোর্স, তার শেষ তারিখ অনুযায়ী — আপনার অ্যাডমিন যদি আপনার নিজস্ব শেষ তারিখ ঠিক করে থাকেন তবে "
        "সেটি, নয়তো কোর্সের নিজস্ব বন্ধের তারিখ।"
    ),
    "learner_calendar.overdue_suffix": "{count}টি মেয়াদোত্তীর্ণ।",
    "learner_calendar.today": "আজ",
    "learner_calendar.weekday_sun": "রবি",
    "learner_calendar.weekday_mon": "সোম",
    "learner_calendar.weekday_tue": "মঙ্গল",
    "learner_calendar.weekday_wed": "বুধ",
    "learner_calendar.weekday_thu": "বৃহ",
    "learner_calendar.weekday_fri": "শুক্র",
    "learner_calendar.weekday_sat": "শনি",
    "learner_calendar.nothing_due": "এই তারিখে কিছুই বাকি নেই।",
    "learner_calendar.no_due_date_set": "কোনো শেষ তারিখ নির্ধারিত নেই",
    "learner_calendar.no_due_date_badge": "কোনো শেষ তারিখ নেই",
    "learner_calendar.due_label": "শেষ তারিখ",
    "learner_calendar.not_set": "নির্ধারিত নয়",
    "learner_calendar.opens_label": "শুরু হয়",
    "learner_calendar.progress_label": "অগ্রগতি",
    "learner_calendar.open_course": "কোর্স খুলুন →",
    "learner_calendar.overdue_by_hours": "{h} ঘণ্টা মেয়াদোত্তীর্ণ",
    "learner_calendar.overdue_by_days": "{n} দিন মেয়াদোত্তীর্ণ",
    "learner_calendar.due_today": "আজ শেষ তারিখ, {h} ঘণ্টা বাকি",
    "learner_calendar.due_tomorrow": "আগামীকাল শেষ তারিখ",
    "learner_calendar.due_in_days": "{n} দিনের মধ্যে শেষ তারিখ",
    "learner_calendar.live_now": "এখন লাইভ",
    "learner_calendar.ended": "সমাপ্ত",
    "learner_calendar.scheduled": "নির্ধারিত",
    "learner_calendar.opening": "খোলা হচ্ছে…",
    "learner_calendar.join": "যোগ দিন",
    "learner_calendar.view_recording": "রেকর্ডিং দেখুন",
    "learner_calendar.join_error": "জয়েন লিঙ্ক পাওয়া যায়নি — সম্ভবত এখনও শুরু হয়নি।",

    # Learner Progress
    "learner_progress.page_title": "অগ্রগতি",
    "learner_progress.tab_my_progress": "আমার অগ্রগতি",
    "learner_progress.tab_leaderboard": "লিডারবোর্ড",
    "learner_progress.day_streak": "দিনের ধারা",
    "learner_progress.org_rank": "সংস্থার র‍্যাঙ্ক",
    "learner_progress.skill_profile": "দক্ষতা প্রোফাইল",
    "learner_progress.weakest_skill_hint": "{label} আপনার সবচেয়ে দুর্বল ক্ষেত্র — এটি উন্নত করে এমন একটি কোর্সের জন্য 'আমার কোর্স' দেখুন।",
    "learner_progress.skill_profile_empty": "আপনার দক্ষতা প্রোফাইল তৈরি করতে কয়েকটি কোর্স সম্পন্ন করুন।",
    "learner_progress.certificates": "সার্টিফিকেট",
    "learner_progress.earned_on": "{date} তারিখে অর্জিত",
    "learner_progress.cert_locked": "একটি সার্টিফিকেট আনলক করতে একটি বরাদ্দকৃত কোর্স সম্পন্ন করুন",
    "learner_progress.badges": "ব্যাজ",
    "learner_progress.no_badges": "আপনার সংস্থার জন্য এখনও কোনো ব্যাজ সেট করা হয়নি।",
    "learner_progress.leaderboard_description": "মোট পয়েন্টের ভিত্তিতে র‍্যাঙ্কিং — আপনার সংস্থার পয়েন্ট নিয়ম অনুযায়ী অর্জিত।",
    "learner_progress.all_teams": "সব টিম",
    "learner_progress.global": "বৈশ্বিক",
    "learner_progress.country": "দেশ",
    "learner_progress.country_not_set": "আপনার দেশ নির্ধারিত নেই",
    "learner_progress.clear_filter": "ফিল্টার সাফ করুন",
    "learner_progress.your_rank": "আপনার র‍্যাঙ্ক:",
    "learner_progress.points_suffix": "পয়েন্ট",
    "learner_progress.progress_colon": "অগ্রগতি:",
    "learner_progress.pts_to": "পয়েন্ট {name} পর্যন্ত",
    "learner_progress.no_one_yet": "লিডারবোর্ডে এখনও কেউ নেই।",

    # Learner Payments
    "learner_payments.page_title": "পেমেন্ট",
    "learner_payments.description": "আপনি যে কোর্সে ভর্তির জন্য অর্থ পরিশোধ করেছেন তার প্রতিটি, ডাউনলোডযোগ্য ইনভয়েসসহ।",
    "learner_payments.load_error": "আপনার পেমেন্টগুলো লোড করা যায়নি।",
    "learner_payments.download_error": "সেই ইনভয়েসটি ডাউনলোড করা যায়নি। একটু পরে আবার চেষ্টা করুন।",
    "learner_payments.empty": "আপনি এখনও কোনো কোর্সে ভর্তির জন্য অর্থ পরিশোধ করেননি।",
    "learner_payments.invoice": "ইনভয়েস",
    "learner_payments.downloading": "ডাউনলোড হচ্ছে…",
    "learner_payments.paid_suffix": "{date} তারিখে পরিশোধিত",
    "payment_status.pending": "অপেক্ষমাণ",
    "payment_status.paid": "পরিশোধিত",
    "payment_status.failed": "ব্যর্থ",
}
