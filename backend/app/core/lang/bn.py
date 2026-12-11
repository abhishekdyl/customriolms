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
}
