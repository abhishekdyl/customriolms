"""Base, per-language translations for the UI-string registry (see
app/core/ui_strings.py's UI_STRINGS) — Moodle's own lang/<code>/*.php
files, in spirit: ONE file per language, holding every translated
string together, as a base layer UNDER an org's own Language
Customisation overrides (Org.ui_string_overrides).

Resolution order, see resolve_ui_strings() in ui_strings.py:
  1. this org's own per-key override for the effective language
     (Org.ui_string_overrides — what the "Language customisation" card
     on the Org Settings page edits)
  2. this module's base translation for the effective language (below)
  3. the registry's own English default (UI_STRING_DEFAULTS)

Only a handful of languages have a real translation file so far — every
other code in app.core.languages.SUPPORTED_LANGUAGES simply has no
entry in BASE_TRANSLATIONS yet, and falls straight back to the English
default, same as if its file existed but were empty. Adding full
coverage for another language is exactly this: write
app/core/lang/<code>.py with a STRINGS dict keyed EXACTLY like
UI_STRINGS (same key strings, e.g. "nav.dashboard"), import it below,
and add it to BASE_TRANSLATIONS. Nothing else (no migration, no API
change) needs to change for that.
"""
from app.core.lang import bn, en, gu, hi, kn, ml, mr, pa, ta, te

BASE_TRANSLATIONS: dict[str, dict[str, str]] = {
    "en": en.STRINGS,
    "hi": hi.STRINGS,
    "bn": bn.STRINGS,
    "mr": mr.STRINGS,
    "ta": ta.STRINGS,
    "te": te.STRINGS,
    "kn": kn.STRINGS,
    "ml": ml.STRINGS,
    "gu": gu.STRINGS,
    "pa": pa.STRINGS,
}
