// Organization Settings → Branding — mirrors backend/app/schemas/org.py's
// OrgBrandingOut/OrgBrandingUpdateRequest. Settings-UI-only for now — see
// org_branding_service.py's module docstring: nothing here is wired into
// actual portal rendering yet, this is just what the Branding tabs save
// and preview.

export type LogoDarkMode = "as_is" | "white" | "white_box" | "custom";
export type FaviconSource = "logo" | "sign_in_pattern" | "custom";
export type MenuFooterDisplay = "logo" | "text";
export type BannerPanelPosition = "left" | "right";
export type PatternChoice = "squares" | "tractor" | "truck" | "bus" | "car" | "healthcare";
export type PatternStyle = "large_single" | "small_repeated" | "words";
export type PatternMovement = "still" | "twinkle" | "moving";

export const PORTAL_FONT_CHOICES = [
  { value: "schibsted_grotesk", label: "Schibsted Grotesk" },
  { value: "inter", label: "Inter" },
  { value: "open_sans", label: "Open Sans" },
  { value: "roboto", label: "Roboto" },
  { value: "source_sans", label: "Source Sans" },
  { value: "noto_sans", label: "Noto Sans" },
  { value: "poppins", label: "Poppins" },
  { value: "mukta", label: "Mukta" },
  { value: "custom", label: "Your own font" },
] as const;

export const PORTAL_PATTERN_CHOICES: { value: PatternChoice; label: string }[] = [
  { value: "squares", label: "Squares" },
  { value: "tractor", label: "Tractor" },
  { value: "truck", label: "Truck" },
  { value: "bus", label: "Bus" },
  { value: "car", label: "Car" },
  { value: "healthcare", label: "Healthcare" },
];

export type BrandingUploadSlot =
  | "logo_dark" | "favicon" | "custom_font"
  | "sign_in_banner" | "sign_in_banner_phone"
  | "registration_banner" | "registration_banner_phone";

export interface OrgBranding {
  portal_brand_color: string;
  portal_button_color: string;
  portal_logo_dark_mode: LogoDarkMode;
  portal_logo_dark_url: string | null;
  portal_banner_panel_position: BannerPanelPosition;
  portal_show_banner_on_registration: boolean;
  portal_favicon_source: FaviconSource;
  portal_favicon_url: string | null;
  portal_text_size_admin: number;
  portal_text_size_learner: number;
  portal_font_choice: string;
  portal_custom_font_url: string | null;
  portal_menu_footer_display: MenuFooterDisplay;
  portal_menu_logo_size: number;
  portal_footer_copyright_enabled: boolean;
  portal_footer_copyright_text: string;
  portal_sign_in_heading: string;
  portal_sign_in_subtext: string;
  portal_sign_in_banner_headline: string;
  portal_sign_in_banner_message: string;
  portal_sign_in_banner_image_url: string | null;
  portal_sign_in_banner_image_phone_url: string | null;
  portal_registration_same_as_sign_in: boolean;
  portal_registration_heading: string;
  portal_registration_subtext: string;
  portal_registration_banner_headline: string;
  portal_registration_banner_message: string;
  portal_registration_banner_image_url: string | null;
  portal_registration_banner_image_phone_url: string | null;
  portal_pattern_choice: PatternChoice;
  portal_pattern_style: PatternStyle;
  portal_pattern_movement: PatternMovement;
  portal_pattern_words: string;
  portal_pattern_text_around_wheels: string;
  portal_pattern_text_middle_of_wheels: string;
}

export type OrgBrandingUpdate = Partial<Omit<OrgBranding,
  | "portal_logo_dark_url" | "portal_favicon_url" | "portal_custom_font_url"
  | "portal_sign_in_banner_image_url" | "portal_sign_in_banner_image_phone_url"
  | "portal_registration_banner_image_url" | "portal_registration_banner_image_phone_url"
>>;

