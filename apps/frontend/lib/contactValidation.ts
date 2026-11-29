export type ContactInput = {
  name: string;
  email: string;
  message: string;
};

// The browser also enforces `required`, `type="email"` and maxLength on the form;
// this shared check keeps the explicit limits testable without a DOM.
export function isValidContactInput({ name, email, message }: ContactInput): boolean {
  return Boolean(name && name.length <= 100 && email && email.length <= 254 && message && message.length <= 2000);
}
