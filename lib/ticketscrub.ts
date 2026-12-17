// Contact-form scrubbing: a support ticket is free text, so anything shaped like
// a Social Security number, a date of birth or an account number is replaced
// with "[removed]" before it is stored. Dates are treated as birth dates only when
// the year is 1900-2015 (an adult's birth year), so "charged on 12/03/2026" stays.
// The database applies the same rules in a trigger (migration 0005), so a row
// written straight through the API is scrubbed too.

const BIRTH_YEAR = "(?:19\\d{2}|200\\d|201[0-5])";
const MONTHS = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?";

const DOB_NUMERIC = new RegExp(`\\b(?:0?[1-9]|1[0-2])[/.-](?:0?[1-9]|[12]\\d|3[01])[/.-]${BIRTH_YEAR}\\b`, "g");
const DOB_ISO = new RegExp(`\\b${BIRTH_YEAR}-(?:0?[1-9]|1[0-2])-(?:0?[1-9]|[12]\\d|3[01])\\b`, "g");
const DOB_WORDS = new RegExp(`\\b${MONTHS}\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+${BIRTH_YEAR}\\b`, "gi");
const SSN = /\b\d{3}[-\s]?\d{2}[-\s]?\d{4}\b/g;
const ACCOUNT = /\b\d(?:[-\s]?\d){7,18}\b/g;

export const REMOVED = "[removed]";

export function scrubTicket(input: unknown): string {
  return String(input ?? "")
    .replace(DOB_NUMERIC, REMOVED)
    .replace(DOB_ISO, REMOVED)
    .replace(DOB_WORDS, REMOVED)
    .replace(SSN, REMOVED)
    .replace(ACCOUNT, REMOVED);
}

// The advisor sends the investor's questions and file summary to the AI
// provider. The information security program lists SSNs, dates of birth and
// account numbers as prohibited data and promises only the minimum necessary
// goes to the provider, so the same shapes are removed before the call.
// One difference from tickets: US phone numbers (215-555-0134, (215) 555-0134)
// are kept, because letters the advisor drafts may need the investor's number.
const PHONE = /^(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}$/;
const ACCOUNT_OR_PHONE = /(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b|\b\d(?:[-\s]?\d){7,18}\b/g;

export function scrubForAI(input: unknown): string {
  return String(input ?? "")
    .replace(DOB_NUMERIC, REMOVED)
    .replace(DOB_ISO, REMOVED)
    .replace(DOB_WORDS, REMOVED)
    .replace(SSN, REMOVED)
    .replace(ACCOUNT_OR_PHONE, m => (PHONE.test(m) ? m : REMOVED));
}
