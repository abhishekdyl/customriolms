"""Hindi base translation — see app/core/lang/__init__.py's docstring.
Keys match app/core/ui_strings.py's UI_STRINGS exactly; every key here
also exists in en.py. An org's own Language Customisation override
(Org.ui_string_overrides) always wins over this file for any key it
sets, same precedence Moodle itself uses for local customisation over
a language pack."""

STRINGS: dict[str, str] = {
    # Navigation
    "nav.dashboard": "डैशबोर्ड",
    "nav.my_team": "मेरी टीम",
    "nav.teams": "टीमें",
    "nav.courses": "कोर्स",
    "nav.question_banks": "प्रश्न बैंक",
    "nav.users": "उपयोगकर्ता और एक्सेस",
    "nav.recognition": "मान्यता",
    "nav.reports": "रिपोर्ट",
    "nav.notifications": "सूचनाएं",
    "nav.live_classes": "लाइव क्लासेस",
    "nav.audit_log": "ऑडिट लॉग",
    "nav.roles": "भूमिकाएं",
    "nav.billing": "बिलिंग",
    "nav.support": "सहायता",
    "nav.landing_page": "लैंडिंग पेज",
    "nav.org_settings": "संगठन सेटिंग्स",
    # Learner navigation
    "learner_nav.home": "होम",
    "learner_nav.my_courses": "मेरे कोर्स",
    "learner_nav.calendar": "कैलेंडर",
    "learner_nav.progress": "प्रगति",
    "learner_nav.payments": "भुगतान",
    "learner_nav.profile": "प्रोफ़ाइल",
    # Page headings
    "page.org_dashboard": "संगठन डैशबोर्ड",
    "page.reports_analytics": "रिपोर्ट और विश्लेषण",
    # Page descriptions
    "page.reports_description": (
        "संगठन वास्तव में कैसा प्रदर्शन कर रहा है — पूर्णता, ग्रेड और प्रमाणपत्र, जो कोर्स और क्विज़ डेटा से लाइव गणना किए "
        "जाते हैं। एक टीम लीड यहां अपनी प्रबंधित हर टीम देखता है (डिफ़ॉल्ट रूप से संगठन की हर टीम)।"
    ),
    "page.audit_log_description": (
        "किसने कोर्स बदला, किसी प्रयास को ग्रेड किया, या किसी उपयोगकर्ता की भूमिका संपादित की — इस संगठन में हर "
        "एडमिन-महत्वपूर्ण बदलाव, नवीनतम पहले। यह स्वचालित रूप से लिखा जाता है; यहां कुछ भी संपादित या हटाया नहीं जा सकता।"
    ),
    "page.question_banks_description": (
        "क्विज़ प्रश्नों के पुन: उपयोग योग्य समूह — एक बार बनाएं, किसी भी कोर्स में किसी भी क्विज़ मॉड्यूल में आयात करें।"
    ),
    "page.billing_description": (
        "Riosmart को आपके संगठन के सदस्यता भुगतान — हर चेकआउट प्रयास, नवीनतम पहले। भुगतान की पुष्टि होते ही एक GST चालान "
        "स्वचालित रूप से ईमेल किया जाता है, और आप इनमें से किसी को भी कभी भी यहां से दोबारा डाउनलोड कर सकते हैं।"
    ),
    "page.roles_description": (
        "कस्टम भूमिकाएं बनाएं जिनमें ठीक वही क्षमताएं हों जिनकी उन्हें ज़रूरत है। सुपर एडमिन और ऑर्ग एडमिन के पास हमेशा हर "
        "क्षमता होती है और इन्हें बदला नहीं जा सकता; टीम लीड और लर्नर की अपनी क्षमताओं को नीचे अनुकूलित किया जा सकता है।"
    ),
    # Course view (learner)
    "learn.tab_modules": "मॉड्यूल",
    "learn.tab_quiz": "क्विज़",
    "learn.submit_quiz_button": "क्विज़ सबमिट करें",
    "learn.mark_complete_button": "पूर्ण के रूप में चिह्नित करें",
    # Course management (org admin)
    "course.stat_modules": "मॉड्यूल",
    "course.stat_enrolled_learners": "नामांकित लर्नर",
    "course.stat_avg_progress": "औसत प्रगति",
    "course.settings_section_details": "कोर्स विवरण",
    "course.settings_section_cover_image": "कवर इमेज",
    "course.settings_section_dates": "खुलने / बंद होने की तारीखें",
    "course.completion_rules_heading": "कोर्स पूर्णता नियम",
    "course.groups_heading": "समूह / कोहोर्ट",
    "course.enrolment_methods_heading": "नामांकन के तरीके",
    "course.gradebook_heading": "ग्रेडबुक",
    "course.module_completion_heading": "मॉड्यूल पूर्णता",
    "course.quiz_grading_heading": "क्विज़ और वीडियो-प्रश्न ग्रेडिंग",
    "course.change_log_heading": "परिवर्तन लॉग",
    "course.completes_when_heading": "कोर्स तब पूर्ण होता है जब…",
    "course.final_step_certificate_heading": "अंतिम चरण — प्रमाणपत्र (वैकल्पिक)",
    "course.copy_move_heading": "इस कोर्स को कॉपी / स्थानांतरित करें",
    "course.add_module_button": "मॉड्यूल जोड़ें",
    "course.tab_course": "कोर्स",
    "course.tab_settings": "सेटिंग्स",
    "course.tab_participants": "प्रतिभागी",
    "course.tab_grades": "ग्रेड",
    "course.tab_announcements": "घोषणाएं",
    "course.tab_reviews": "समीक्षाएं",
    "course.tab_activity": "गतिविधि",
    "course.tab_more": "अधिक",
    "course_preview.tab_summary": "AI सारांश",
    # Notifications tabs
    "notifications.tab_smtp": "ईमेल डिलीवरी",
    "notifications.tab_templates": "टेम्पलेट्स",
    "notifications.tab_rules": "रिमाइंडर नियम",
    "notifications.tab_log": "भेजे गए मेल का लॉग",
    "notifications.tab_whatsapp": "WhatsApp",
    "notifications.tab_whatsapp_log": "WhatsApp लॉग",
    # Recognition tabs
    "recognition.tab_skills": "कौशल",
    "recognition.tab_badges": "बैज",
    "recognition.tab_certificates": "प्रमाणपत्र",
    "recognition.tab_leaderboard": "लीडरबोर्ड",
    "recognition.tab_gaps": "कमी विश्लेषण",
    # Org Settings
    "settings.billing_details": "बिलिंग विवरण",
    "settings.razorpay_gateway": "भुगतान गेटवे (Razorpay)",
    "settings.language_customisation": "भाषा अनुकूलन",
    "settings.live_classes_heading": "लाइव क्लासेस (BigBlueButton / Zoom)",
    "settings.bigbluebutton_heading": "BigBlueButton",
    "settings.zoom_heading": "Zoom (सर्वर-टू-सर्वर OAuth ऐप)",
    "settings.danger_zone": "खतरे का क्षेत्र",
    # Users & Access
    "users.create_user_heading": "उपयोगकर्ता बनाएं",
    "users.qr_scan_heading": "जुड़ने के लिए स्कैन करें",
    "users.all_users_label": "सभी उपयोगकर्ता",
    "users.active_label": "सक्रिय",

    # Common (learner)
    "common.load_error": "आपके कोर्स लोड नहीं हो सके। कृपया पेज रीफ्रेश करें।",
    "common.loading": "लोड हो रहा है…",
    "common.locked": "लॉक्ड",

    # Course status
    "course_status.all": "सभी",
    "course_status.in_progress": "प्रगति में",
    "course_status.completed": "पूर्ण",
    "course_status.not_started": "शुरू नहीं हुआ",
    "course_status.modules_suffix": "{count} मॉड्यूल",

    # Learner Home
    "learner_home.greeting_morning": "सुप्रभात",
    "learner_home.greeting_afternoon": "नमस्कार",
    "learner_home.greeting_evening": "शुभ संध्या",
    "learner_home.this_week": "इस सप्ताह",
    "learner_home.days_trained": "{of} में से {trained} दिन अभ्यास किया",
    "learner_home.pick_up": "जारी रखें",
    "learner_home.start": "शुरू करें",
    "learner_home.resume": "जारी रखें",
    "learner_home.pick_up_where_left_off": "जहां से छोड़ा था वहीं से जारी रखें",
    "learner_home.start_next_course": "अपना अगला कोर्स शुरू करें",
    "learner_home.assigned_to_you": "आपको सौंपे गए",
    "learner_home.in_progress_suffix": "{count} प्रगति में",
    "learner_home.continue_learning": "सीखना जारी रखें",
    "learner_home.active_suffix": "{count} सक्रिय",
    "learner_home.no_courses_title": "अभी तक कोई कोर्स नहीं सौंपा गया",
    "learner_home.no_courses_body": "जब आपका टीम लीड या एडमिन आपको कोई कोर्स सौंपेगा, तो वह यहां दिखाई देगा।",
    "learner_home.ask_ai": "AI से पूछें",

    # Learner My Courses
    "learner_courses.tab_catalog": "सभी कोर्स",
    "learner_courses.empty_no_courses": "आपको अभी तक कोई कोर्स नहीं सौंपा गया है",
    "learner_courses.empty_nothing_here": "यहां अभी कुछ नहीं है",

    # Learner Calendar
    "learner_calendar.description": (
        "हर सौंपा गया कोर्स, उसकी नियत तारीख के अनुसार — अगर आपके एडमिन ने आपकी अपनी नियत तारीख तय की है तो वह, "
        "वरना कोर्स की अपनी बंद होने की तारीख।"
    ),
    "learner_calendar.overdue_suffix": "{count} समय-सीमा पार।",
    "learner_calendar.today": "आज",
    "learner_calendar.weekday_sun": "रवि",
    "learner_calendar.weekday_mon": "सोम",
    "learner_calendar.weekday_tue": "मंगल",
    "learner_calendar.weekday_wed": "बुध",
    "learner_calendar.weekday_thu": "गुरु",
    "learner_calendar.weekday_fri": "शुक्र",
    "learner_calendar.weekday_sat": "शनि",
    "learner_calendar.nothing_due": "इस तारीख पर कुछ भी देय नहीं है।",
    "learner_calendar.no_due_date_set": "कोई नियत तारीख तय नहीं है",
    "learner_calendar.no_due_date_badge": "कोई नियत तारीख नहीं",
    "learner_calendar.due_label": "देय तारीख",
    "learner_calendar.not_set": "तय नहीं",
    "learner_calendar.opens_label": "खुलता है",
    "learner_calendar.progress_label": "प्रगति",
    "learner_calendar.open_course": "कोर्स खोलें →",
    "learner_calendar.overdue_by_hours": "{h} घंटे की देरी",
    "learner_calendar.overdue_by_days": "{n} दिन की देरी",
    "learner_calendar.due_today": "आज देय, {h} घंटे शेष",
    "learner_calendar.due_tomorrow": "कल देय",
    "learner_calendar.due_in_days": "{n} दिन में देय",
    "learner_calendar.live_now": "अभी लाइव",
    "learner_calendar.ended": "समाप्त",
    "learner_calendar.scheduled": "निर्धारित",
    "learner_calendar.opening": "खोला जा रहा है…",
    "learner_calendar.join": "जुड़ें",
    "learner_calendar.view_recording": "रिकॉर्डिंग देखें",
    "learner_calendar.join_error": "जॉइन लिंक नहीं मिल सका — शायद अभी शुरू नहीं हुआ है।",

    # Learner Progress
    "learner_progress.page_title": "प्रगति",
    "learner_progress.tab_my_progress": "मेरी प्रगति",
    "learner_progress.tab_leaderboard": "लीडरबोर्ड",
    "learner_progress.day_streak": "दिन लगातार",
    "learner_progress.org_rank": "संगठन रैंक",
    "learner_progress.skill_profile": "कौशल प्रोफ़ाइल",
    "learner_progress.weakest_skill_hint": "{label} आपका सबसे कमज़ोर क्षेत्र है — इसे मजबूत करने वाला कोर्स 'मेरे कोर्स' में देखें।",
    "learner_progress.skill_profile_empty": "अपनी कौशल प्रोफ़ाइल बनाने के लिए कुछ कोर्स पूरे करें।",
    "learner_progress.certificates": "प्रमाणपत्र",
    "learner_progress.earned_on": "{date} को प्राप्त किया",
    "learner_progress.cert_locked": "प्रमाणपत्र अनलॉक करने के लिए एक सौंपा गया कोर्स पूरा करें",
    "learner_progress.badges": "बैज",
    "learner_progress.no_badges": "आपके संगठन के लिए अभी तक कोई बैज सेट नहीं किए गए हैं।",
    "learner_progress.leaderboard_description": "कुल पॉइंट्स के आधार पर रैंकिंग — आपके संगठन के पॉइंट नियमों के अनुसार अर्जित।",
    "learner_progress.all_teams": "सभी टीमें",
    "learner_progress.global": "वैश्विक",
    "learner_progress.country": "देश",
    "learner_progress.country_not_set": "आपका देश सेट नहीं है",
    "learner_progress.clear_filter": "फ़िल्टर हटाएं",
    "learner_progress.your_rank": "आपकी रैंक:",
    "learner_progress.points_suffix": "पॉइंट्स",
    "learner_progress.progress_colon": "प्रगति:",
    "learner_progress.pts_to": "अंक {name} तक",
    "learner_progress.no_one_yet": "लीडरबोर्ड पर अभी तक कोई नहीं है।",

    # Learner Payments
    "learner_payments.page_title": "भुगतान",
    "learner_payments.description": "हर उस कोर्स की जानकारी जिसके लिए आपने भुगतान करके दाखिला लिया है, डाउनलोड करने योग्य इनवॉइस के साथ।",
    "learner_payments.load_error": "आपके भुगतान लोड नहीं हो सके।",
    "learner_payments.download_error": "वह इनवॉइस डाउनलोड नहीं हो सका। कृपया थोड़ी देर में फिर से कोशिश करें।",
    "learner_payments.empty": "आपने अभी तक किसी भी कोर्स में दाखिले के लिए भुगतान नहीं किया है।",
    "learner_payments.invoice": "इनवॉइस",
    "learner_payments.downloading": "डाउनलोड हो रहा है…",
    "learner_payments.paid_suffix": "{date} को भुगतान किया",
    "payment_status.pending": "लंबित",
    "payment_status.paid": "भुगतान हो गया",
    "payment_status.failed": "विफल",
}
