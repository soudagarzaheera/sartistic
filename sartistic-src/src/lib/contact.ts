/** Public contact details, used everywhere customers are told how to reach us. */
export const CONTACT_EMAIL = "sartistic02@gmail.com";
export const CONTACT_EMAIL_LINK = `mailto:${CONTACT_EMAIL}`;
export const WHATSAPP_NUMBER = "+91 81496 85205";
export const WHATSAPP_LINK = `https://wa.me/${WHATSAPP_NUMBER.replace(/\D/g, "")}`;

/** Opens a WhatsApp chat with us, with the message typed in for the customer to send. */
export function whatsappMessageLink(lines: (string | false | null | undefined)[]) {
  return `${WHATSAPP_LINK}?text=${encodeURIComponent(lines.filter(Boolean).join("\n"))}`;
}
