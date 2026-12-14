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

Every language in app.core.languages.SUPPORTED_LANGUAGES now has a real
translation file. Adding coverage for a brand-new language code in the
future is exactly this: write app/core/lang/<code>.py with a STRINGS
dict keyed EXACTLY like UI_STRINGS (same key strings, e.g.
"nav.dashboard"), import it below, and add it to BASE_TRANSLATIONS.
Nothing else (no migration, no API change) needs to change for that —
a code with no entry here simply falls straight back to the registry's
own English default, same as if its file existed but were empty.

Two codes need a one-letter twist: "or" (Odia) and "as" (Assamese) are
both reserved Python keywords, so they can't be used as a module name
or import identifier. Their files are named app/core/lang/or_.py and
app/core/lang/as_.py (imported here as `or_` / `as_`) — only the
FILENAME and import name carry the trailing underscore; the
BASE_TRANSLATIONS dict KEY below, and every key inside each file's own
STRINGS dict, still use the real ISO 639-1 code ("or" / "as") that the
rest of the app (registry, API, frontend) actually uses.
"""
from app.core.lang import as_, bn, en, gu, hi, kn, ml, mr, or_, pa, ta, te, ur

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
    "ur": ur.STRINGS,
    # "or"/"as" are Python keywords, so their modules are named or_.py/as_.py
    # (see those files' own docstrings) — the dict KEY stays the real ISO
    # 639-1 code ("or"/"as") that the rest of the app (registry, API, frontend)
    # actually uses.
    "or": or_.STRINGS,
    "as": as_.STRINGS,
}
