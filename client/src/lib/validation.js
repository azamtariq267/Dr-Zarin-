export const PASSWORD_ERROR = "Password needs 8+ characters, including uppercase and lowercase letters, a number, and a symbol.";

export function hasStrongPassword(value) {
  return value.length >= 8
    && /[A-Z]/.test(value)
    && /[a-z]/.test(value)
    && /\d/.test(value)
    && /[^A-Za-z0-9]/.test(value);
}
