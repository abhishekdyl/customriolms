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
}
