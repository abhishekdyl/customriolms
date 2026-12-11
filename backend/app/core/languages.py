"""The master list of languages mlang-tagged quiz content can be authored
in, and the universe a module's default_quiz_language (see models/module.py)
is validated against.

Codes are real ISO 639-1 — not an invented "first two letters" scheme —
specifically BECAUSE that invented scheme collides (Marathi and Malayalam
would both want "ma"). ISO already assigns each language a distinct code
(Marathi=mr, Malayalam=ml), so reusing it sidesteps the collision problem
entirely instead of needing a disambiguation rule of our own. "en" is
guaranteed to always be present and is the universal fallback: any
mlang-tagged text with no block matching the learner's selected language
falls back to this one (see frontend lib/mlang.ts's resolveMlang), and any
question authored with NO mlang tags at all (plain legacy text) is treated
as implicitly "en" content for the same reason.

Keep this in sync with frontend/lib/languages.ts — same deliberate
Python/TypeScript duplication as core/countries.py, for the same reason
(this list essentially never changes).
"""
from dataclasses import dataclass


@dataclass(frozen=True)
class Language:
    code: str  # ISO 639-1, e.g. "en" — this is the {mlang <code>} tag value
    label: str  # display name, e.g. "English"


SUPPORTED_LANGUAGES: list[Language] = [
    Language("en", "English"),
    Language("hi", "Hindi"),
    Language("mr", "Marathi"),
    Language("ml", "Malayalam"),
    Language("ta", "Tamil"),
    Language("te", "Telugu"),
    Language("kn", "Kannada"),
    Language("bn", "Bengali"),
    Language("gu", "Gujarati"),
    Language("pa", "Punjabi"),
    Language("ur", "Urdu"),
    Language("or", "Odia"),
    Language("as", "Assamese"),
]

SUPPORTED_LANGUAGE_CODES: frozenset[str] = frozenset(lang.code for lang in SUPPORTED_LANGUAGES)

DEFAULT_LANGUAGE_CODE = "en"
