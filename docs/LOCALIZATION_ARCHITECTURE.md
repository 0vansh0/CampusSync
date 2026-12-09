# Localization architecture

## Current implementation

The web client uses the existing `i18next` and `react-i18next` dependencies. English (`en`) is the default and Hindi (`hi`) is optional. `apps/web/src/i18n/resources.ts` is the single resource registry; its nested `language`, `common`, `auth`, `nav`, `student`, `studentAction`, `accommodation`, `accessibility`, `status`, `portal`, and `admin` groups are feature namespaces within the default i18next namespace. Resources are bundled with the app, so language changes do not require a network request.

`LanguageSelector` calls `i18n.changeLanguage` immediately. The selector records preferences under a guest key or a per-user key. `LanguagePreferenceSync` selects only the active account's preference; it does not inherit the guest setting after login or another account's preference after an account switch. Preferences remain browser-local because no authorized account-language preference API was found. Storage errors do not prevent an in-session language change.

The i18next language-change listener updates `<html lang>` (`en` or `hi-IN`) and keeps direction `ltr`. Locale formatting uses `en-IN` or `hi-IN` with the operational `Asia/Kolkata` time zone by default. Backend status enums remain unchanged; translation is a presentation concern.

## Fallback and safety

English is the fallback language. Empty translations are rejected, development logs missing keys, and rendered React text remains escaped by React. Translation strings are not interpreted as HTML. Student data, notification content and announcement bodies are not auto-translated; authored content remains as entered.

## Current limits

The registry is centralized but not yet split into lazy-loaded feature resource files. Translation coverage is partial: authentication, shared navigation, student overview strings and accommodation entry content have Hindi resources; most administration, staff, support, notifications and booking-flow copy remains English. There is no server-side account preference synchronization or approved human translation review process in this repository.
