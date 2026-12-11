"""The registry of UI strings an org admin is allowed to rename per
language (Moodle calls this "Language customisation") — main nav labels,
page headings, section headings, and buttons ONLY, never minor/incidental
copy (tooltips, hint text, error messages, etc.) — that line was drawn
deliberately in the conversation that designed this, to keep the
override surface small and reviewable rather than Moodle's "every single
string" approach, which this app has no get_string()-style central
string layer to support anyway (every bit of UI text here is still a
plain hardcoded string in its component).

This is PILOT scope — a handful of keys proving the whole pipeline
(registry -> org admin edit UI -> saved per-language override ->
resolved map -> frontend lookup) end to end. Extending coverage to more
pages/buttons later is just adding entries here plus swapping the
matching hardcoded JSX string for a useUIString(key)/t(key) call — no
backend/API change needed for that.

Keep IDENTICAL to frontend/lib/ui-strings.ts — same deliberate
Python/TypeScript duplication as core/countries.py and core/languages.py
(the registry is a fixed constant, not worth an endpoint of its own to
fetch it — only the ORG'S OVERRIDES are fetched over the network, via
GET /api/v1/orgs/me/ui-strings and GET /api/v1/orgs/ui-strings/resolved).
"""
from dataclasses import dataclass


@dataclass(frozen=True)
class UIString:
    key: str
    section: str  # groups the org admin's edit screen, e.g. "Navigation"
    default: str  # English text — resolve() in api/v1/ui_strings.py falls back to this when the org has no override for a language


UI_STRINGS: list[UIString] = [
    # Main navigation (components/shell/sidebar.tsx)
    UIString("nav.dashboard", "Navigation", "Dashboard"),
    UIString("nav.courses", "Navigation", "Courses"),
    UIString("nav.question_banks", "Navigation", "Question Banks"),
    # Learner course view — tabs and buttons (ties into the mlang work:
    # same page, same questions, now also independently renameable)
    UIString("learn.tab_modules", "Course view", "Modules"),
    UIString("learn.tab_quiz", "Course view", "Quiz"),
    UIString("learn.submit_quiz_button", "Course view", "Submit quiz"),
    UIString("learn.mark_complete_button", "Course view", "Mark complete"),
]

UI_STRING_DEFAULTS: dict[str, str] = {s.key: s.default for s in UI_STRINGS}


def resolve_ui_strings(overrides: dict, lang: str) -> dict[str, str]:
    """key -> this org's text for `lang`, falling back to the registry's
    English default for any key that language has no override for."""
    lang_overrides = (overrides or {}).get(lang) or {}
    return {key: lang_overrides.get(key) or default for key, default in UI_STRING_DEFAULTS.items()}
